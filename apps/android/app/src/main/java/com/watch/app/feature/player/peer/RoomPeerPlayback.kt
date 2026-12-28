package com.watch.app.feature.player.peer

import android.content.Context
import android.net.Uri
import com.watch.app.core.contracts.PlaybackSnapshot
import com.watch.app.core.network.WatchHttpClient
import com.watch.app.core.network.ApiException
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import livekit.org.webrtc.DataChannel
import java.util.UUID

internal data class PeerPlaybackState(val hosting: Boolean = false, val connecting: Boolean = false,
    val ready: Boolean = false, val error: String? = null)

/** Explicitly opted-in peer file sharing. Signaling is room scoped and the file stays on the device. */
internal class RoomPeerPlayback(
    context: Context, roomId: String, http: WatchHttpClient, private val scope: CoroutineScope,
    private val onReady: (PeerFileReader, PeerFileMetadata) -> Unit,
    private val onFailure: (String) -> Unit,
) {
    private val context = context.applicationContext
    private val signaling = PeerSignaling(http, roomId)
    private val mutableState = MutableStateFlow(PeerPlaybackState())
    val state = mutableState.asStateFlow()
    private var snapshot: PlaybackSnapshot? = null
    private var job: Job? = null
    private var generation = 0L
    private var viewerPeerId: String? = null
    private var ownerId: String? = null
    private var file: Uri? = null
    private var fileSize = 0L
    private var fileMime = ""
    private var reader: PeerFileReader? = null
    private data class Link(val link: PeerConnectionLink, var leaseUntil: Long)
    private val links = mutableMapOf<String, Link>()

    fun updateSnapshot(next: PlaybackSnapshot?) {
        val old = snapshot
        snapshot = next
        if (old?.source != next?.source && (job != null || links.isNotEmpty())) stop()
    }

    fun host(uri: Uri, name: String) {
        val current = snapshot ?: return
        if (current.source.kind != "local-file" || current.source.fingerprint == null || uri.scheme != "content") return
        stop()
        val operation = ++generation
        mutableState.value = PeerPlaybackState(connecting = true)
        job = scope.launch {
            try {
                val (size, mime) = withContext(Dispatchers.IO) {
                    val size = context.contentResolver.openAssetFileDescriptor(uri, "r")?.use { it.length } ?: -1L
                    val mime = when (name.substringAfterLast('.', "").lowercase()) {
                        "mp4", "m4v" -> "video/mp4"
                        "webm" -> "video/webm"
                        "ogv" -> "video/ogg"
                        "mov" -> "video/quicktime"
                        "mkv" -> "video/x-matroska"
                        else -> context.contentResolver.getType(uri).orEmpty()
                    }
                    size to mime
                }
                require(size in 1..(1024L * 1024 * 1024 * 1024) &&
                    mime.lowercase() in setOf("video/mp4", "video/webm", "video/ogg", "video/quicktime", "video/x-matroska")) {
                    "This file cannot be shared by peer connection."
                }
                if (operation != generation) return@launch
                file = uri
                fileSize = size
                fileMime = mime.lowercase()
                val digest = requireNotNull(current.source.fingerprint).digestHex
                val inbox = signaling.receive(digest, requireNotNull(snapshot).revision, null)
                mutableState.value = PeerPlaybackState(hosting = true)
                poll(operation, inbox)
            } catch (e: CancellationException) { throw e }
            catch (e: Exception) { if (operation == generation) fail(e.message ?: "Peer sharing is unavailable.") }
        }
    }

    fun join(owner: String) {
        val current = snapshot ?: return
        val digest = current.source.fingerprint?.digestHex ?: return
        if (current.source.kind != "local-file" || !PeerSignaling.isUuid(owner)) return
        stop()
        val operation = ++generation
        ownerId = owner.lowercase()
        val peerId = UUID.randomUUID().toString()
        viewerPeerId = peerId
        mutableState.value = PeerPlaybackState(connecting = true)
        job = scope.launch {
            try {
                val inbox = signaling.receive(digest, current.revision, peerId)
                val link = createLink(owner.lowercase(), peerId, inbox.iceServers)
                link.link.offer()
                poll(operation)
            } catch (e: CancellationException) { throw e }
            catch (e: Exception) { if (operation == generation) fail(e.message ?: "Could not connect to the peer.") }
        }
    }

    private fun createLink(userId: String, peerId: String, servers: List<PeerIceServer>): Link {
        val key = "$userId:$peerId"
        val operation = generation
        val link = PeerConnectionLink(context, servers, scope, send = { signal ->
            sendSignal(peerId, userId, signal)
        }, onChannel = { channel ->
            val uri = file
            if (uri != null) {
                val host = PeerFileHost(context, uri, fileSize, fileMime, channel, scope,
                    allowed = { operation == generation && (links[key]?.leaseUntil ?: 0L) > System.currentTimeMillis() },
                    fail = { scope.launch { links[key]?.link?.close() } })
                observe(channel, onOpen = { host.announce() }, onMessage = host::receive,
                    onClose = { links[key]?.link?.close() })
            } else {
                val fileReader = PeerFileReader(channel) { scope.launch { links[key]?.link?.close() } }
                reader = fileReader
                fileReader.onMetadata = { meta ->
                    scope.launch {
                        if (operation == generation) {
                            mutableState.value = PeerPlaybackState(ready = true)
                            onReady(fileReader, meta)
                        }
                    }
                }
                observe(channel, onOpen = {}, onMessage = fileReader::receive, onClose = fileReader::close)
            }
        }, onClosed = {
            links.remove(key)
            if (viewerPeerId != null && operation == generation) fail("Peer playback disconnected.")
        })
        return Link(link, System.currentTimeMillis() + 12000).also { links[key] = it }
    }

    private suspend fun sendSignal(peerId: String, userId: String, signal: kotlinx.serialization.json.JsonObject) {
        repeat(6) { attempt ->
            val current = requireNotNull(snapshot)
            try {
                signaling.send(requireNotNull(current.source.fingerprint).digestHex, current.revision, peerId, userId, signal)
                return
            } catch (e: ApiException) {
                if (e.status != 409 || attempt == 5) throw e
                delay(1000)
            }
        }
    }

    private fun observe(channel: DataChannel, onOpen: () -> Unit, onMessage: (ByteArray, Boolean) -> Unit, onClose: () -> Unit) {
        var opened = false
        fun stateChanged() {
            when (channel.state()) {
                DataChannel.State.OPEN -> if (!opened) { opened = true; onOpen() }
                DataChannel.State.CLOSED, DataChannel.State.CLOSING -> onClose()
                else -> Unit
            }
        }
        channel.registerObserver(object : DataChannel.Observer {
            override fun onBufferedAmountChange(previousAmount: Long) = Unit
            override fun onStateChange() { scope.launch { stateChanged() } }
            override fun onMessage(buffer: DataChannel.Buffer) {
                if (buffer.data.remaining() > 60 * 1024 + 4) {
                    scope.launch { onClose() }
                    return
                }
                val bytes = ByteArray(buffer.data.remaining())
                buffer.data.get(bytes)
                scope.launch {
                    try { onMessage(bytes, buffer.binary) } catch (_: Exception) { onClose() }
                }
            }
        })
        stateChanged()
    }

    private suspend fun poll(operation: Long, initial: PeerInbox? = null) {
        var queued = initial
        var conflictSince: Long? = null
        while (operation == generation) {
            val current = snapshot ?: return
            val digest = current.source.fingerprint?.digestHex ?: return
            val inbox = try {
                queued ?: signaling.receive(digest, current.revision, viewerPeerId)
            } catch (e: ApiException) {
                if (e.status != 409) throw e
                val since = conflictSince ?: System.currentTimeMillis().also { conflictSince = it }
                if (System.currentTimeMillis() - since >= 8000) throw e
                delay(1000)
                continue
            }
            conflictSince = null
            queued = null
            val servers = inbox.iceServers
            for (message in inbox.signals) {
                val key = "${message.senderUserId}:${message.peerId}"
                val type = (message.signal["type"] as? kotlinx.serialization.json.JsonPrimitive)?.content
                if (file != null) {
                    if (type == "offer") {
                        links[key]?.link?.close()
                        if (links.size >= 4) continue
                        createLink(message.senderUserId, message.peerId, servers)
                    }
                    links[key]?.let {
                        try { it.link.receive(message.signal) } catch (_: Exception) { it.link.close() }
                    }
                } else if (message.senderUserId.equals(ownerId, true) && message.peerId == viewerPeerId) {
                    links[key]?.link?.receive(message.signal)
                }
            }
            if (file != null) {
                for ((key, link) in links.toMap()) {
                    val user = key.substringBefore(':')
                    val peer = key.substringAfter(':')
                    try {
                        sendSignal(peer, user, PeerSignaling.ping())
                        link.leaseUntil = System.currentTimeMillis() + 12000
                    } catch (e: CancellationException) { throw e }
                    catch (_: Exception) { link.link.close() }
                }
            }
            delay(1500)
        }
    }

    private fun fail(message: String) {
        stop()
        mutableState.value = PeerPlaybackState(error = message)
        onFailure(message)
    }

    fun stop() {
        generation++
        job?.cancel()
        job = null
        viewerPeerId = null
        ownerId = null
        file = null
        reader?.close()
        reader = null
        val old = links.values.toList()
        links.clear()
        old.forEach { it.link.close() }
        mutableState.value = PeerPlaybackState()
    }
}

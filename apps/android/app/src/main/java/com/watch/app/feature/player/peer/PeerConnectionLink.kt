package com.watch.app.feature.player.peer

import android.content.Context
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put
import livekit.org.webrtc.DataChannel
import livekit.org.webrtc.IceCandidate
import livekit.org.webrtc.MediaConstraints
import livekit.org.webrtc.MediaStream
import livekit.org.webrtc.PeerConnection
import livekit.org.webrtc.PeerConnectionFactory
import livekit.org.webrtc.SdpObserver
import livekit.org.webrtc.SessionDescription
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException

/** One ordered WebRTC connection. All lifecycle operations run on the owning main scope. */
internal class PeerConnectionLink(
    context: Context,
    servers: List<PeerIceServer>,
    private val scope: CoroutineScope,
    private val send: suspend (JsonObject) -> Unit,
    private val onChannel: (DataChannel) -> Unit,
    private val onClosed: () -> Unit,
) {
    private val factory: PeerConnectionFactory
    private val connection: PeerConnection
    private val outgoing = Channel<JsonObject>(128)
    private val pendingLocal = mutableListOf<IceCandidate>()
    private val pendingRemote = mutableListOf<IceCandidate>()
    private var descriptionSent = false
    private var closed = false
    private var channelAccepted = false
    private var dataChannel: DataChannel? = null
    private var timeout: Job? = null

    init {
        synchronized(PeerConnectionLink::class.java) {
            if (!initialized) {
                PeerConnectionFactory.initialize(PeerConnectionFactory.InitializationOptions.builder(context.applicationContext)
                    .createInitializationOptions())
                initialized = true
            }
        }
        factory = PeerConnectionFactory.builder().createPeerConnectionFactory()
        val observer = object : PeerConnection.Observer {
            override fun onSignalingChange(state: PeerConnection.SignalingState) = Unit
            override fun onIceConnectionChange(state: PeerConnection.IceConnectionState) = Unit
            override fun onIceConnectionReceivingChange(receiving: Boolean) = Unit
            override fun onIceGatheringChange(state: PeerConnection.IceGatheringState) = Unit
            override fun onIceCandidatesRemoved(candidates: Array<out IceCandidate>) = Unit
            override fun onAddStream(stream: MediaStream) = Unit
            override fun onRemoveStream(stream: MediaStream) = Unit
            override fun onRenegotiationNeeded() = Unit
            override fun onIceCandidate(candidate: IceCandidate) {
                scope.launch {
                    if (!closed) {
                        if (descriptionSent) sendIce(candidate) else pendingLocal.add(candidate)
                    }
                }
            }
            override fun onDataChannel(channel: DataChannel) {
                scope.launch {
                    if (closed || channelAccepted || channel.label() != "watch-file-range") {
                        channel.close()
                        channel.dispose()
                    } else {
                        channelAccepted = true
                        dataChannel = channel
                        onChannel(channel)
                    }
                }
            }
            override fun onConnectionChange(state: PeerConnection.PeerConnectionState) {
                scope.launch {
                    if (!closed) when (state) {
                        PeerConnection.PeerConnectionState.CONNECTED -> { timeout?.cancel(); timeout = null }
                        PeerConnection.PeerConnectionState.DISCONNECTED -> deadline(8000)
                        PeerConnection.PeerConnectionState.FAILED, PeerConnection.PeerConnectionState.CLOSED -> close()
                        else -> Unit
                    }
                }
            }
        }
        connection = factory.createPeerConnection(PeerSignaling.servers(servers), observer)
            ?: run { factory.dispose(); error("Could not create a peer connection.") }
        scope.launch {
            try {
                for (signal in outgoing) send(signal)
            } catch (e: kotlinx.coroutines.CancellationException) {
                throw e
            } catch (_: Exception) {
                close()
            }
        }
        deadline(25000)
    }

    private fun deadline(ms: Long) {
        timeout?.cancel()
        timeout = scope.launch { delay(ms); close() }
    }

    private fun enqueue(signal: JsonObject) {
        if (!closed && outgoing.trySend(signal).isFailure) close()
    }

    private fun sendIce(candidate: IceCandidate) = enqueue(buildJsonObject {
        put("type", "ice")
        put("candidate", candidate.sdp)
        put("sdpMid", candidate.sdpMid?.let { kotlinx.serialization.json.JsonPrimitive(it) } ?: JsonNull)
        put("sdpMLineIndex", candidate.sdpMLineIndex)
    })

    private suspend fun describe(offer: Boolean) {
        val description = suspendCancellableCoroutine<SessionDescription> { continuation ->
            val observer = object : SdpObserver {
                override fun onCreateSuccess(sdp: SessionDescription) { if (continuation.isActive) continuation.resume(sdp) }
                override fun onSetSuccess() = Unit
                override fun onCreateFailure(error: String) { if (continuation.isActive) continuation.resumeWithException(IllegalStateException(error)) }
                override fun onSetFailure(error: String) = Unit
            }
            if (offer) connection.createOffer(observer, MediaConstraints()) else connection.createAnswer(observer, MediaConstraints())
        }
        setDescription(description, local = true)
        enqueue(buildJsonObject { put("type", if (offer) "offer" else "answer"); put("sdp", description.description) })
        descriptionSent = true
        pendingLocal.forEach(::sendIce)
        pendingLocal.clear()
    }

    private suspend fun setDescription(description: SessionDescription, local: Boolean) {
        suspendCancellableCoroutine<Unit> { continuation ->
            val observer = object : SdpObserver {
                override fun onCreateSuccess(sdp: SessionDescription) = Unit
                override fun onSetSuccess() { if (continuation.isActive) continuation.resume(Unit) }
                override fun onCreateFailure(error: String) = Unit
                override fun onSetFailure(error: String) { if (continuation.isActive) continuation.resumeWithException(IllegalStateException(error)) }
            }
            if (local) connection.setLocalDescription(observer, description) else connection.setRemoteDescription(observer, description)
        }
    }

    suspend fun offer() {
        check(!closed)
        val channel = connection.createDataChannel("watch-file-range", DataChannel.Init())
        channelAccepted = true
        dataChannel = channel
        onChannel(channel)
        describe(true)
    }

    suspend fun receive(signal: JsonObject) {
        if (closed) return
        when (signal["type"]?.jsonPrimitive?.content) {
            "ping" -> Unit
            "ice" -> {
                val candidate = signal["candidate"]?.jsonPrimitive?.content ?: error("Invalid ICE candidate.")
                val mid = signal["sdpMid"]?.takeUnless { it == JsonNull }?.jsonPrimitive?.content
                val index = signal["sdpMLineIndex"]?.jsonPrimitive?.intOrNull ?: 0
                require(candidate.length <= 4096 && (mid == null || mid.length <= 128) && index in 0..65535)
                val ice = IceCandidate(mid, index, candidate)
                if (connection.remoteDescription == null) {
                    require(pendingRemote.size < 128)
                    pendingRemote.add(ice)
                } else connection.addIceCandidate(ice)
            }
            "offer", "answer" -> {
                val type = signal.getValue("type").jsonPrimitive.content
                val sdp = signal.getValue("sdp").jsonPrimitive.content
                require(sdp.toByteArray().size in 1..48000)
                setDescription(SessionDescription(if (type == "offer") SessionDescription.Type.OFFER else SessionDescription.Type.ANSWER, sdp), false)
                pendingRemote.forEach { connection.addIceCandidate(it) }
                pendingRemote.clear()
                if (type == "offer") describe(false)
            }
            else -> error("Invalid peer signal.")
        }
    }

    fun close() {
        if (closed) return
        closed = true
        timeout?.cancel()
        outgoing.close()
        dataChannel?.let {
            it.unregisterObserver()
            it.close()
            it.dispose()
        }
        dataChannel = null
        connection.close()
        connection.dispose()
        factory.dispose()
        onClosed()
    }

    private companion object {
        var initialized = false
    }
}

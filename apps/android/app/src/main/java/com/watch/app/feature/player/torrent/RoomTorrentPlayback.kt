package com.watch.app.feature.player.torrent

import android.content.Context
import com.frostwire.jlibtorrent.Priority
import com.frostwire.jlibtorrent.LibTorrent
import com.frostwire.jlibtorrent.SessionManager
import com.frostwire.jlibtorrent.SessionParams
import com.frostwire.jlibtorrent.TorrentFlags
import com.frostwire.jlibtorrent.TorrentHandle
import com.frostwire.jlibtorrent.TorrentInfo
import com.frostwire.jlibtorrent.swig.settings_pack
import com.watch.app.core.contracts.readMagnetSource
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import java.io.File
import java.net.URLEncoder
import java.util.UUID

internal data class TorrentPlaybackState(val starting: Boolean = false, val active: Boolean = false, val error: String? = null)

/** An opt-in, temporary torrent session. No trackers or peers are contacted before start. */
internal class RoomTorrentPlayback(
    context: Context,
    private val mainScope: CoroutineScope,
    private val onReady: (TorrentRangeReader, String) -> Unit,
    private val onFailure: (String) -> Unit,
) {
    private val cache = File(context.applicationContext.cacheDir, "room-torrents")
    private val worker = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val mutableState = MutableStateFlow(TorrentPlaybackState())
    val state = mutableState.asStateFlow()
    private val guard = Any()
    @Volatile private var current: Session? = null

    private class Session {
        @Volatile var closed = false
        var manager: SessionManager? = null
        var handle: TorrentHandle? = null
    }

    fun start(raw: String) {
        val source = readMagnetSource(raw) ?: return
        stop()
        val session = Session()
        current = session
        mutableState.value = TorrentPlaybackState(starting = true)
        worker.launch {
            sessionLock.withLock {
                val directory = File(cache, UUID.randomUUID().toString())
                try {
                    if (session.closed) return@withLock
                    check(directory.mkdirs()) { "Could not create temporary torrent storage." }
                    check(LibTorrent.hasWebTorrentSupport()) { "WebTorrent is unavailable on this device." }
                    val manager = SessionManager()
                    synchronized(guard) {
                        if (session.closed) return@withLock
                        session.manager = manager
                    }
                    val params = SessionParams()
                    val settings = params.settings
                    settings.setEnableDht(false)
                    settings.setEnableLsd(false)
                    settings.setBoolean(settings_pack.bool_types.enable_upnp.swigValue(), false)
                    settings.setBoolean(settings_pack.bool_types.enable_natpmp.swigValue(), false)
                    settings.setWebtorrentStunServer("")
                    settings.validateHttpsTrackers(true)
                    settings.connectionsLimit(20)
                    manager.start(params)
                    if (session.closed) { manager.pause(); return@withLock }
                    val hash = source.substringAfter("xt=urn:btih:").substringBefore('&')
                    val index = source.substringAfter("fileIndex=", "").takeIf { it.isNotEmpty() }?.toInt()
                    val magnet = "magnet:?xt=urn:btih:$hash" + trackers.joinToString("") {
                        "&tr=" + URLEncoder.encode(it, "UTF-8")
                    }
                    val metadata = manager.fetchMagnet(magnet, 60, directory)
                        ?: error("No torrent metadata was received. The source may have no available peers.")
                    if (session.closed) return@withLock
                    val info = TorrentInfo(metadata)
                    try {
                        info.clearTrackers()
                        info.setWebSeeds(emptyList())
                        trackers.forEachIndexed { tier, url -> info.addTracker(url, tier) }
                        val count = info.numFiles()
                        require(count in 1..10001) { "The torrent contains too many files." }
                        val files = info.files()
                        val candidates = (0 until count).mapNotNull { i ->
                            val mime = videoMime(files.fileName(i)) ?: return@mapNotNull null
                            val size = files.fileSize(i)
                            if (files.padFileAt(i) || size !in 1..MAX_FILE) null else Triple(i, size, mime)
                        }
                        val selected = if (index != null) candidates.find { it.first == index }
                            else candidates.sortedWith(compareByDescending<Triple<Int, Long, String>> { it.second }.thenBy { it.first }).firstOrNull()
                        requireNotNull(selected) { "The selected torrent has no supported video." }
                        val (fileIndex, size, mime) = selected
                        val file = File(directory, files.filePath(fileIndex)).canonicalFile
                        require(file.path.startsWith(directory.canonicalPath + File.separator)) { "Invalid torrent file path." }
                        require(directory.usableSpace > size + 16 * 1024 * 1024) { "Not enough space for this torrent." }
                        val priorities = Array(count) { if (it == fileIndex) Priority.NORMAL else Priority.IGNORE }
                        val flags = TorrentFlags.SEQUENTIAL_DOWNLOAD.or_(TorrentFlags.DISABLE_DHT)
                            .or_(TorrentFlags.DISABLE_PEX).or_(TorrentFlags.DISABLE_LSD)
                        manager.download(info, directory, null, priorities, null, flags)
                        var handle: TorrentHandle? = null
                        repeat(100) {
                            if (session.closed) return@withLock
                            if (handle == null) {
                                handle = manager.find(info)
                                if (handle == null || !requireNotNull(handle).isValid) {
                                    handle = null
                                    delay(100)
                                }
                            }
                        }
                        val activeHandle = requireNotNull(handle) { "Could not start the torrent." }
                        synchronized(guard) { session.handle = activeHandle }
                        val reader = TorrentRangeReader(file, size, files.fileOffset(fileIndex), info.pieceLength(),
                            withHandle = { action -> synchronized(guard) {
                                val h = session.handle
                                if (session.closed || h == null) false else action(h)
                            } }, isClosed = { session.closed })
                        mainScope.launch {
                            if (current === session && !session.closed) {
                                mutableState.value = TorrentPlaybackState(active = true)
                                onReady(reader, mime)
                            }
                        }
                        while (!session.closed) delay(250)
                    } finally {
                        info.close()
                    }
                } catch (e: LinkageError) {
                    if (!session.closed) mainScope.launch {
                        if (current === session) {
                            val message = "The native torrent library is unavailable on this device."
                            mutableState.value = TorrentPlaybackState(error = message)
                            onFailure(message)
                        }
                    }
                } catch (e: Exception) {
                    if (!session.closed) mainScope.launch {
                        if (current === session) {
                            val message = e.message ?: "Torrent playback failed."
                            mutableState.value = TorrentPlaybackState(error = message)
                            onFailure(message)
                        }
                    }
                } finally {
                    val manager = synchronized(guard) {
                        session.closed = true
                        session.handle = null
                        session.manager.also { session.manager = null }
                    }
                    manager?.stop()
                    directory.deleteRecursively()
                }
            }
        }
    }

    fun stop() {
        val session = current
        current = null
        if (session != null) synchronized(guard) {
            session.closed = true
            session.manager?.pause()
        }
        mutableState.value = TorrentPlaybackState()
    }

    private companion object {
        val sessionLock = Mutex()
        const val MAX_FILE = 1024L * 1024 * 1024 * 1024
        val trackers = listOf("wss://tracker.openwebtorrent.com", "wss://tracker.btorrent.xyz")
    }
}

private fun videoMime(name: String): String? = when (name.substringAfterLast('.', "").lowercase()) {
    "mp4", "m4v" -> "video/mp4"
    "webm" -> "video/webm"
    "ogv" -> "video/ogg"
    "mov" -> "video/quicktime"
    "mkv" -> "video/x-matroska"
    else -> null
}

package com.watch.app.feature.player.relay

import com.watch.app.core.network.WatchHttpClient
import kotlinx.serialization.Serializable
import java.util.Locale

@Serializable
private data class RelaySession(val sessionId: String)

/** Uploads the bounded rolling playlist and fragments accepted by the room relay. */
internal class RoomHlsRelay(private val http: WatchHttpClient, private val roomId: String) {
    private var sessionId: String? = null
    private val segments = ArrayDeque<Pair<String, Double>>()
    private var sequence = 0L
    private var initialized = false
    private var lastPlaylist: ByteArray? = null
    val masterPath: String?
        get() = sessionId?.let { "/api/room-hls/$roomId/$it/master.m3u8" }

    suspend fun start() {
        val response = http.postEmpty<RelaySession>("/rooms/$roomId/hls-relay")
        require(runCatching { java.util.UUID.fromString(response.sessionId).toString() == response.sessionId }.getOrDefault(false))
        sessionId = response.sessionId
    }

    private suspend fun upload(name: String, bytes: ByteArray) {
        val id = requireNotNull(sessionId)
        require(bytes.isNotEmpty() && bytes.size <= if (name.endsWith(".m3u8")) 64 * 1024 else 4 * 1024 * 1024) {
            "The video produces fragments larger than the relay supports."
        }
        http.uploadBytes<Unit>("PUT", "/rooms/$roomId/hls-relay/$id/$name", bytes,
            mapOf("Content-Type" to "application/octet-stream"))
    }

    suspend fun initialize(bytes: ByteArray) {
        upload("init-1.m4s", bytes)
        initialized = true
    }

    suspend fun segment(bytes: ByteArray, duration: Double): Boolean {
        check(initialized && duration > 0 && duration <= 10) { "The video has keyframes too far apart for the relay." }
        val name = "segment-1-${sequence++}.m4s"
        upload(name, bytes)
        segments.addLast(name to duration)
        while (segments.size > 6) segments.removeFirst()
        val first = sequence - segments.size
        val playlist = buildString {
            append("#EXTM3U\n#EXT-X-VERSION:7\n#EXT-X-TARGETDURATION:10\n")
            append("#EXT-X-MEDIA-SEQUENCE:$first\n#EXT-X-MAP:URI=\"init-1.m4s\"\n")
            for ((file, seconds) in segments) {
                append("#EXTINF:${String.format(Locale.US, "%.3f", seconds)},\n$file\n")
            }
        }
        lastPlaylist = playlist.toByteArray()
        upload("playlist-1.m3u8", requireNotNull(lastPlaylist))
        if (sequence == 1L) {
            upload("master.m3u8", "#EXTM3U\n#EXT-X-VERSION:7\n#EXT-X-STREAM-INF:BANDWIDTH=4000000\nplaylist-1.m3u8\n".toByteArray())
            return true
        }
        return false
    }

    suspend fun heartbeat() {
        lastPlaylist?.let { upload("playlist-1.m3u8", it) }
    }

    suspend fun close() {
        val id = sessionId ?: return
        sessionId = null
        runCatching { http.deleteNoContent("/rooms/$roomId/hls-relay/$id") }
    }
}

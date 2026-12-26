package com.watch.app.feature.player

import android.net.Uri
import com.watch.app.core.contracts.MediaSubtitleTrack
import com.watch.app.core.contracts.PlaybackSnapshot
import com.watch.app.core.network.WatchHttpClient
import kotlinx.serialization.Serializable
import java.io.ByteArrayOutputStream
import java.io.InputStream

@Serializable
private data class RoomSubtitleList(val items: List<MediaSubtitleTrack>)

internal class RoomSubtitleRepository(private val http: WatchHttpClient, private val roomId: String) {
    fun sourcePath(snapshot: PlaybackSnapshot?): String? {
        if (snapshot?.source?.kind != "url") return null
        val uri = runCatching { Uri.parse(snapshot.source.url) }.getOrNull() ?: return null
        val segments = uri.pathSegments.let { if (it.firstOrNull() == "api") it.drop(1) else it }
        if (segments.size >= 4 && segments[0] == "room-media" && segments[1].equals(roomId, true) &&
            UUID_PATTERN.matches(segments[2]) && (segments[3] == "playback" || segments[3] == "hls")) {
            return "/room-media/${roomId.lowercase()}/${segments[2].lowercase()}/subtitles"
        }
        val itemId = snapshot.currentQueueItemId?.takeIf { UUID_PATTERN.matches(it) } ?: return null
        return "/room-queue-subtitles/${roomId.lowercase()}/${itemId.lowercase()}"
    }

    suspend fun list(path: String): List<MediaSubtitleTrack> = http.get<RoomSubtitleList>(path).items

    suspend fun load(path: String, trackId: String): List<SubtitleCue> {
        require(UUID_PATTERN.matches(trackId)) { "Invalid subtitle identifier." }
        val bytes = http.executeRaw("GET", "$path/${trackId.lowercase()}", null) { response ->
            if (!response.isSuccessful) throw http.toApiException(response)
            val body = response.body ?: error("Empty subtitle response.")
            body.byteStream().use { readBoundedSubtitle(it, 512 * 1024) }
        }
        return SubtitleParser.parseToCues("shared.vtt", bytes.toString(Charsets.UTF_8))
    }

    private companion object {
        val UUID_PATTERN = Regex("^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$", RegexOption.IGNORE_CASE)
    }
}

internal fun readBoundedSubtitle(input: InputStream, limit: Int = SubtitleParser.MAX_SUBTITLE_BYTES): ByteArray {
    val output = ByteArrayOutputStream()
    val buffer = ByteArray(8192)
    while (true) {
        val count = input.read(buffer, 0, minOf(buffer.size, limit + 1 - output.size()))
        if (count < 0) break
        if (count == 0) continue
        output.write(buffer, 0, count)
        require(output.size() <= limit) { "Subtitle file exceeds the size limit." }
    }
    return output.toByteArray()
}

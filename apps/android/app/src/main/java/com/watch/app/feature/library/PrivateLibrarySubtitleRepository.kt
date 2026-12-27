package com.watch.app.feature.library

import com.watch.app.core.network.WatchHttpClient
import com.watch.app.feature.player.SubtitleCue
import com.watch.app.feature.player.SubtitleParser
import com.watch.app.feature.player.readBoundedSubtitle
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

private val subtitleIdPattern = Regex("^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$", RegexOption.IGNORE_CASE)

internal suspend fun loadPrivateLibrarySubtitle(http: WatchHttpClient, assetId: String, trackId: String): List<SubtitleCue> {
    require(subtitleIdPattern.matches(assetId) && subtitleIdPattern.matches(trackId)) { "Invalid subtitle identifier." }
    val bytes = http.executeRaw("GET", "/media-library/${assetId.lowercase()}/subtitles/${trackId.lowercase()}", null) { response ->
        if (!response.isSuccessful) throw http.toApiException(response)
        require(response.header("Content-Type")?.substringBefore(';')?.trim()?.equals("text/vtt", true) == true) {
            "Unexpected subtitle response."
        }
        val body = response.body ?: error("Empty subtitle response.")
        body.byteStream().use { readBoundedSubtitle(it, 512 * 1024) }
    }
    return withContext(Dispatchers.Default) { SubtitleParser.parseToCues("saved.vtt", bytes.toString(Charsets.UTF_8)) }
}

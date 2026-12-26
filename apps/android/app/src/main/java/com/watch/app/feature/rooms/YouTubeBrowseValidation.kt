package com.watch.app.feature.rooms

import com.watch.app.core.contracts.YouTubeVideoCandidate
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull

private val videoIdPattern = Regex("[A-Za-z0-9_-]{11}")
private val playlistIdPattern = Regex("[A-Za-z0-9_-]{10,128}")
private val pageTokenPattern = Regex("[A-Za-z0-9_+=/-]{1,512}")

internal fun validYouTubeQuery(value: String): Boolean {
    val query = value.trim()
    return value.length <= 400 && query.codePointCount(0, query.length) in 2..100 &&
        query.toByteArray(Charsets.UTF_8).size <= 400 && query.none { it.code < 32 || it.code == 127 }
}

internal fun youtubePlaylistId(value: String): String? {
    val input = value.trim()
    if (playlistIdPattern.matches(input)) return input
    if (input.length > 2048) return null
    val url = input.toHttpUrlOrNull() ?: return null
    if (!url.isHttps || url.username.isNotEmpty() || url.password.isNotEmpty() || url.port != 443 ||
        url.host !in setOf("youtube.com", "www.youtube.com", "m.youtube.com", "youtu.be")) return null
    return url.queryParameter("list")?.takeIf(playlistIdPattern::matches)
}

internal fun validPlaylistToken(value: String) = pageTokenPattern.matches(value)

internal fun validateYouTubeVideos(items: List<YouTubeVideoCandidate>, maximum: Int, unique: Boolean) {
    require(items.size <= maximum && items.all { video ->
        videoIdPattern.matches(video.videoId) && video.title.isNotBlank() &&
            video.title.codePointCount(0, video.title.length) <= 120 &&
            video.title.toByteArray(Charsets.UTF_8).size <= 480 &&
            video.title.none { it.code < 32 || it.code == 127 } &&
            (video.channelTitle == null || (video.channelTitle.length in 1..120 &&
                video.channelTitle.none { it.code < 32 || it.code == 127 }))
    } && (!unique || items.map { it.videoId }.distinct().size == items.size)) {
        "YouTube returned invalid video results."
    }
}

package com.watch.app.feature.player

import okhttp3.HttpUrl.Companion.toHttpUrlOrNull

private val mediaExtensions = setOf(
    "mp4", "m4v", "webm", "ogv", "ogg", "mov", "mkv", "avi", "mpg", "mpeg",
    "3gp", "ts", "mp3", "m4a", "aac", "flac", "wav", "opus", "oga", "m3u8", "mpd",
)
private val embedSegments = setOf("embed", "embedded", "embed-player", "iframe", "player")
private val embedQueryKeys = setOf("embed", "embedurl", "player", "iframe")

/** Only HTTPS URLs without credentials are eligible for an embedded player. */
internal fun canEmbedRoomSource(value: String?): Boolean {
    val url = value?.takeIf { it.length <= 2048 }?.toHttpUrlOrNull() ?: return false
    if (!url.isHttps || url.username.isNotEmpty() || url.password.isNotEmpty()) return false
    val extension = url.pathSegments.lastOrNull().orEmpty().substringAfterLast('.', "").lowercase()
    return extension !in mediaExtensions
}

internal fun isKnownRoomEmbed(value: String?): Boolean {
    if (!canEmbedRoomSource(value)) return false
    val url = value!!.toHttpUrlOrNull()!!
    val segments = url.pathSegments.map { it.lowercase() }
    return url.host in setOf("player.vimeo.com", "player.dailymotion.com") ||
        segments.any { it in embedSegments || it.startsWith("embed-") || it.startsWith("embed_") } ||
        url.queryParameterNames.any { it.lowercase() in embedQueryKeys }
}

package com.watch.app.feature.catalog

import android.content.Context
import com.watch.app.R
import com.watch.app.core.contracts.YouTubeVideoCandidate
import kotlinx.serialization.Serializable
import kotlinx.serialization.decodeFromString
import kotlinx.serialization.json.Json

@Serializable
internal data class CuratedYouTubeVideo(
    val videoId: String,
    val title: String,
    val channelTitle: String,
    val topic: String,
) {
    fun candidate() = YouTubeVideoCandidate(videoId, title, channelTitle)
}

internal fun loadCuratedYouTube(context: Context): List<CuratedYouTubeVideo> =
    runCatching {
        context.resources.openRawResource(R.raw.youtube_discovery).bufferedReader().use {
            Json.decodeFromString<List<CuratedYouTubeVideo>>(it.readText())
        }.filter { Regex("^[A-Za-z0-9_-]{11}$").matches(it.videoId) }
    }.getOrDefault(emptyList())

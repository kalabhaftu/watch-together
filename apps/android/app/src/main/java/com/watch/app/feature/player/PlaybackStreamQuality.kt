package com.watch.app.feature.player

import com.watch.app.feature.call.ScreenShareQualityProfile
import io.livekit.android.room.track.VideoCaptureParameter
import io.livekit.android.room.track.VideoEncoding
import io.livekit.android.room.track.VideoPreset
import io.livekit.android.room.track.VideoQuality

/** Simulcast layers match the Web host playback stream. */
private data class PlaybackLayer(val width: Int, val height: Int, val bitrate: Int, val fps: Int) : VideoPreset {
    override val capture get() = VideoCaptureParameter(width, height, fps)
    override val encoding get() = VideoEncoding(bitrate, fps)
}

internal fun playbackStreamLayers(height: Int): List<VideoPreset> {
    val low = PlaybackLayer(320, 180, 160_000, 20)
    val medium = PlaybackLayer(640, 360, 450_000, 20)
    val high = PlaybackLayer(1280, 720, 1_700_000, 30)
    return when {
        height >= 1080 -> listOf(medium, high)
        height >= 720 -> listOf(low, medium)
        else -> listOf(low)
    }
}

internal fun playbackStreamHeight(name: String): Int =
    Regex("^watch-playback-(360|720|1080)p$").matchEntire(name)?.groupValues?.get(1)?.toIntOrNull() ?: 360

internal fun playbackStreamQualities(maxHeight: Int): List<Int> = when {
    maxHeight >= 1080 -> listOf(360, 720, 1080)
    maxHeight >= 720 -> listOf(180, 360, 720)
    else -> listOf(180, 360)
}

internal fun playbackStreamVideoQuality(height: Int?, maxHeight: Int): VideoQuality {
    val bounded = height?.coerceAtMost(maxHeight) ?: maxHeight
    return when {
        maxHeight >= 1080 -> when { bounded <= 360 -> VideoQuality.LOW; bounded <= 720 -> VideoQuality.MEDIUM; else -> VideoQuality.HIGH }
        maxHeight >= 720 -> when { bounded <= 180 -> VideoQuality.LOW; bounded <= 360 -> VideoQuality.MEDIUM; else -> VideoQuality.HIGH }
        bounded <= 180 -> VideoQuality.LOW
        else -> VideoQuality.HIGH
    }
}

internal fun ScreenShareQualityProfile.streamTrackName() = "watch-playback-${height}p"

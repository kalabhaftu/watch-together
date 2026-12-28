package com.watch.app.feature.player

import androidx.annotation.OptIn
import androidx.media3.common.MediaItem
import androidx.media3.common.Player
import androidx.media3.common.util.UnstableApi
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.analytics.AnalyticsListener

data class NativePlaybackInfo(
    val width: Int?,
    val height: Int?,
    val bufferedAheadMs: Long?,
    val droppedFrames: Long,
    val playbackSpeed: Float,
)

/** Reads local Media3 metrics without affecting room playback commands or synchronization. */
@OptIn(UnstableApi::class)
internal class NativePlaybackDiagnostics(private val player: ExoPlayer) {
    private var droppedFrames = 0L
    private val transitions = object : Player.Listener {
        override fun onMediaItemTransition(mediaItem: MediaItem?, reason: Int) {
            droppedFrames = 0L
        }
    }
    private val analytics = object : AnalyticsListener {
        override fun onDroppedVideoFrames(eventTime: AnalyticsListener.EventTime, droppedFrames: Int, elapsedMs: Long) {
            this@NativePlaybackDiagnostics.droppedFrames += droppedFrames.coerceAtLeast(0).toLong()
        }
    }

    init {
        player.addListener(transitions)
        player.addAnalyticsListener(analytics)
    }

    fun read(): NativePlaybackInfo? {
        if (player.currentTimeline.isEmpty || player.playbackState == Player.STATE_IDLE) return null
        val size = player.videoSize
        val position = player.currentPosition
        val buffered = player.bufferedPosition
        return NativePlaybackInfo(
            width = size.width.takeIf { it > 0 },
            height = size.height.takeIf { it > 0 },
            bufferedAheadMs = if (position >= 0 && buffered >= 0) (buffered - position).coerceAtLeast(0) else null,
            droppedFrames = droppedFrames,
            playbackSpeed = player.playbackParameters.speed,
        )
    }

    fun close() {
        player.removeListener(transitions)
        player.removeAnalyticsListener(analytics)
    }
}

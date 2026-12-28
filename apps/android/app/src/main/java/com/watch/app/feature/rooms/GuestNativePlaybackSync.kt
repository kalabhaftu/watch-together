package com.watch.app.feature.rooms

import androidx.annotation.OptIn
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberUpdatedState
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import androidx.media3.common.PlaybackParameters
import androidx.media3.common.Player
import androidx.media3.common.util.UnstableApi
import androidx.media3.exoplayer.ExoPlayer
import com.watch.app.core.contracts.PlaybackSnapshot
import com.watch.app.feature.player.PlaybackSyncClock
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlin.math.abs
import kotlin.math.min
import kotlin.math.sign

/** Keeps an explicitly loaded guest video aligned with the room while foregrounded. */
@OptIn(UnstableApi::class)
@Composable
internal fun GuestNativePlaybackSync(
    player: ExoPlayer,
    approvedUrl: String?,
    snapshot: PlaybackSnapshot?,
    offsetMs: Long,
    onDuration: (Long) -> Unit,
) {
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    val latestSnapshot by rememberUpdatedState(snapshot)
    val latestOffset by rememberUpdatedState(offsetMs)
    val updateDuration by rememberUpdatedState(onDuration)
    DisposableEffect(lifecycle, player) {
        val observer = LifecycleEventObserver { _, event ->
            if (event == Lifecycle.Event.ON_STOP) player.pause()
        }
        lifecycle.addObserver(observer)
        onDispose { lifecycle.removeObserver(observer) }
    }
    LaunchedEffect(player, approvedUrl, snapshot?.revision, lifecycle) {
        if (approvedUrl == null) return@LaunchedEffect
        lifecycle.repeatOnLifecycle(Lifecycle.State.STARTED) {
            while (isActive) {
                val current = latestSnapshot
                val loadedUrl = player.currentMediaItem?.localConfiguration?.uri?.toString()
                if (current != null && loadedUrl == approvedUrl && player.playbackState != Player.STATE_IDLE) {
                    val duration = player.duration.takeIf { it > 0 && player.isCurrentMediaItemSeekable && !player.isCurrentMediaItemLive } ?: 0L
                    updateDuration(duration)
                    var target = PlaybackSyncClock.expectedPositionMs(current, latestOffset)
                    if (duration > 0) {
                        if (current.loop && current.isPlaying) target %= duration
                        target = target.coerceIn(0L, if (current.isPlaying) (duration - 50).coerceAtLeast(0) else duration)
                    }
                    player.repeatMode = if (current.loop) Player.REPEAT_MODE_ONE else Player.REPEAT_MODE_OFF
                    if (!current.isPlaying && player.playWhenReady) player.pause()
                    val drift = target - player.currentPosition
                    val canSeek = duration > 0 && player.isCurrentMediaItemSeekable
                    val rate = current.playbackRate.coerceIn(0.25, 2.0)
                    val speed = if (canSeek && !player.isPlayingAd && abs(drift) > if (current.isPlaying) 1_250L else 50L) {
                        player.seekTo(target.coerceAtLeast(0))
                        rate
                    } else if (current.isPlaying && abs(drift) > 150L && canSeek) {
                        (rate + sign(drift.toDouble()) * min(0.08, abs(drift) * 0.00004)).coerceIn(0.25, 2.0)
                    } else rate
                    if (player.playbackParameters.speed != speed.toFloat()) player.playbackParameters = PlaybackParameters(speed.toFloat())
                    if (current.isPlaying && !player.playWhenReady) player.play()
                }
                delay(1_500)
            }
        }
    }
}

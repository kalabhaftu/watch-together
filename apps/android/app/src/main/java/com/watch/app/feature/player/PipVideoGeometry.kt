package com.watch.app.feature.player

import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.ui.platform.LocalContext
import androidx.media3.common.Player
import androidx.media3.common.VideoSize

/** Keeps PiP geometry aligned with the actual local video while this stage is present. */
@Composable
internal fun BindPipVideoGeometry(player: Player, enabled: Boolean) {
    val activity = LocalContext.current.findPipActivity()
    DisposableEffect(player, activity, enabled) {
        if (!enabled || activity == null) return@DisposableEffect onDispose { }
        fun update(size: VideoSize) {
            PipHelper.updateVideoSize(activity, size.width, size.height, size.pixelWidthHeightRatio)
        }
        val listener = object : Player.Listener {
            override fun onVideoSizeChanged(videoSize: VideoSize) = update(videoSize)
        }
        player.addListener(listener)
        update(player.videoSize)
        onDispose {
            player.removeListener(listener)
            PipHelper.clearVideoSize(activity)
        }
    }
}

package com.watch.app.feature.rooms

import android.widget.FrameLayout
import androidx.annotation.OptIn
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.IconButton
import androidx.compose.material3.Slider
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import androidx.media3.common.util.UnstableApi
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.ui.PlayerView
import com.watch.app.core.design.WatchIcon
import com.watch.app.core.design.WatchIcons

@OptIn(UnstableApi::class)
@Composable
internal fun GuestVideoSurface(player: ExoPlayer, modifier: Modifier = Modifier) {
    AndroidView(
        factory = { context ->
            PlayerView(context).apply {
                useController = false
                layoutParams = FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT)
                this.player = player
            }
        },
        onRelease = { it.player = null },
        modifier = modifier,
    )
}

@Composable
internal fun GuestLocalVideoControls(player: ExoPlayer, onFullscreen: () -> Unit) {
    var volume by remember(player) { mutableFloatStateOf(player.volume) }
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
        Text("Volume")
        Slider(value = volume, onValueChange = { volume = it; player.volume = it }, modifier = Modifier.weight(1f))
        IconButton(onClick = onFullscreen) {
            WatchIcon(WatchIcons.Maximize01, "Fullscreen")
        }
    }
}

@Composable
internal fun GuestVideoFullscreenDialog(player: ExoPlayer, onDismiss: () -> Unit) {
    Dialog(onDismissRequest = onDismiss, properties = DialogProperties(usePlatformDefaultWidth = false, decorFitsSystemWindows = true)) {
        Box(Modifier.fillMaxSize().background(Color.Black)) {
            GuestVideoSurface(player, Modifier.fillMaxSize())
            IconButton(onClick = onDismiss, modifier = Modifier.align(Alignment.TopEnd).padding(8.dp).background(Color.Black.copy(alpha = 0.6f))) {
                WatchIcon(WatchIcons.MinimizeScreen, "Exit fullscreen", tint = Color.White)
            }
        }
    }
}

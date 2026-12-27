package com.watch.app.feature.call

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.displayCutout
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.union
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.IconButton
import androidx.compose.material3.Surface
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import androidx.compose.ui.window.DialogWindowProvider
import com.watch.app.WatchSystemBars
import com.watch.app.core.design.WatchIcon
import com.watch.app.core.design.WatchIcons
import io.livekit.android.room.Room

@Composable
internal fun CallMediaTileCard(
    room: Room,
    tile: CallVideoTile,
    focused: Boolean,
    onToggleFocus: () -> Unit,
    onFullscreen: () -> Unit,
    modifier: Modifier = Modifier,
    thumbnail: Boolean = false,
    onToggleMute: (() -> Unit)? = null,
    muted: Boolean = false,
) {
    Box(modifier) {
        LiveKitVideoTileView(room, tile, Modifier.fillMaxSize())
        if (thumbnail) {
            Box(
                Modifier.fillMaxSize().clickable(
                    onClickLabel = "Enlarge ${tile.displayName}",
                    onClick = onToggleFocus,
                ),
            )
        } else {
            Surface(
                modifier = Modifier.align(Alignment.TopEnd).padding(6.dp),
                color = Color.Black.copy(alpha = 0.65f),
                shape = RoundedCornerShape(8.dp),
            ) {
                Row(horizontalArrangement = Arrangement.spacedBy(2.dp)) {
                    if (onToggleMute != null) {
                        IconButton(onClick = onToggleMute, modifier = Modifier.size(36.dp)) {
                            WatchIcon(if (muted) WatchIcons.VolumeMute01 else WatchIcons.VolumeHigh,
                                if (muted) "Unmute ${tile.displayName}" else "Mute ${tile.displayName}", size = 18.dp)
                        }
                    }
                    IconButton(onClick = onToggleFocus, modifier = Modifier.size(36.dp)) {
                        WatchIcon(if (focused) WatchIcons.Minimize01 else WatchIcons.Maximize01,
                            if (focused) "Show all call media" else "Enlarge ${tile.displayName}", size = 18.dp)
                    }
                    IconButton(onClick = onFullscreen, modifier = Modifier.size(36.dp)) {
                        WatchIcon(WatchIcons.MaximizeScreen, "Fullscreen ${tile.displayName}", size = 18.dp)
                    }
                }
            }
        }
    }
}

@Composable
internal fun FullscreenCallTile(room: Room, tile: CallVideoTile, onDismiss: () -> Unit) {
    Dialog(
        onDismissRequest = onDismiss,
        properties = DialogProperties(usePlatformDefaultWidth = false, decorFitsSystemWindows = false),
    ) {
        val window = (LocalView.current.parent as? DialogWindowProvider)?.window
        DisposableEffect(window) {
            if (window != null) WatchSystemBars.configure(window)
            onDispose { }
        }
        Box(Modifier.fillMaxSize().background(Color.Black)) {
            LiveKitVideoTileView(room, tile, Modifier.fillMaxSize(), fit = true)
            IconButton(
                onClick = onDismiss,
                modifier = Modifier.align(Alignment.TopEnd).windowInsetsPadding(WindowInsets.statusBars.union(WindowInsets.displayCutout)).padding(12.dp),
            ) {
                WatchIcon(WatchIcons.MinimizeScreen, "Exit fullscreen", size = 22.dp, tint = Color.White)
            }
        }
    }
}

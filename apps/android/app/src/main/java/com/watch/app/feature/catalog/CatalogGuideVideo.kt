package com.watch.app.feature.catalog

import androidx.annotation.OptIn
import androidx.core.net.toUri
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.media3.common.MediaItem
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.common.util.UnstableApi
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.ui.PlayerView
import com.watch.app.R
import com.watch.app.core.design.WatchColors
import com.watch.app.core.design.WatchSecondaryButton

/** The bundled, silent Web illustration is shown only after the user opens a service. */
@OptIn(UnstableApi::class)
@Composable
internal fun CatalogGuideVideo() {
    val context = LocalContext.current.applicationContext
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    val player = remember(context) {
        ExoPlayer.Builder(context).build().apply {
            volume = 0f
            repeatMode = Player.REPEAT_MODE_ONE
            setMediaItem(MediaItem.fromUri("android.resource://${context.packageName}/${R.raw.share_tab_audio}".toUri()))
            prepare()
        }
    }
    var playing by remember { mutableStateOf(true) }
    var foreground by remember(lifecycle) { mutableStateOf(lifecycle.currentState.isAtLeast(Lifecycle.State.STARTED)) }
    var failed by remember(player) { mutableStateOf(false) }
    DisposableEffect(player) {
        val listener = object : Player.Listener {
            override fun onPlayerError(error: PlaybackException) { failed = true }
        }
        player.addListener(listener)
        onDispose { player.removeListener(listener); player.release() }
    }
    DisposableEffect(lifecycle) {
        val observer = LifecycleEventObserver { _, event ->
            when (event) {
                Lifecycle.Event.ON_START -> foreground = true
                Lifecycle.Event.ON_STOP -> foreground = false
                else -> Unit
            }
        }
        lifecycle.addObserver(observer)
        onDispose { lifecycle.removeObserver(observer) }
    }
    LaunchedEffect(player, playing, foreground) { player.playWhenReady = playing && foreground && !failed }
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        if (failed) {
            Text("The example video could not be played.", style = MaterialTheme.typography.bodySmall)
        } else {
            AndroidView(
                factory = { ctx -> PlayerView(ctx).apply { this.player = player; useController = false } },
                update = { if (it.player !== player) it.player = player },
                modifier = Modifier.fillMaxWidth().aspectRatio(16f / 9f).semantics {
                    contentDescription = "Example of selecting a browser tab for screen sharing"
                },
            )
            WatchSecondaryButton(if (playing) "Pause example" else "Play example", { playing = !playing })
        }
        Text(
            "Example in desktop Chrome. On Android, select the app or screen in the system consent dialog.",
            style = MaterialTheme.typography.bodySmall,
            color = WatchColors.textSecondary,
        )
    }
}

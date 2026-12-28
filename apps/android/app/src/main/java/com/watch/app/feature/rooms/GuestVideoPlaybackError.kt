package com.watch.app.feature.rooms

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.unit.dp
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.exoplayer.ExoPlayer
import com.watch.app.core.design.WatchBanner
import com.watch.app.core.design.WatchSecondaryButton

@Composable
internal fun GuestVideoPlaybackError(player: ExoPlayer, sourceUrl: String?) {
    var failed by remember(player, sourceUrl) { mutableStateOf(sourceUrl != null && player.playerError != null) }
    DisposableEffect(player, sourceUrl) {
        val listener = object : Player.Listener {
            override fun onPlayerError(error: PlaybackException) { failed = true }
            override fun onPlaybackStateChanged(playbackState: Int) {
                if (playbackState == Player.STATE_READY) failed = false
            }
        }
        if (sourceUrl != null) player.addListener(listener)
        onDispose { if (sourceUrl != null) player.removeListener(listener) }
    }
    if (sourceUrl != null && failed) {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            WatchBanner("This video could not play on your device.", isError = true)
            WatchSecondaryButton("Retry", onClick = {
                failed = false
                player.prepare()
            })
        }
    }
}

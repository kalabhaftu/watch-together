package com.watch.app.feature.player

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.watch.app.core.contracts.PlaybackSnapshot
import com.watch.app.core.contracts.readLocalFileName
import com.watch.app.core.design.WatchBanner
import com.watch.app.core.design.WatchPrimaryButton
import com.watch.app.core.design.WatchSecondaryButton
import com.watch.app.feature.call.LiveKitVideoTileView

@Composable
internal fun HostPlaybackStreamStage(
    subscriber: RoomPlaybackStreamSubscriber,
    snapshot: PlaybackSnapshot,
    onUseLocalFile: () -> Unit,
) {
    val state by subscriber.state.collectAsState()
    val room = state.room
    val video = state.video
    if (room != null && video != null) {
        Box(Modifier.fillMaxSize()) {
            LiveKitVideoTileView(room, video, Modifier.fillMaxSize())
            state.maxVideoHeight?.let { maxHeight ->
                val options = listOf<Int?>(null) + playbackStreamQualities(maxHeight)
                Box(Modifier.align(Alignment.BottomStart)) {
                    PlayerOptionSelector("Stream quality", state.videoHeight,
                        state.videoHeight?.let { "${it}p" } ?: "Auto · up to ${maxHeight}p",
                        options.map { it to (it?.let { height -> "${height}p" } ?: "Auto · up to ${maxHeight}p") },
                        onSelect = subscriber::setVideoHeight)
                }
            }
            if (state.audioInterrupted) {
                Box(Modifier.align(Alignment.BottomCenter)) {
                    WatchBanner(message = "Stream audio is paused while another app uses audio.")
                }
            }
            Box(Modifier.align(Alignment.TopEnd)) {
                WatchSecondaryButton(text = "Disconnect", onClick = subscriber::disconnect)
            }
        }
    } else {
        Column(
            Modifier.padding(16.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            Text(snapshot.source.fileName?.let(::readLocalFileName) ?: snapshot.title, style = MaterialTheme.typography.titleMedium)
            Text(if (room != null) "Waiting for host video" else "A host stream is available.")
            state.error?.let { WatchBanner(message = it, isError = true) }
            if (room == null) {
                WatchPrimaryButton(
                    text = if (state.connecting) "Connecting…" else "Connect to host stream",
                    busy = state.connecting,
                    onClick = { subscriber.connect(snapshot) },
                )
                if (!state.connecting) WatchSecondaryButton(text = "Use matching local file", onClick = {
                    subscriber.disconnect()
                    onUseLocalFile()
                })
            } else {
                WatchSecondaryButton(text = "Disconnect", onClick = subscriber::disconnect)
            }
        }
    }
}

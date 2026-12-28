package com.watch.app.feature.player

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.unit.dp
import com.watch.app.core.design.WatchBanner
import com.watch.app.core.design.WatchSecondaryButton

@Composable
internal fun HlsRelayControls(controller: RoomPlaybackController) {
    val state by controller.hlsPublisher.state.collectAsState()
    val playback by controller.state.collectAsState()
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Text("HLS relay", style = MaterialTheme.typography.titleSmall)
        Text("Share a playing local video through the room relay. The room source will change. Unsupported tracks use device codecs.",
            style = MaterialTheme.typography.bodySmall)
        state.error?.let { WatchBanner(it, isError = true) }
        if (state.starting || state.publishing) {
            WatchSecondaryButton(if (state.starting) "Cancel HLS sharing" else "Stop HLS sharing", controller.hlsPublisher::stop)
        } else {
            WatchSecondaryButton("Share through HLS relay", { controller.startHlsSharing() },
                enabled = playback.snapshot?.isPlaying == true)
            if (state.error != null) {
                WatchSecondaryButton("Transcode and share", { controller.startHlsSharing(transcode = true) },
                    enabled = playback.snapshot?.isPlaying == true)
            }
        }
    }
}

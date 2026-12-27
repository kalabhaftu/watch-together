package com.watch.app.feature.player

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.unit.dp
import androidx.compose.ui.platform.LocalContext
import com.watch.app.core.design.WatchBanner
import com.watch.app.core.design.WatchPrimaryButton
import com.watch.app.core.design.WatchSecondaryButton
import com.watch.app.feature.call.ScreenShareQualityMode
import com.watch.app.feature.call.screenShareQualityProfile

@Composable
internal fun LocalFileStreamControls(controller: RoomPlaybackController, onChooseAnother: () -> Unit) {
    val state by controller.hostPublisher.state.collectAsState()
    val context = LocalContext.current
    val profile = screenShareQualityProfile(context, state.qualityMode)
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Text("Host stream", style = MaterialTheme.typography.titleSmall)
        Text("Streams the selected video without audio.", style = MaterialTheme.typography.bodySmall)
        Text("Stream quality · ${profile.height}p · ${profile.fps} fps", style = MaterialTheme.typography.bodySmall)
        PlayerOptionSelector("Stream quality", state.qualityMode, state.qualityMode.label,
            ScreenShareQualityMode.entries.map { it to it.label },
            enabled = !state.publishing && !state.connecting, onSelect = controller.hostPublisher::setQualityMode)
        state.error?.let { WatchBanner(message = it, isError = true) }
        if (state.publishing || state.connecting) {
            WatchSecondaryButton(text = if (state.connecting) "Cancel host stream" else "Stop host stream", onClick = { controller.hostPublisher.stop() })
        } else {
            WatchPrimaryButton(text = "Stream video to room", onClick = controller::startHostStream)
            WatchSecondaryButton(text = "Choose another local video", onClick = onChooseAnother)
        }
    }
}

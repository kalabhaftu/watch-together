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
import com.watch.app.core.design.WatchPrimaryButton
import com.watch.app.core.design.WatchSecondaryButton

@Composable
internal fun LocalFileStreamControls(controller: RoomPlaybackController, onChooseAnother: () -> Unit) {
    val state by controller.hostPublisher.state.collectAsState()
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Text("Host stream", style = MaterialTheme.typography.titleSmall)
        Text("Streams the selected video without audio.", style = MaterialTheme.typography.bodySmall)
        state.error?.let { WatchBanner(message = it, isError = true) }
        if (state.publishing || state.connecting) {
            WatchSecondaryButton(text = if (state.connecting) "Cancel host stream" else "Stop host stream", onClick = { controller.hostPublisher.stop() })
        } else {
            WatchPrimaryButton(text = "Stream video to room", onClick = controller::startHostStream)
            WatchSecondaryButton(text = "Choose another local video", onClick = onChooseAnother)
        }
    }
}

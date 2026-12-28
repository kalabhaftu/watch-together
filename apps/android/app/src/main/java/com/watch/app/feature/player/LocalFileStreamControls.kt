package com.watch.app.feature.player

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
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
    var showAudioConsent by remember { mutableStateOf(false) }
    var audioPermissionDenied by remember { mutableStateOf(false) }
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Text("Host stream", style = MaterialTheme.typography.titleSmall)
        Text("Choose whether to share the file's audio with the room.", style = MaterialTheme.typography.bodySmall)
        Text("Stream quality · ${profile.height}p · ${profile.fps} fps", style = MaterialTheme.typography.bodySmall)
        PlayerOptionSelector("Stream quality", state.qualityMode, state.qualityMode.label,
            ScreenShareQualityMode.entries.map { it to it.label },
            enabled = !state.publishing && !state.connecting, onSelect = controller.hostPublisher::setQualityMode)
        state.error?.let { WatchBanner(message = it, isError = true) }
        if (audioPermissionDenied) {
            WatchBanner(message = "Microphone permission was denied. You can still stream video without audio.", isError = true)
        }
        if (state.publishing || state.connecting) {
            WatchSecondaryButton(text = if (state.connecting) "Cancel host stream" else "Stop host stream", onClick = { controller.hostPublisher.stop() })
        } else {
            WatchPrimaryButton(text = "Stream video to room", onClick = { controller.startHostStream() })
            WatchSecondaryButton(text = "Stream video and file audio", onClick = {
                audioPermissionDenied = false
                showAudioConsent = true
            })
            WatchSecondaryButton(text = "Choose another local video", onClick = onChooseAnother)
        }
        PeerPlaybackControls(controller, hosting = true)
        HlsRelayControls(controller)
    }
    if (showAudioConsent) {
        FileStreamAudioConsent(
            onDismiss = { showAudioConsent = false },
            onAllowed = { showAudioConsent = false; controller.startHostStream(shareAudio = true) },
            onDenied = { showAudioConsent = false; audioPermissionDenied = true },
        )
    }
}

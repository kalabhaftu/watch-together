package com.watch.app.feature.call

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Slider
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import kotlin.math.roundToInt

/** Adjusts the shared playback level without changing the microphone level. */
@Composable
internal fun ScreenShareAudioLevelControl(level: Float, onLevelChange: (Float) -> Unit) {
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Text("Device audio level · ${(level * 100).roundToInt()}%", style = MaterialTheme.typography.bodyMedium)
        Slider(
            value = level,
            onValueChange = onLevelChange,
            modifier = Modifier.semantics { contentDescription = "Device audio level" },
        )
        Text("Device audio is mixed with your microphone and stops when you mute it.",
            style = MaterialTheme.typography.bodySmall)
    }
}

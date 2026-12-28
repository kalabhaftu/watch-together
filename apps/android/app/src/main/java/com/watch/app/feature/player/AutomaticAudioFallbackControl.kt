package com.watch.app.feature.player

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier

@Composable
internal fun AutomaticAudioFallbackControl(fallback: PlaybackAutomaticAudioFallback) {
    val enabled by fallback.enabled.collectAsState()
    val allowed by fallback.allowed.collectAsState()
    Column {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
            Text("Automatic audio fallback")
            Switch(checked = enabled, onCheckedChange = fallback::setEnabled, enabled = allowed)
        }
        if (enabled) Text(
            "Video returns when the connection improves. Choosing a quality manually turns this off.",
            style = MaterialTheme.typography.bodySmall,
        )
    }
}

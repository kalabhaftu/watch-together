package com.watch.app.feature.account

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.watch.app.core.contracts.AccountSettings
import com.watch.app.core.design.WatchColors
import com.watch.app.core.design.WatchSurfaceCard

private val qualityOptions = listOf(
    "auto" to "Automatic",
    "high" to "High quality",
    "balanced" to "Balanced",
    "data-saver" to "Data Saver",
    "extreme" to "Extreme Data Saver",
    "audio-only" to "Audio only",
)

private val youtubeOptions = listOf(
    "watch" to "Watch controls",
    "native" to "Watch and YouTube controls",
    "youtube" to "YouTube only",
)

@Composable
internal fun PlaybackSettingsCard(
    settings: AccountSettings,
    busy: Boolean,
    onSelectDataSaver: (String) -> Unit,
    onSelectYouTubeMode: (String) -> Unit,
) {
    WatchSurfaceCard {
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Text("Playback & data", style = MaterialTheme.typography.titleLarge)
            AccountPlaybackModePicker("Default playback quality", settings.dataSaverMode, qualityOptions, busy, onSelectDataSaver)
            Text(
                "Audio only uses separate Watch audio playlists when available. Other sources target low video quality where supported. Camera and screen sharing keep their own controls.",
                style = MaterialTheme.typography.bodySmall,
                color = WatchColors.textSecondary,
            )
            AccountPlaybackModePicker("YouTube controls", settings.youtubeControlsMode, youtubeOptions, busy, onSelectYouTubeMode)
            Text(
                "YouTube controls let you choose quality and captions in the player. This setting applies to all rooms.",
                style = MaterialTheme.typography.bodySmall,
                color = WatchColors.textSecondary,
            )
        }
    }
}

@Composable
private fun AccountPlaybackModePicker(
    label: String, selected: String, options: List<Pair<String, String>>, busy: Boolean, onSelect: (String) -> Unit,
) {
    var expanded by remember { mutableStateOf(false) }
    Text(label, style = MaterialTheme.typography.titleSmall, color = WatchColors.textSecondary)
    Box {
        OutlinedButton(onClick = { expanded = true }, enabled = !busy, modifier = Modifier.fillMaxWidth()) {
            Text(options.firstOrNull { it.first == selected }?.second ?: "Unknown setting")
        }
        DropdownMenu(expanded = expanded, onDismissRequest = { expanded = false }) {
            options.forEach { (value, title) ->
                DropdownMenuItem(text = { Text(title) }, onClick = {
                    expanded = false
                    if (value != selected) onSelect(value)
                })
            }
        }
    }
}

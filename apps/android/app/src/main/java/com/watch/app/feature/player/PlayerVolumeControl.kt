package com.watch.app.feature.player

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.width
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.IconButton
import androidx.compose.material3.Slider
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.watch.app.core.design.WatchIcon
import com.watch.app.core.design.WatchIcons
import kotlin.math.roundToInt

@Composable
internal fun PlayerVolumeControl(state: PlayerUiState, onToggleMute: () -> Unit, onVolumeChange: (Float) -> Unit) {
    var expanded by remember { mutableStateOf(false) }
    val volume = if (state.muted) 0f else state.localVolume
    Box {
        IconButton(onClick = { expanded = true }) {
            WatchIcon(
                icon = if (volume <= 0f) WatchIcons.VolumeMute else WatchIcons.VolumeHigh,
                contentDescription = "Local volume",
                size = 18.dp,
            )
        }
        DropdownMenu(expanded = expanded, onDismissRequest = { expanded = false }) {
            Row(
                modifier = Modifier.width(240.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(4.dp),
            ) {
                IconButton(onClick = onToggleMute) {
                    WatchIcon(
                        icon = if (volume <= 0f) WatchIcons.VolumeMute else WatchIcons.VolumeHigh,
                        contentDescription = if (volume <= 0f) "Unmute" else "Mute",
                        size = 18.dp,
                    )
                }
                Slider(value = volume, onValueChange = onVolumeChange, modifier = Modifier.weight(1f))
                Text("${(volume * 100).roundToInt()}%")
            }
        }
    }
}

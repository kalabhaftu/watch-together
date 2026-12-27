package com.watch.app.feature.player

import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.watch.app.core.design.WatchIcon
import com.watch.app.core.design.WatchIcons
import com.watch.app.core.design.WatchTokens

@Composable
internal fun PlaybackRateSelector(state: PlayerUiState, enabled: Boolean, onSelect: (Double) -> Unit) {
    val current = state.snapshot?.playbackRate ?: 1.0
    val options = PlaybackRateOptions.forPlayer(state.youTubeVideoId != null, state.youTubeRates, current)
    var expanded by remember { mutableStateOf(false) }
    Row(verticalAlignment = Alignment.CenterVertically) {
        TextButton(
            onClick = { expanded = true },
            enabled = enabled && options.isNotEmpty(),
            modifier = Modifier.semantics { contentDescription = "Playback speed, ${PlaybackRateOptions.label(current)}" },
        ) {
            Text(PlaybackRateOptions.label(current), color = WatchTokens.colorTextPrimary)
            WatchIcon(WatchIcons.ArrowDown01, null, Modifier.padding(start = 2.dp), size = 16.dp)
        }
        DropdownMenu(expanded = expanded, onDismissRequest = { expanded = false },
            shape = RoundedCornerShape(10.dp), containerColor = WatchTokens.colorSurface) {
            options.forEach { rate ->
                DropdownMenuItem(
                    text = { Text(PlaybackRateOptions.label(rate), color = WatchTokens.colorTextPrimary) },
                    onClick = { expanded = false; if (rate != current) onSelect(rate) },
                    trailingIcon = if (rate == current) ({ WatchIcon(WatchIcons.Tick02, null, size = 18.dp) }) else null,
                )
            }
        }
    }
}

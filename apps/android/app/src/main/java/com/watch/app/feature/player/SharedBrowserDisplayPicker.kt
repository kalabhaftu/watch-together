package com.watch.app.feature.player

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import com.watch.app.core.contracts.SharedBrowserScreenPreset

private fun screenLabel(preset: SharedBrowserScreenPreset?) = when (preset) {
    null -> "Server default"
    SharedBrowserScreenPreset.LOW_BANDWIDTH -> "Low bandwidth · 540p, 15 fps"
    SharedBrowserScreenPreset.HD -> "HD · 720p, 30 fps"
    SharedBrowserScreenPreset.FULL_HD -> "Full HD · 1080p, 30 fps"
}

@Composable
internal fun SharedBrowserDisplayPicker(
    selected: SharedBrowserScreenPreset?, presets: List<SharedBrowserScreenPreset>?, enabled: Boolean,
    onSelect: (SharedBrowserScreenPreset?) -> Unit,
) {
    var expanded by remember { mutableStateOf(false) }
    Text("Browser display quality")
    Box {
        OutlinedButton(onClick = { expanded = true }, enabled = enabled, modifier = Modifier.fillMaxWidth()) {
            Text(screenLabel(selected))
        }
        DropdownMenu(expanded = expanded, onDismissRequest = { expanded = false }) {
            DropdownMenuItem(text = { Text(screenLabel(null)) }, onClick = { expanded = false; onSelect(null) })
            (presets ?: listOf(SharedBrowserScreenPreset.LOW_BANDWIDTH)).forEach { preset ->
                DropdownMenuItem(text = { Text(screenLabel(preset)) }, onClick = { expanded = false; onSelect(preset) })
            }
        }
    }
}

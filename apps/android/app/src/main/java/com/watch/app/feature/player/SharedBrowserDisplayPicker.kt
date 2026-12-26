package com.watch.app.feature.player

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.unit.dp
import com.watch.app.core.contracts.SharedBrowserScreenPreset

@Composable
internal fun SharedBrowserDisplayPicker(
    selected: SharedBrowserScreenPreset?,
    enabled: Boolean,
    onSelect: (SharedBrowserScreenPreset?) -> Unit,
) {
    Text("Browser display quality")
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        FilterChip(selected = selected == null, onClick = { onSelect(null) }, enabled = enabled,
            label = { Text("Server default") })
        FilterChip(selected = selected == SharedBrowserScreenPreset.LOW_BANDWIDTH,
            onClick = { onSelect(SharedBrowserScreenPreset.LOW_BANDWIDTH) }, enabled = enabled,
            label = { Text("540p · 15 fps") })
    }
}

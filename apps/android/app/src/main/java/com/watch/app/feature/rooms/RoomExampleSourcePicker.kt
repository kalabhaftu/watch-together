package com.watch.app.feature.rooms

import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.foundation.layout.Box

@Composable
internal fun RoomExampleSourcePicker(enabled: Boolean = true, onSelect: (RoomExampleSource) -> Unit) {
    var expanded by remember { mutableStateOf(false) }
    Box {
        TextButton(onClick = { expanded = true }, enabled = enabled) { Text("Example sources") }
        DropdownMenu(expanded = expanded && enabled, onDismissRequest = { expanded = false }) {
            roomExampleSources.forEach { source ->
                DropdownMenuItem(
                    text = { Text("${source.title} · ${source.format}") },
                    onClick = { expanded = false; onSelect(source) },
                )
            }
        }
    }
}

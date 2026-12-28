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
import com.watch.app.core.contracts.SharedBrowserCloudProfile

@Composable
internal fun SharedBrowserCloudPicker(
    profiles: List<SharedBrowserCloudProfile>, selected: String?, enabled: Boolean,
    onSelect: (String?) -> Unit,
) {
    if (profiles.none { it.id != "default" }) return
    var expanded by remember { mutableStateOf(false) }
    Text("Browser location and size")
    Box {
        OutlinedButton(onClick = { expanded = true }, enabled = enabled, modifier = Modifier.fillMaxWidth()) {
            Text(profiles.find { it.id == selected }?.label ?: "Server default")
        }
        DropdownMenu(expanded = expanded, onDismissRequest = { expanded = false }) {
            DropdownMenuItem(text = { Text("Server default") }, onClick = { expanded = false; onSelect(null) })
            profiles.filter { it.id != "default" }.forEach { profile ->
                DropdownMenuItem(text = { Text(profile.label) }, onClick = { expanded = false; onSelect(profile.id) })
            }
        }
    }
}

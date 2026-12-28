package com.watch.app.feature.player

import androidx.compose.foundation.layout.Box
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue

@Composable
internal fun SharedBrowserPermissions(
    currentUserId: String,
    controllerUserId: String?,
    members: List<Pair<String, String>>,
    enabled: Boolean,
    onAssign: (String?) -> Unit,
) {
    var open by remember { mutableStateOf(false) }
    val candidates = (listOf(currentUserId to "Room owner") + members).distinctBy { it.first.lowercase() }
    val controller = candidates.firstOrNull { it.first.equals(controllerUserId, ignoreCase = true) }?.second
    Box {
        TextButton(onClick = { open = true }, enabled = enabled) {
            Text("Browser permissions · ${controller ?: "View only"}")
        }
        DropdownMenu(expanded = open && enabled, onDismissRequest = { open = false }) {
            DropdownMenuItem(text = { Text("No one (view only)") }, onClick = {
                open = false
                onAssign(null)
            })
            candidates.forEach { (id, name) ->
                DropdownMenuItem(text = { Text(name) }, onClick = {
                    open = false
                    onAssign(id)
                })
            }
        }
    }
}

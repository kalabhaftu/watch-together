package com.watch.app.feature.catalog

import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.IconButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.graphics.vector.ImageVector
import com.watch.app.core.design.WatchIcon
import com.watch.app.core.design.WatchIcons

@Composable
internal fun RoomActivityOptions(
    activity: PlayActivitySession,
    roomOwner: Boolean,
    busy: Boolean,
    onAction: (String) -> Unit,
) {
    val host = activity.hostId == activity.viewerId
    val joined = activity.players.any { it.id == activity.viewerId }
    val actions = buildList {
        if (!joined && (activity.status == "lobby" || activity.kind in setOf("whiteboard", "piano", "web-view"))) {
            add(ActivityOption("join", "Join activity", WatchIcons.Play))
        }
        if (joined && !host) add(ActivityOption("leave", "Leave activity", WatchIcons.ArrowLeft01))
        if (host && activity.status == "finished") add(ActivityOption("reset", "Play again", WatchIcons.Refresh01))
        if (host || roomOwner) add(ActivityOption("end", "End activity", WatchIcons.Cancel01))
    }
    if (actions.isEmpty()) return
    var expanded by remember(activity.id) { mutableStateOf(false) }
    IconButton(onClick = { expanded = true }, enabled = !busy) {
        WatchIcon(WatchIcons.MoreHorizontal, "Activity options")
        DropdownMenu(expanded = expanded, onDismissRequest = { expanded = false }) {
            actions.forEach { action ->
                DropdownMenuItem(
                    text = { androidx.compose.material3.Text(action.label) },
                    leadingIcon = { WatchIcon(action.icon, null) },
                    onClick = { expanded = false; onAction(action.type) },
                )
            }
        }
    }
}

private data class ActivityOption(val type: String, val label: String, val icon: ImageVector)

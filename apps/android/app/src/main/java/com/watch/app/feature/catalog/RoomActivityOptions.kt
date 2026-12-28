package com.watch.app.feature.catalog

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Row
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.unit.dp
import com.watch.app.core.design.WatchAdaptiveAction
import com.watch.app.core.design.WatchIcons
import androidx.compose.ui.graphics.vector.ImageVector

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
    BoxWithConstraints {
        val measurer = rememberTextMeasurer()
        val density = LocalDensity.current
        val style = MaterialTheme.typography.labelLarge
        val labelWidth = actions.fold(0.dp) { total, action ->
            val width = measurer.measure(AnnotatedString(action.label), style = style, maxLines = 1).size.width
            total + with(density) { width.toDp() }
        }
        // Reserve room for the activity title and close button in the parent toolbar.
        val showLabels = labelWidth + (58.dp * actions.size) + (6.dp * (actions.size - 1)) + 130.dp <= maxWidth
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
            actions.forEach { action ->
                WatchAdaptiveAction(action.label, action.icon, showLabels, enabled = !busy) { onAction(action.type) }
            }
        }
    }
}

private data class ActivityOption(val type: String, val label: String, val icon: ImageVector)

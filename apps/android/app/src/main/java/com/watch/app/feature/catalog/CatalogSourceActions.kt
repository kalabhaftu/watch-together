package com.watch.app.feature.catalog

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Row
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.watch.app.core.design.WatchAdaptiveAction
import com.watch.app.core.design.WatchIcons

@Composable
internal fun CatalogSourceActions(
    owner: Boolean,
    currentActivity: String?,
    onSource: (CatalogSource) -> Unit,
    onJoinActivity: () -> Unit,
) {
    BoxWithConstraints(Modifier) {
        val showLabels = !owner || maxWidth >= 620.dp
        Row(
            horizontalArrangement = Arrangement.spacedBy(6.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            if (owner) {
                WatchAdaptiveAction("Video link", WatchIcons.Link01, showLabels) { onSource(CatalogSource.LINK) }
                WatchAdaptiveAction("Local file", WatchIcons.ComputerVideo, showLabels) { onSource(CatalogSource.FILE) }
                WatchAdaptiveAction("My library", WatchIcons.FolderVideo, showLabels) { onSource(CatalogSource.LIBRARY) }
            }
            val activityLabel = currentActivity?.let { "Join ${it.replace('-', ' ')}" } ?: "Join current activity"
            WatchAdaptiveAction(activityLabel, WatchIcons.PlayCircle, showLabels, onClick = onJoinActivity)
        }
    }
}

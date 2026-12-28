package com.watch.app.feature.catalog

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Row
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.rememberTextMeasurer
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
        val activityLabel = currentActivity?.let { "Join ${it.replace('-', ' ')}" } ?: "Join current activity"
        val labels = if (owner) listOf("Video link", "Local file", "My library", activityLabel) else listOf(activityLabel)
        val measurer = rememberTextMeasurer()
        val density = LocalDensity.current
        val style = MaterialTheme.typography.labelLarge
        val labelWidth = labels.fold(0.dp) { total, label ->
            val width = measurer.measure(AnnotatedString(label), style = style, maxLines = 1).size.width
            total + with(density) { width.toDp() }
        }
        // Button padding, leading icons and spacing are included before showing labels.
        val showLabels = labelWidth + (58.dp * labels.size) + (6.dp * (labels.size - 1)) <= maxWidth
        Row(
            horizontalArrangement = Arrangement.spacedBy(6.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            if (owner) {
                WatchAdaptiveAction("Video link", WatchIcons.Link01, showLabels) { onSource(CatalogSource.LINK) }
                WatchAdaptiveAction("Local file", WatchIcons.ComputerVideo, showLabels) { onSource(CatalogSource.FILE) }
                WatchAdaptiveAction("My library", WatchIcons.FolderVideo, showLabels) { onSource(CatalogSource.LIBRARY) }
            }
            WatchAdaptiveAction(activityLabel, WatchIcons.PlayCircle, showLabels, onClick = onJoinActivity)
        }
    }
}

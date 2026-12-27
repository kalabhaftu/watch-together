package com.watch.app.feature.rooms

import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.rememberScrollState
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.watch.app.core.design.WatchAdaptiveAction
import com.watch.app.core.design.WatchIcons

@Composable
internal fun QueueSourceActions(
    canSubmitUrl: Boolean,
    showImport: Boolean,
    onPlay: () -> Unit,
    onQueue: () -> Unit,
    onMatchFile: () -> Unit,
    onImport: () -> Unit,
    onChooseFile: () -> Unit,
) {
    BoxWithConstraints(Modifier) {
        val showLabels = maxWidth >= 760.dp
        val scrolling = if (maxWidth < 260.dp) Modifier.horizontalScroll(rememberScrollState()) else Modifier
        Row(scrolling, horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
            WatchAdaptiveAction("Play now", WatchIcons.Play, showLabels, enabled = canSubmitUrl, primary = true, onClick = onPlay)
            WatchAdaptiveAction("Add to queue", WatchIcons.PlayList, showLabels, enabled = canSubmitUrl, onClick = onQueue)
            WatchAdaptiveAction("Match local file", WatchIcons.Video01, showLabels, onClick = onMatchFile)
            WatchAdaptiveAction(if (showImport) "Hide import" else "Bulk import", WatchIcons.Copy01, showLabels, onClick = onImport)
            WatchAdaptiveAction("Choose a local video", WatchIcons.ComputerVideo, showLabels, onClick = onChooseFile)
        }
    }
}

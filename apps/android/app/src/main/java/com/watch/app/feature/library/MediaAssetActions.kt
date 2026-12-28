package com.watch.app.feature.library

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.IconButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.unit.dp
import com.watch.app.core.design.WatchIcon
import com.watch.app.core.design.WatchIcons
import com.watch.app.core.design.WatchPrimaryButton

@Composable
internal fun MediaAssetActions(
    fileName: String,
    webPlayable: Boolean,
    downloading: Boolean,
    onPlay: () -> Unit,
    onShare: () -> Unit,
    onProcessing: () -> Unit,
    onSubtitles: () -> Unit,
    onDownload: () -> Unit,
    onSchedule: () -> Unit,
    onDelete: () -> Unit,
) {
    var expanded by remember { mutableStateOf(false) }
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        WatchPrimaryButton(
            text = if (webPlayable) "Play" else "Open player",
            leadingIcon = WatchIcons.Play,
            onClick = onPlay,
            modifier = Modifier.weight(1f),
        )
        Box {
            IconButton(onClick = { expanded = true }) {
                WatchIcon(WatchIcons.MoreHorizontal, "More actions for $fileName")
            }
            DropdownMenu(expanded = expanded, onDismissRequest = { expanded = false }) {
                val closeAndRun: (() -> Unit) -> Unit = { action ->
                    expanded = false
                    action()
                }
                MediaAssetMenuItem("Share to room queue", WatchIcons.PlayList) { closeAndRun(onShare) }
                MediaAssetMenuItem("Processing", WatchIcons.Settings01) { closeAndRun(onProcessing) }
                MediaAssetMenuItem("Subtitles", WatchIcons.Message01, enabled = webPlayable) { closeAndRun(onSubtitles) }
                MediaAssetMenuItem(
                    if (downloading) "Downloading…" else "Download",
                    WatchIcons.ArrowDown01,
                    enabled = !downloading,
                ) { closeAndRun(onDownload) }
                MediaAssetMenuItem("Schedule deletion", WatchIcons.TimeQuarter) { closeAndRun(onSchedule) }
                MediaAssetMenuItem("Delete video", WatchIcons.Delete02) { closeAndRun(onDelete) }
            }
        }
    }
}

@Composable
private fun MediaAssetMenuItem(label: String, icon: ImageVector, enabled: Boolean = true, onClick: () -> Unit) {
    DropdownMenuItem(
        text = { Text(label) },
        leadingIcon = { WatchIcon(icon, null, size = 18.dp) },
        enabled = enabled,
        onClick = onClick,
    )
}

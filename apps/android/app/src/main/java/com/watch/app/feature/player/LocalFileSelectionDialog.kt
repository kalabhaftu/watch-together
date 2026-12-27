package com.watch.app.feature.player

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.unit.dp
import com.watch.app.core.design.WatchBanner
import com.watch.app.core.design.WatchPrimaryButton
import com.watch.app.core.design.WatchSecondaryButton
import com.watch.app.core.design.WatchTextField
import com.watch.app.core.contracts.readLocalFileName

@Composable
internal fun LocalFileSelectionDialog(
    file: LocalFileFingerprinter.FingerprintedFile,
    busy: Boolean,
    error: String?,
    onDismiss: () -> Unit,
    onPlay: (String) -> Unit,
    onQueue: (String) -> Unit,
) {
    var title by remember(file) { mutableStateOf(file.displayName.take(120)) }
    val chosenTitle = title.trim().ifBlank { file.displayName.take(120).ifBlank { "Local video" } }
    AlertDialog(
        onDismissRequest = { if (!busy) onDismiss() },
        title = { Text("Share local video") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("Selected on this device: ${file.displayName}")
                WatchTextField(title, { title = it.take(120) }, "Room title shown to members", enabled = !busy)
                Text(
                    if (readLocalFileName(file.displayName) != null)
                        "The title, file name and a sampled fingerprint are shared. The file stays on this device."
                    else "The title and a sampled fingerprint are shared. The file stays on this device."
                )
                error?.let { WatchBanner(it, isError = true) }
                WatchPrimaryButton("Play in room", { onPlay(chosenTitle) }, enabled = !busy, busy = busy)
                WatchSecondaryButton("Add to queue", { onQueue(chosenTitle) }, enabled = !busy)
            }
        },
        confirmButton = { WatchSecondaryButton("Cancel", onDismiss, enabled = !busy) },
    )
}

internal fun localFileQueueReference(digest: String): String {
    require(digest.matches(Regex("[0-9a-f]{64}"))) { "Invalid local video fingerprint." }
    return "watch-local-file://sha-256-sampled-v1/$digest"
}

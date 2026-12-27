package com.watch.app.feature.player

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.unit.dp
import com.watch.app.core.design.WatchBanner
import com.watch.app.core.design.WatchSecondaryButton
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch

/** Saving is separate from local playback and never overwrites an existing language. */
@Composable
internal fun DownloadedSubtitleSave(
    subtitle: DownloadedSubtitle,
    destination: String,
    onSave: suspend (DownloadedSubtitle) -> Unit,
) {
    val scope = rememberCoroutineScope()
    var confirming by remember(subtitle, destination) { mutableStateOf(false) }
    var busy by remember(subtitle, destination) { mutableStateOf(false) }
    var saved by remember(subtitle, destination) { mutableStateOf(false) }
    var error by remember(subtitle, destination) { mutableStateOf<String?>(null) }
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        WatchSecondaryButton(
            text = if (saved) "Subtitle saved" else "Save to " + destination,
            enabled = !busy && !saved,
            onClick = { confirming = true },
        )
        error?.let { WatchBanner(message = it, isError = true) }
    }
    if (confirming) {
        AlertDialog(
            onDismissRequest = { if (!busy) confirming = false },
            title = { Text("Save subtitle?") },
            text = { Text("Save this " + subtitle.language + " track to " + destination + "?") },
            confirmButton = {
                TextButton(enabled = !busy, onClick = {
                    busy = true
                    error = null
                    scope.launch {
                        try {
                            onSave(subtitle)
                            saved = true
                            confirming = false
                        } catch (cancelled: CancellationException) {
                            throw cancelled
                        } catch (e: Exception) {
                            confirming = false
                            error = e.message ?: "Could not save the subtitle. Refresh before retrying."
                        } finally {
                            busy = false
                        }
                    }
                }) { Text("Save") }
            },
            dismissButton = { TextButton(onClick = { confirming = false }, enabled = !busy) { Text("Cancel") } },
        )
    }
}

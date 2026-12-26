package com.watch.app.feature.rooms

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import com.watch.app.core.design.WatchBanner
import com.watch.app.core.design.WatchPrimaryButton
import com.watch.app.core.design.WatchSecondaryButton
import com.watch.app.core.design.WatchTextField
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch

/** Owner controls for the private member link. The API checks ownership on every request. */
@Composable
fun RoomSlugPanel(roomId: String, repository: RoomSlugRepository) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var slug by remember(roomId) { mutableStateOf<String?>(null) }
    var draft by remember(roomId) { mutableStateOf("") }
    var ready by remember(roomId) { mutableStateOf(false) }
    var busy by remember(roomId) { mutableStateOf(false) }
    var feedback by remember(roomId) { mutableStateOf<String?>(null) }
    var failed by remember(roomId) { mutableStateOf(false) }
    var confirmClear by remember(roomId) { mutableStateOf(false) }
    var reload by remember(roomId) { mutableStateOf(0) }

    LaunchedEffect(roomId, repository, reload) {
        busy = true
        try {
            slug = repository.get(roomId)
            draft = slug.orEmpty()
            ready = true
            feedback = null
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            ready = false
            failed = true
            feedback = e.message ?: "Could not load the room link."
        } finally {
            busy = false
        }
    }

    fun save(value: String?) {
        if (busy) return
        scope.launch {
            busy = true
            try {
                slug = repository.update(roomId, value)
                draft = slug.orEmpty()
                failed = false
                feedback = if (slug == null) "Room link cleared." else "Room link saved."
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                failed = true
                feedback = e.message ?: "Could not save the room link."
            } finally {
                busy = false
            }
        }
    }

    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text("Private room link", style = MaterialTheme.typography.titleMedium)
        Text("This link works for existing members and does not grant access.", style = MaterialTheme.typography.bodySmall)
        feedback?.let { WatchBanner(message = it, isError = failed) }
        if (ready) {
            slug?.let { current ->
                val link = try { repository.memberLink(current) } catch (_: IllegalStateException) { null }
                if (link != null) {
                    Text(link, style = MaterialTheme.typography.bodySmall)
                    WatchSecondaryButton(text = "Copy link", enabled = !busy, onClick = {
                        val clipboard = context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                        clipboard.setPrimaryClip(ClipData.newPlainText("Watch room link", link))
                        failed = false
                        feedback = "Room link copied."
                    })
                } else {
                    Text("Configure the public Web origin to copy this link.", style = MaterialTheme.typography.bodySmall)
                }
            }
            val normalized = normalizeRoomSlug(draft)
            WatchTextField(
                value = draft,
                onValueChange = { draft = it.take(48) },
                label = "Custom link name",
                enabled = !busy,
                supportingText = "Use 3–48 letters, digits, and single hyphens.",
                isError = draft.isNotBlank() && normalized == null,
                modifier = Modifier.fillMaxWidth(),
            )
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                WatchPrimaryButton(text = "Save link", enabled = !busy && normalized != null && normalized != slug, onClick = {
                    if (normalized != null) save(normalized)
                })
                if (slug != null) {
                    WatchSecondaryButton(text = "Clear link", enabled = !busy, onClick = { confirmClear = true })
                }
            }
        } else if (!busy) {
            WatchSecondaryButton(text = "Reload room link", onClick = { reload++ })
        }
    }
    if (confirmClear) {
        AlertDialog(
            onDismissRequest = { confirmClear = false },
            title = { Text("Clear room link?") },
            text = { Text("Existing links will stop working.") },
            confirmButton = { TextButton(onClick = { confirmClear = false; save(null) }) { Text("Clear link") } },
            dismissButton = { TextButton(onClick = { confirmClear = false }) { Text("Cancel") } },
        )
    }
}

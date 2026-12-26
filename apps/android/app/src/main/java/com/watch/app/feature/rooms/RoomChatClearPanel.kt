package com.watch.app.feature.rooms

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.unit.dp
import com.watch.app.core.design.WatchBanner
import com.watch.app.core.design.WatchDangerButton
import com.watch.app.core.design.WatchSecondaryButton
import com.watch.app.core.design.WatchTextField
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch

private val chatAuthorPattern = Regex("^[a-z0-9_]{3,24}$")

/** Each request deletes at most one batch and requires its own confirmation. */
@Composable
fun RoomChatClearPanel(
    roomId: String,
    repository: RoomsRepository,
    onFeedback: (String, Boolean) -> Unit,
) {
    val scope = rememberCoroutineScope()
    var entireRoom by rememberSaveable(roomId) { mutableStateOf(false) }
    var username by rememberSaveable(roomId) { mutableStateOf("") }
    var confirmation by remember(roomId) { mutableStateOf<String?>(null) }
    var confirming by remember(roomId) { mutableStateOf(false) }
    var busy by remember(roomId) { mutableStateOf(false) }
    var message by remember(roomId) { mutableStateOf<String?>(null) }
    var failed by remember(roomId) { mutableStateOf(false) }

    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text("Clear chat history", style = MaterialTheme.typography.titleMedium)
        Text("Delete up to 500 messages per batch. Deleted messages cannot be restored.",
            style = MaterialTheme.typography.bodySmall)
        FilterChip(selected = !entireRoom, onClick = { if (!busy) entireRoom = false }, label = { Text("One author") }, enabled = !busy)
        FilterChip(selected = entireRoom, onClick = { if (!busy) entireRoom = true }, label = { Text("Entire room") }, enabled = !busy)
        if (!entireRoom) {
            WatchTextField(value = username, onValueChange = { username = it.take(24) }, label = "Username", enabled = !busy)
        }
        WatchDangerButton(text = if (busy) "Clearing…" else "Clear messages", enabled = !busy, onClick = {
            val author = username.trim().lowercase()
            if (!entireRoom && !chatAuthorPattern.matches(author)) {
                failed = true
                message = "Enter a valid username."
            } else {
                confirmation = author.takeUnless { entireRoom }
                confirming = true
            }
        })
        message?.let { WatchBanner(message = it, isError = failed) }
    }
    if (confirming) {
        val target = confirmation
        AlertDialog(
            onDismissRequest = { confirming = false },
            title = { Text("Confirm deletion") },
            text = { Text("Delete up to 500 messages ${target?.let { "from @$it" } ?: "from the entire room"}? This cannot be undone.") },
            confirmButton = {
                WatchDangerButton(text = "Delete batch", onClick = {
                    if (!busy) {
                        confirming = false
                        busy = true
                        message = null
                        scope.launch {
                            try {
                                val result = repository.clearChat(roomId, target)
                                failed = false
                                message = "Deleted ${result.deletedCount} messages." +
                                    if (result.hasMore) " More remain. Confirm again to clear the next batch." else ""
                                onFeedback("Chat history updated.", false)
                            } catch (e: CancellationException) {
                                throw e
                            } catch (e: Exception) {
                                failed = true
                                message = "${e.message ?: "The outcome is uncertain."} Review chat before retrying."
                            } finally {
                                busy = false
                            }
                        }
                    }
                })
            },
            dismissButton = { WatchSecondaryButton(text = "Cancel", onClick = { confirming = false }) },
        )
    }
}

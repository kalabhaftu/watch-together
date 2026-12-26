package com.watch.app.feature.rooms

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import com.watch.app.core.design.WatchBanner
import com.watch.app.core.design.WatchDangerButton
import com.watch.app.core.design.WatchSecondaryButton
import com.watch.app.core.design.WatchTextField
import com.watch.app.core.network.WatchHttpClient
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.launch

/** Owner-only entry point. An unconfirmed request requires checking the room list. */
@Composable
fun RoomDeletionPanel(
    roomId: String,
    httpClient: WatchHttpClient,
    onDeleted: () -> Unit,
    onCheckRooms: () -> Unit,
) {
    val repository = remember(httpClient) { RoomDeletionRepository(httpClient) }
    val scope = rememberCoroutineScope()
    var editing by rememberSaveable(roomId) { mutableStateOf(false) }
    var confirmation by rememberSaveable(roomId) { mutableStateOf("") }
    var outcome by rememberSaveable(roomId) { mutableStateOf<String?>(null) }
    var busy by remember(roomId) { mutableStateOf(false) }
    val needsReview = outcome == RoomDeletionResult.UNCERTAIN.name || outcome == RoomDeletionResult.UNAVAILABLE.name

    fun submit() {
        if (busy || needsReview || confirmation != "DELETE") return
        busy = true
        // Persist uncertainty before sending, including across activity recreation.
        outcome = RoomDeletionResult.UNCERTAIN.name
        confirmation = ""
        scope.launch {
            try {
                when (val result = repository.delete(roomId, "DELETE")) {
                    RoomDeletionResult.DELETED -> onDeleted()
                    else -> outcome = result.name
                }
            } finally {
                busy = false
            }
        }
    }

    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text("Delete room", style = MaterialTheme.typography.titleMedium)
        Text("Permanently removes the room, membership, chat, queue and invitations. This cannot be undone.",
            style = MaterialTheme.typography.bodySmall)
        if (busy) {
            Text("Deleting room…", style = MaterialTheme.typography.bodyMedium)
        } else if (needsReview) {
            val message = if (outcome == RoomDeletionResult.UNAVAILABLE.name) "The room is unavailable."
                else "The deletion could not be confirmed."
            WatchBanner(message = "$message Check your rooms before taking further action.", isError = true)
            WatchSecondaryButton(text = "Check rooms", enabled = !busy, onClick = onCheckRooms)
        } else if (editing) {
            if (outcome == RoomDeletionResult.DENIED.name) {
                WatchBanner(message = "Deletion was rejected. Check your sign-in and room ownership before trying again.", isError = true)
            }
            WatchTextField(value = confirmation, onValueChange = { confirmation = it },
                label = "Type DELETE to confirm", enabled = !busy)
            WatchDangerButton(text = if (busy) "Deleting…" else "Permanently delete room",
                enabled = !busy && confirmation == "DELETE", onClick = ::submit)
            WatchSecondaryButton(text = "Cancel", enabled = !busy, onClick = {
                editing = false
                confirmation = ""
                outcome = null
            })
        } else {
            WatchDangerButton(text = "Delete room", onClick = { editing = true })
        }
    }
}

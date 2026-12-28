package com.watch.app.feature.library

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.CircularProgressIndicator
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
import androidx.compose.ui.unit.dp
import com.watch.app.core.contracts.PersonalWatchlistItem
import com.watch.app.core.contracts.RoomSummary
import com.watch.app.core.design.WatchBanner
import com.watch.app.core.design.WatchColors
import com.watch.app.core.design.WatchPrimaryButton
import com.watch.app.core.design.WatchSurfaceCard
import com.watch.app.core.design.WatchTokens
import com.watch.app.core.network.ApiException
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch

@Composable
internal fun WatchlistRoomQueueDialog(
    item: PersonalWatchlistItem,
    repository: MediaLibraryRepository,
    onAdded: (RoomSummary) -> Unit,
    onDismiss: () -> Unit,
) {
    val scope = rememberCoroutineScope()
    var attempt by remember { mutableStateOf(0) }
    var rooms by remember { mutableStateOf<List<RoomSummary>?>(null) }
    var selectedId by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }

    LaunchedEffect(attempt) {
        rooms = null
        error = null
        try {
            val owned = repository.listRooms().filter { it.role.equals("owner", ignoreCase = true) }
            rooms = owned
            selectedId = owned.singleOrNull()?.id
        } catch (e: CancellationException) {
            throw e
        } catch (e: ApiException) {
            error = e.message
        }
    }

    AlertDialog(
        onDismissRequest = { if (!busy) onDismiss() },
        containerColor = WatchTokens.colorSurface,
        title = { Text("Add to room queue") },
        text = {
            Column(
                modifier = Modifier.fillMaxWidth().heightIn(max = 360.dp).verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Text(item.title)
                if (error != null) {
                    WatchBanner(message = error!!, isError = true)
                    if (rooms == null) {
                        TextButton(onClick = { attempt++ }) { Text("Try again") }
                    }
                }
                val available = rooms
                if (available == null && error == null) {
                    CircularProgressIndicator(color = WatchTokens.colorTextPrimary)
                } else if (available != null && available.isEmpty()) {
                    Text("You don’t own a room yet. Create one to add this link to its queue.", color = WatchColors.textSecondary)
                } else if (available != null) {
                    available.forEach { room ->
                        WatchSurfaceCard(
                            modifier = Modifier.fillMaxWidth().clickable(enabled = !busy) { selectedId = room.id },
                        ) {
                            Text(if (selectedId == room.id) "✓ ${room.name}" else room.name)
                        }
                    }
                    Text("Room members can see and open this link.", color = WatchColors.textSecondary)
                }
            }
        },
        confirmButton = {
            if (!rooms.isNullOrEmpty()) {
                WatchPrimaryButton(
                    text = if (busy) "Adding…" else "Add to queue",
                    enabled = selectedId != null && !busy,
                    onClick = {
                        val room = rooms?.find { it.id == selectedId } ?: return@WatchPrimaryButton
                        if (!busy) {
                            busy = true
                            error = null
                            scope.launch {
                                try {
                                    repository.addLinkToRoomQueue(room.id, item)
                                    onAdded(room)
                                } catch (e: CancellationException) {
                                    throw e
                                } catch (e: ApiException) {
                                    error = e.message
                                } catch (e: IllegalArgumentException) {
                                    error = e.message ?: "Could not add this link."
                                } finally {
                                    busy = false
                                }
                            }
                        }
                    },
                )
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss, enabled = !busy) { Text("Cancel", color = WatchColors.textSecondary) }
        },
    )
}

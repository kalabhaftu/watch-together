package com.watch.app.feature.rooms

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.itemsIndexed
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
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.watch.app.core.design.WatchBanner
import com.watch.app.core.design.WatchPrimaryButton
import com.watch.app.core.design.WatchSecondaryButton
import com.watch.app.core.design.WatchTextField
import com.watch.app.core.design.WatchSurfaceCard
import com.watch.app.core.network.WatchHttpClient
import kotlinx.coroutines.launch
import java.net.URI

@Composable
fun RoomMediaPicksPanel(
    roomId: String,
    httpClient: WatchHttpClient,
    roomsRepository: RoomsRepository,
    queueRepository: RoomQueueRepository,
    suggestionsRepository: QueueSuggestionsRepository,
) {
    val state = rememberRoomMediaPicksState(roomId, httpClient, roomsRepository, queueRepository, suggestionsRepository)
    val scope = rememberCoroutineScope()
    var confirmReload by remember(roomId) { mutableStateOf(false) }
    var search by remember(roomId) { mutableStateOf("") }
    LaunchedEffect(state) { state.reload() }

    LazyColumn(
        modifier = Modifier.fillMaxWidth().heightIn(max = 520.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        item {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("Room media picks", style = MaterialTheme.typography.titleMedium)
                Text("Selected items from the room watchlist.", style = MaterialTheme.typography.bodySmall)
                state.feedback?.let { WatchBanner(message = it, isError = state.failed) }
                WatchSecondaryButton(text = "Reload picks", enabled = !state.busy, onClick = {
                    if (state.dirty) confirmReload = true else scope.launch { state.reload() }
                })
                if (state.busy) Text("Loading or updating picks…", style = MaterialTheme.typography.bodySmall)
            }
        }
        val picks = state.picks
        if (picks != null) {
            item { Text("Selected picks", style = MaterialTheme.typography.titleSmall) }
            if (picks.items.isEmpty()) item { Text("No picks have been selected yet.") }
            items(picks.items, key = { it.id }) { item ->
                val actionable = suggestionValidationError(item.sourceUrl, item.title) == null
                WatchSurfaceCard {
                    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text(item.title, style = MaterialTheme.typography.titleSmall)
                        val host = runCatching { URI(item.sourceUrl).host }.getOrNull()
                        if (host != null) Text(host, style = MaterialTheme.typography.bodySmall)
                        if (actionable) {
                            TextButton(onClick = { state.use(item) }, enabled = !state.busy) {
                                Text(if (picks.canManage) "Add to queue" else "Suggest to queue")
                            }
                        } else Text("This item cannot be added to the playback queue.", style = MaterialTheme.typography.bodySmall)
                    }
                }
            }
            if (picks.canManage && state.optionsLoaded) {
                item {
                    Column {
                        Text("Edit picks", style = MaterialTheme.typography.titleSmall)
                        Text("Select up to $MAX_ROOM_MEDIA_PICKS watchlist items.", style = MaterialTheme.typography.bodySmall)
                    }
                }
                val byId = (state.options + picks.items).associateBy { it.id }
                itemsIndexed(state.selection, key = { _, id -> "edit:$id" }) { index, id ->
                    Column {
                        Text(byId[id]?.title ?: "Unavailable watchlist item")
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            TextButton(onClick = { state.move(id, -1) }, enabled = state.canEdit && index > 0) { Text("Up") }
                            TextButton(onClick = { state.move(id, 1) }, enabled = state.canEdit && index < state.selection.lastIndex) { Text("Down") }
                            TextButton(onClick = { state.remove(id) }, enabled = state.canEdit) { Text("Remove") }
                        }
                    }
                }
                item {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text("Room watchlist", style = MaterialTheme.typography.titleSmall)
                        WatchTextField(search, { search = it }, "Search watchlist", modifier = Modifier.fillMaxWidth())
                    }
                }
                val available = state.options.filter {
                    it.id !in state.selection && it.title.contains(search.trim(), ignoreCase = true)
                }
                if (available.isEmpty()) item { Text(if (search.isBlank()) "No remaining watchlist items." else "No matching items.") }
                items(available, key = { "available:${it.id}" }) { item ->
                    Row(modifier = Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(item.title, style = MaterialTheme.typography.bodyMedium)
                            runCatching { URI(item.sourceUrl).host }.getOrNull()?.let {
                                Text(it, style = MaterialTheme.typography.bodySmall)
                            }
                        }
                        TextButton(onClick = { state.add(item.id) },
                            enabled = state.canEdit && state.selection.size < MAX_ROOM_MEDIA_PICKS) { Text("Add") }
                    }
                }
                item {
                    WatchPrimaryButton(text = "Save picks", enabled = state.canEdit && state.dirty, onClick = state::save)
                }
            }
        }
    }
    if (confirmReload) {
        AlertDialog(
            onDismissRequest = { confirmReload = false },
            title = { Text("Discard edits?") },
            text = { Text("Reloading will discard your unsaved changes.") },
            confirmButton = { TextButton(onClick = { confirmReload = false; scope.launch { state.reload() } }) { Text("Reload") } },
            dismissButton = { TextButton(onClick = { confirmReload = false }) { Text("Cancel") } },
        )
    }
}

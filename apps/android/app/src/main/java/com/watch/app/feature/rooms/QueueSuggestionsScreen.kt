package com.watch.app.feature.rooms

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.watch.app.core.contracts.RoomDetailModel
import com.watch.app.core.contracts.RoomSummary
import com.watch.app.core.design.WatchBanner
import com.watch.app.core.design.WatchPrimaryButton
import com.watch.app.core.design.WatchSecondaryButton
import com.watch.app.core.design.WatchSurfaceCard
import com.watch.app.core.design.WatchTextField
import com.watch.app.core.network.ApiException
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch

@Composable
fun QueueSuggestionsScreen(
    roomId: String?,
    roomsRepository: RoomsRepository,
    repository: QueueSuggestionsRepository,
    currentUserId: String,
    onSelectRoom: (String) -> Unit,
    onOpenRoom: (String) -> Unit,
    onBrowseRooms: () -> Unit,
    onBack: () -> Unit,
) {
    val scope = rememberCoroutineScope()
    var rooms by remember(roomId) { mutableStateOf<List<RoomSummary>>(emptyList()) }
    var room by remember(roomId) { mutableStateOf<RoomDetailModel?>(null) }
    var authors by remember(roomId) { mutableStateOf<Map<String, String>>(emptyMap()) }
    var suggestions by remember(roomId) { mutableStateOf<List<RoomQueueSuggestion>>(emptyList()) }
    var loading by remember(roomId) { mutableStateOf(true) }
    var busy by remember(roomId) { mutableStateOf(false) }
    var error by remember(roomId) { mutableStateOf<String?>(null) }
    var notice by remember(roomId) { mutableStateOf<String?>(null) }
    var url by remember(roomId) { mutableStateOf("") }
    var title by remember(roomId) { mutableStateOf("") }

    suspend fun load() {
        loading = true
        error = null
        notice = null
        try {
            if (roomId == null) rooms = roomsRepository.listRooms()
            else {
                val details = roomsRepository.getRoomDetails(roomId)
                val loaded = repository.list(roomId)
                room = details.room
                authors = details.members.associate { it.userId to it.displayName }
                suggestions = loaded
            }
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            room = null
            suggestions = emptyList()
            rooms = emptyList()
            error = e.message ?: "Could not load queue suggestions."
        } finally {
            loading = false
        }
    }

    fun mutate(success: String, operation: suspend (String) -> Unit) {
        val id = roomId ?: return
        if (busy || loading) return
        busy = true
        error = null
        notice = null
        scope.launch {
            try {
                operation(id)
                notice = success
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                if (e is ApiException && e.status in setOf(401, 403, 404)) {
                    room = null
                    suggestions = emptyList()
                    authors = emptyMap()
                }
                error = e.message ?: "Could not update queue suggestions."
            } finally {
                busy = false
            }
        }
    }

    LaunchedEffect(roomId, repository, roomsRepository) { load() }

    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            WatchSecondaryButton("Back", onBack)
            WatchSecondaryButton("Refresh", { scope.launch { load() } }, enabled = !loading && !busy)
        }
        Text("Queue suggestions", style = MaterialTheme.typography.headlineSmall)
        error?.let { WatchBanner(message = it, isError = true) }
        notice?.let { WatchBanner(message = it) }
        if (loading) Text("Loading…")
        else if (roomId == null) {
            Text("Choose a room", style = MaterialTheme.typography.titleLarge)
            if (rooms.isEmpty() && error == null) {
                Text("No rooms yet.")
                WatchSecondaryButton("Browse rooms", onBrowseRooms)
            }
            rooms.forEach { item ->
                WatchSurfaceCard(Modifier.fillMaxWidth().clickable { onSelectRoom(item.id) }) {
                    Text(item.name, style = MaterialTheme.typography.titleMedium)
                    Text(item.role)
                }
            }
        } else {
            val current = room
            if (current != null) {
                Text(current.name, style = MaterialTheme.typography.titleLarge)
                WatchSecondaryButton("Back to room", { onOpenRoom(roomId) })
                WatchSurfaceCard(Modifier.fillMaxWidth()) {
                    Text("Suggest a video", style = MaterialTheme.typography.titleMedium)
                    WatchTextField(url, { url = it.take(2048) }, "Video link")
                    WatchTextField(title, { title = it.take(240) }, "Title (optional)")
                    WatchPrimaryButton("Add suggestion", {
                        val validation = suggestionValidationError(url, title)
                        if (validation != null) error = validation
                        else mutate("Suggestion added.") { id ->
                            val created = repository.create(id, url, title)
                            suggestions = listOf(created) + suggestions.filterNot { it.id == created.id }
                            url = ""
                            title = ""
                        }
                    }, enabled = !busy)
                }
                current.role.takeUnless { it == "owner" }?.let {
                    Text("Only you and the room owner can see your suggestions.")
                }
                suggestions.takeIf { it.isEmpty() }?.let { Text("No suggestions yet.") }
                suggestions.forEach { suggestion ->
                    QueueSuggestionCard(
                        suggestion = suggestion,
                        author = authors[suggestion.addedByUserId],
                        busy = busy,
                        onApprove = if (current.role == "owner") {
                            {
                                mutate("Added to the room queue.") { id ->
                                    repository.approve(id, suggestion.id)
                                    suggestions = suggestions.filterNot { it.id == suggestion.id }
                                }
                            }
                        } else null,
                        onRemove = if (current.role == "owner" || suggestion.addedByUserId.equals(currentUserId, true)) {
                            {
                                    mutate("Suggestion removed.") { id ->
                                        repository.remove(id, suggestion.id)
                                        suggestions = suggestions.filterNot { it.id == suggestion.id }
                                    }
                            }
                        } else null,
                    )
                }
            }
        }
    }
}

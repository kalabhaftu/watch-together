package com.watch.app.feature.rooms

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.watch.app.core.contracts.RoomSummary
import com.watch.app.core.design.WatchBanner
import com.watch.app.core.design.WatchPrimaryButton
import com.watch.app.core.design.WatchSecondaryButton
import com.watch.app.core.design.WatchSurfaceCard

@Composable
fun RoomScreeningsScreen(
    roomId: String?,
    repository: RoomsRepository,
    onSelectRoom: (String) -> Unit,
    onOpenRoom: (String) -> Unit,
    onCreateRoom: () -> Unit,
    onBack: () -> Unit,
) {
    var revision by remember(roomId) { mutableIntStateOf(0) }
    var rooms by remember(roomId) { mutableStateOf<List<RoomSummary>?>(null) }
    var room by remember(roomId) { mutableStateOf<RoomSummary?>(null) }
    var error by remember(roomId) { mutableStateOf<String?>(null) }
    var feedback by remember(roomId) { mutableStateOf<Pair<String, Boolean>?>(null) }
    LaunchedEffect(roomId, revision) {
        error = null
        try {
            if (roomId == null) rooms = repository.listRooms()
            else {
                val details = repository.getRoomDetails(roomId).room
                room = RoomSummary(details.id, details.name, details.ownerId, details.createdAt,
                    details.memberCount, details.maxMembers, details.passwordProtected, details.isFavorite, details.role)
            }
        } catch (e: kotlinx.coroutines.CancellationException) {
            throw e
        } catch (e: Exception) {
            error = e.message ?: "Could not load rooms."
        }
    }
    Column(Modifier.fillMaxSize().padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        WatchSecondaryButton(if (roomId == null) "Back" else "Choose another room", onBack)
        Text("Screenings", style = MaterialTheme.typography.headlineSmall)
        error?.let {
            WatchBanner(it, isError = true)
            WatchSecondaryButton("Try again", { revision++ })
        }
        feedback?.let { (message, isError) -> WatchBanner(message, isError = isError) }
        if (roomId == null) {
            val list = rooms
            when {
                list == null && error == null -> Text("Loading rooms…")
                list != null -> {
                    Text("Choose a room", style = MaterialTheme.typography.titleMedium)
                    WatchPrimaryButton("Create room and schedule", onCreateRoom)
                    if (list.isEmpty()) Text("No rooms yet.")
                    LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        items(list, key = { it.id }) { item ->
                            WatchSurfaceCard {
                                Text(item.name, style = MaterialTheme.typography.titleMedium)
                                Text(item.role)
                                WatchSecondaryButton("View screenings", { onSelectRoom(item.id) })
                            }
                        }
                    }
                }
            }
        } else {
            val selected = room
            if (selected != null) {
                Text(selected.name, style = MaterialTheme.typography.titleLarge)
                WatchSecondaryButton("Open room", { onOpenRoom(roomId) })
                Box(Modifier.fillMaxWidth().weight(1f)) {
                    RoomScreeningsToolPanel(roomId, selected.name, selected.role.equals("owner", true), repository) { message, isError ->
                        feedback = message to isError
                    }
                }
            } else if (error == null) Text("Loading screenings…")
        }
    }
}

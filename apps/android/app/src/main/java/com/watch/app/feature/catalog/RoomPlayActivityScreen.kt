package com.watch.app.feature.catalog

import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.FilterChip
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
import com.watch.app.core.design.WatchBanner
import com.watch.app.core.design.WatchPrimaryButton
import com.watch.app.core.design.WatchSecondaryButton
import com.watch.app.core.network.WatchHttpClient
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonObject

@Composable
internal fun RoomPlayActivityScreen(roomId: String, http: WatchHttpClient, initialKind: String, roomOwner: Boolean, onClose: () -> Unit) {
    val repository = remember(roomId, http) { RoomPlayActivityRepository(http, roomId) }
    val scope = rememberCoroutineScope()
    var session by remember(roomId) { mutableStateOf<PlayActivitySession?>(null) }
    var kind by remember(roomId, initialKind) { mutableStateOf(if (initialKind == "current") "chess" else initialKind) }
    var loading by remember(roomId) { mutableStateOf(true) }
    var busy by remember(roomId) { mutableStateOf(false) }
    var error by remember(roomId) { mutableStateOf<String?>(null) }
    var generation by remember(roomId) { mutableStateOf(0) }
    fun accept(next: PlayActivitySession?) {
        val old = session
        if (next == null || old == null || next.id != old.id || next.revision >= old.revision) session = next
    }
    LaunchedEffect(repository) {
        while (isActive) {
            val requestGeneration = generation
            try {
                val next = repository.current()
                if (!busy && generation == requestGeneration) accept(next)
                if (loading) loading = false
            } catch (e: Exception) {
                if (loading) { loading = false; error = e.message ?: "Could not load the activity." }
            }
            delay(1500)
        }
    }
    fun create() {
        if (busy) return
        busy = true; generation++; error = null
        scope.launch {
            try { accept(repository.create(kind)) }
            catch (e: Exception) { error = e.message ?: "Could not create the activity." }
            finally { busy = false }
        }
    }
    fun command(value: JsonObject) {
        val active = session ?: return
        if (busy) return
        busy = true; generation++; error = null
        scope.launch {
            try { accept(repository.command(active, value)) }
            catch (e: Exception) { error = e.message ?: "Activity action was not accepted." }
            finally { busy = false }
        }
    }
    Column(
        Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        WatchSecondaryButton("Back to catalog", onClose)
        Text("Room activity", style = MaterialTheme.typography.titleLarge)
        error?.let { WatchBanner(it, isError = true) }
        val active = session
        if (loading) Text("Loading activity…")
        else if (active == null) {
            Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                catalogActivities.forEach { item ->
                    FilterChip(selected = kind == item.kind, onClick = { kind = item.kind }, label = { Text(item.name) })
                }
            }
            WatchPrimaryButton("Create activity", ::create, busy = busy)
        } else {
            Text(catalogActivities.find { it.kind == active.kind }?.name ?: active.kind, style = MaterialTheme.typography.titleMedium)
            Text("${active.status} · ${active.players.joinToString { it.name }}")
            if (initialKind != "current" && initialKind != active.kind) Text("Another activity is already open. Join it or ask its host to end it.")
            val isHost = active.hostId == active.viewerId
            val joined = active.players.any { it.id == active.viewerId }
            Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                fun action(type: String) = command(activityCommand(type))
                if (!joined && (active.status == "lobby" || active.kind in setOf("whiteboard", "piano", "web-view")))
                    WatchSecondaryButton("Join", { action("join") }, enabled = !busy)
                if (joined && !isHost) WatchSecondaryButton("Leave", { action("leave") }, enabled = !busy)
                if (isHost && active.status == "lobby" && active.players.size >= 2)
                    WatchPrimaryButton("Start", { action("start") }, enabled = !busy)
                if (isHost && active.status == "finished") WatchSecondaryButton("Reset", { action("reset") }, enabled = !busy)
                if (isHost || roomOwner) WatchSecondaryButton("End", { action("end") }, enabled = !busy)
            }
            active.state?.let { state ->
                RoomActivityBoard(active, state, busy || !joined, ::command)
            }
        }
    }
}

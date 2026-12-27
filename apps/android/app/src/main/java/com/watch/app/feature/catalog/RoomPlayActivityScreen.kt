package com.watch.app.feature.catalog

import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import com.watch.app.core.design.WatchBanner
import com.watch.app.core.design.WatchPrimaryButton
import com.watch.app.core.design.WatchSecondaryButton
import com.watch.app.core.network.WatchHttpClient
import com.watch.app.core.network.ApiException
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.channels.BufferOverflow
import kotlinx.coroutines.channels.Channel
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
    var hasLoaded by remember(roomId) { mutableStateOf(false) }
    var busy by remember(roomId) { mutableStateOf(false) }
    var error by remember(roomId) { mutableStateOf<String?>(null) }
    var generation by remember(roomId) { mutableStateOf(0) }
    var retrySignal by remember(roomId) { mutableStateOf(0) }
    var accessRevoked by remember(roomId) { mutableStateOf(false) }
    var pollError by remember(roomId) { mutableStateOf<String?>(null) }
    var entryAttempted by remember(roomId, initialKind) { mutableStateOf(false) }
    var joinedAttempt by remember(roomId, initialKind) { mutableStateOf<String?>(null) }
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    val drawingQueue = remember(roomId) { RoomDrawingCommandQueue() }
    DisposableEffect(drawingQueue) { onDispose { drawingQueue.close() } }
    val pianoSessionId = session?.id
    val pianoNotes = remember(roomId, pianoSessionId) { Channel<JsonObject>(16, BufferOverflow.DROP_OLDEST) }
    DisposableEffect(pianoNotes) { onDispose { pianoNotes.close() } }
    fun revokeAccess(error: Exception): Boolean {
        if (error !is ApiException || error.status !in setOf(401, 403, 404)) return false
        session = null
        hasLoaded = false
        accessRevoked = true
        loading = false
        pollError = "Room activity access is unavailable. Check your sign-in and room membership."
        return true
    }
    fun actionFailure(cause: Exception, fallback: String) {
        if (cause is ApiException && cause.status == 401) {
            revokeAccess(cause)
            return
        }
        if (cause is ApiException && cause.status in setOf(403, 404)) retrySignal++
        error = cause.message ?: fallback
    }
    fun accept(next: PlayActivitySession?) {
        val old = session
        if (next == null && old != null) {
            session = null
            onClose()
        } else if (next == null || old == null || next.id != old.id || next.revision >= old.revision) {
            session = next
        }
    }
    LaunchedEffect(pianoNotes, lifecycle) {
        lifecycle.repeatOnLifecycle(Lifecycle.State.STARTED) {
            for (note in pianoNotes) {
                val sessionId = pianoSessionId ?: continue
                var attempts = 0
                while (attempts < 3) {
                    val active = session?.takeIf { it.id == sessionId && it.kind == "piano" } ?: break
                    generation++
                    try {
                        val next = repository.command(active, note)
                        if (session?.id == sessionId) accept(next)
                        break
                    } catch (e: CancellationException) {
                        throw e
                    } catch (e: ApiException) {
                        if (e.status != 409 || ++attempts >= 3) {
                            actionFailure(e, "Piano note was not shared.")
                            break
                        }
                        try {
                            val refreshed = repository.current()
                            if (refreshed?.id != sessionId || session?.id != sessionId) break
                            accept(refreshed)
                        } catch (cancel: CancellationException) {
                            throw cancel
                        } catch (refreshError: Exception) {
                            actionFailure(refreshError, "Could not refresh the piano.")
                            break
                        }
                    } catch (e: Exception) {
                        actionFailure(e, "Piano note was not shared.")
                        break
                    }
                }
            }
        }
    }
    LaunchedEffect(repository, lifecycle, retrySignal, accessRevoked) {
        if (accessRevoked) return@LaunchedEffect
        lifecycle.repeatOnLifecycle(Lifecycle.State.STARTED) {
            var failures = 0
            while (isActive) {
                val requestGeneration = generation
                try {
                    val next = repository.current()
                    if (!busy && generation == requestGeneration) accept(next)
                    loading = false
                    hasLoaded = true
                    pollError = null
                    failures = 0
                } catch (e: CancellationException) {
                    throw e
                } catch (e: Exception) {
                    loading = false
                    if (revokeAccess(e)) return@repeatOnLifecycle
                    failures = (failures + 1).coerceAtMost(5)
                    pollError = "Could not refresh the activity. Retrying…"
                }
                delay(if (failures == 0) 1_500L else (1_000L shl failures).coerceAtMost(30_000L))
            }
        }
    }
    fun create() {
        if (busy || accessRevoked) return
        busy = true; generation++; error = null
        scope.launch {
            try { accept(repository.create(kind)) }
            catch (e: CancellationException) { throw e }
            catch (e: Exception) { actionFailure(e, "Could not create the activity.") }
            finally { busy = false }
        }
    }
    fun command(value: JsonObject) {
        val active = session ?: return
        if (busy || accessRevoked) return
        if (value.text("type") in setOf("stroke", "erase-strokes")) {
            drawingQueue.enqueue(active.id, value)
            return
        }
        if (drawingQueue.hasPending) return
        if (active.kind == "piano" && value.text("type") == "note") {
            pianoNotes.trySend(value)
            return
        }
        busy = true; generation++; error = null
        scope.launch {
            try { accept(repository.command(active, value)) }
            catch (e: CancellationException) { throw e }
            catch (e: Exception) { actionFailure(e, "Activity action was not accepted.") }
            finally { busy = false }
        }
    }
    LaunchedEffect(drawingQueue) {
        drawingQueue.drain(repository, { session }, ::accept, { generation++ }) { cause ->
            actionFailure(cause, "The board change could not be saved.")
        }
    }
    LaunchedEffect(hasLoaded, busy, session?.id, session?.revision, initialKind) {
        if (!hasLoaded || busy || accessRevoked || pollError != null) return@LaunchedEffect
        val active = session
        if (!entryAttempted) {
            entryAttempted = true
            if (active == null && initialKind != "current") {
                create()
                return@LaunchedEffect
            }
        }
        if (active == null || initialKind != "current" && initialKind != active.kind || joinedAttempt == active.id) return@LaunchedEffect
        val joined = active.players.any { it.id == active.viewerId }
        val joinable = active.status == "lobby" || active.kind in setOf("whiteboard", "piano", "web-view")
        if (joined || joinable) {
            joinedAttempt = active.id
            if (!joined) command(activityCommand("join"))
        }
    }
    Column(
        Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        WatchSecondaryButton("Close activity", onClose)
        Text("Room activity", style = MaterialTheme.typography.titleLarge)
        error?.let { WatchBanner(it, isError = true) }
        pollError?.let { message ->
            WatchBanner(message, isError = true)
            WatchSecondaryButton("Retry connection", {
                accessRevoked = false
                pollError = null
                if (!hasLoaded) loading = true
                retrySignal++
            })
        }
        val active = session
        if (accessRevoked) Unit
        else if (loading) Text("Loading activity…")
        else if (!hasLoaded) Unit
        else if (active == null) {
            CatalogArtworkGrid(catalogActivities.map { item ->
                CatalogTile(item.name, item.category, item.kind, selected = kind == item.kind) { kind = item.kind }
            })
            WatchPrimaryButton("Create activity", ::create, busy = busy)
        } else {
            Text(catalogActivities.find { it.kind == active.kind }?.name ?: active.kind, style = MaterialTheme.typography.titleMedium)
            if (active.status == "lobby") {
                RoomActivityLobby(active)
            } else {
                Text("${active.status} · ${active.players.joinToString { it.name }}")
            }
            if (initialKind != "current" && initialKind != active.kind) Text("Another activity is already open. Join it or ask its host to end it.")
            val isHost = active.hostId == active.viewerId
            val joined = active.players.any { it.id == active.viewerId }
            Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                fun action(type: String) = command(activityCommand(type))
                if (!joined && (active.status == "lobby" || active.kind in setOf("whiteboard", "piano", "web-view")))
                    WatchSecondaryButton("Join", { action("join") }, enabled = !busy)
                if (joined && !isHost) WatchSecondaryButton("Leave", { action("leave") }, enabled = !busy)
                if (isHost && active.status == "finished") WatchSecondaryButton("Reset", { action("reset") }, enabled = !busy)
                if (isHost || roomOwner) WatchSecondaryButton("End", { action("end") }, enabled = !busy)
            }
            active.state?.let { state ->
                RoomActivityBoard(active, drawingQueue.boardState(active.id, state), busy || !joined, ::command, drawingQueue.hasPending)
            }
        }
    }
}

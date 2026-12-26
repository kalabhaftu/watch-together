package com.watch.app.feature.chat

import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import com.watch.app.core.contracts.RoomMessage
import com.watch.app.core.network.ApiException
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.delay
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import java.io.IOException
import java.time.Instant
import java.time.format.DateTimeParseException

internal typealias ActivityLoader = suspend (String, String?) -> RoomPlaybackActivityPage

/** Keeps recent activity in sync while retaining the user's loaded history. */
class RoomPlaybackActivityState internal constructor(
    private val roomId: String,
    private val scope: CoroutineScope,
    private val load: ActivityLoader,
) {
    var events by mutableStateOf<List<RoomPlaybackActivityEvent>>(emptyList())
        private set
    var loadingOlder by mutableStateOf(false)
        private set
    var unavailable by mutableStateOf(false)
        private set
    private var nextCursor by mutableStateOf<String?>(null)
    val hasOlder: Boolean get() = nextCursor != null
    private val mutex = Mutex()

    internal suspend fun refresh(oldestMessageMs: Long?) = mutex.withLock {
        try {
            val previousIds = events.mapTo(mutableSetOf()) { it.id }
            val merged = mutableMapOf<String, RoomPlaybackActivityEvent>()
            var cursor: String? = null
            var overlap = false
            var lastCursor: String? = null
            for (pageIndex in 0 until MAX_PAGES) {
                val page = load(roomId, cursor)
                currentCoroutineContext().ensureActive()
                page.events.forEach { merged[it.id] = it }
                overlap = page.events.any { it.id in previousIds }
                lastCursor = page.nextCursor
                val oldestEvent = page.events.minOfOrNull { it.createdAtMs }
                val coveredWindow = oldestMessageMs == null || (oldestEvent != null && oldestEvent <= oldestMessageMs)
                if (lastCursor == null || overlap || (previousIds.isEmpty() && coveredWindow)) break
                cursor = lastCursor
            }
            if (overlap) {
                val combined = events.associateBy { it.id }.toMutableMap()
                combined.putAll(merged)
                events = ordered(combined.values)
            } else {
                events = ordered(merged.values)
                nextCursor = lastCursor
            }
            // Fetch only the activity needed to cover the currently loaded chat window.
            var remainingPages = MAX_PAGES
            while (oldestMessageMs != null && nextCursor != null && remainingPages-- > 0 &&
                (events.minOfOrNull { it.createdAtMs } ?: Long.MAX_VALUE) > oldestMessageMs) {
                val previousCursor = nextCursor ?: break
                val page = load(roomId, previousCursor)
                currentCoroutineContext().ensureActive()
                val combined = events.associateBy { it.id }.toMutableMap()
                page.events.forEach { combined[it.id] = it }
                events = ordered(combined.values)
                nextCursor = page.nextCursor
            }
            unavailable = false
        } catch (e: CancellationException) {
            throw e
        } catch (e: IOException) {
            handleFailure(e)
        } catch (_: IllegalArgumentException) {
            unavailable = true
        } catch (_: IllegalStateException) {
            unavailable = true
        }
    }

    fun loadOlder() {
        val cursor = nextCursor ?: return
        if (loadingOlder) return
        loadingOlder = true
        scope.launch {
            try {
                mutex.withLock {
                    val page = load(roomId, cursor)
                    currentCoroutineContext().ensureActive()
                    val combined = events.associateBy { it.id }.toMutableMap()
                    page.events.forEach { combined[it.id] = it }
                    events = ordered(combined.values)
                    nextCursor = page.nextCursor
                    unavailable = false
                }
            } catch (e: CancellationException) {
                throw e
            } catch (e: IOException) {
                handleFailure(e)
            } catch (_: IllegalArgumentException) {
                unavailable = true
            } catch (_: IllegalStateException) {
                unavailable = true
            } finally {
                loadingOlder = false
            }
        }
    }

    private fun handleFailure(error: IOException) {
        unavailable = true
        if ((error as? ApiException)?.status in setOf(401, 403, 404)) {
            events = emptyList()
            nextCursor = null
        }
    }

    private fun ordered(events: Collection<RoomPlaybackActivityEvent>) = events
        .sortedWith(compareByDescending<RoomPlaybackActivityEvent> { it.createdAtMs }.thenByDescending { it.id })
        .take(MAX_EVENTS)

    private companion object {
        const val MAX_EVENTS = 500
        const val MAX_PAGES = 17
    }
}

@Composable
fun rememberRoomPlaybackActivity(
    roomId: String,
    messages: List<RoomMessage>,
    chatHistoryExhausted: Boolean,
    refreshSignal: Int,
    load: suspend (String, String?) -> RoomPlaybackActivityPage,
): RoomPlaybackActivityState {
    val scope = rememberCoroutineScope()
    val currentLoad = rememberUpdatedState(load)
    val state = remember(roomId, scope) {
        RoomPlaybackActivityState(roomId, scope) { id, cursor -> currentLoad.value(id, cursor) }
    }
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    val oldest = messages.mapNotNull { message ->
        try { Instant.parse(message.createdAt).toEpochMilli() } catch (_: DateTimeParseException) { null }
    }.minOrNull()
    LaunchedEffect(state, lifecycle, oldest, chatHistoryExhausted, refreshSignal) {
        lifecycle.repeatOnLifecycle(Lifecycle.State.STARTED) {
            while (true) {
                state.refresh(oldest)
                delay(30_000)
            }
        }
    }
    return state
}

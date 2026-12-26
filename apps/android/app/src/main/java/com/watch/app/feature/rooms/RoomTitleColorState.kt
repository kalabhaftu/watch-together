package com.watch.app.feature.rooms

import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import com.watch.app.core.network.WatchHttpClient
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock

class RoomTitleColorState(
    private val roomId: String,
    private val repository: RoomTitleColorRepository,
    private val scope: CoroutineScope,
) {
    private val requests = Mutex()
    var snapshot by mutableStateOf<RoomTitleColor?>(null)
        private set
    var busy by mutableStateOf(false)
        private set
    var message by mutableStateOf<String?>(null)
        private set
    var failed by mutableStateOf(false)
        private set

    suspend fun refresh() = requests.withLock {
        try {
            snapshot = repository.read(roomId)
            if (failed) {
                failed = false
                message = null
            }
        } catch (e: CancellationException) {
            throw e
        } catch (_: Exception) {
            if (snapshot == null) {
                failed = true
                message = "Could not load the room title color."
            }
        }
    }

    fun reload() { scope.launch { refresh() } }

    fun save(color: String?) {
        if (busy || snapshot?.canManage != true) return
        busy = true
        message = null
        scope.launch {
            try {
                requests.withLock { snapshot = repository.update(roomId, color) }
                failed = false
                message = "Room title color updated."
            } catch (e: CancellationException) {
                throw e
            } catch (_: Exception) {
                failed = true
                message = "The update could not be confirmed. Reload before retrying."
                snapshot = null
            } finally {
                busy = false
            }
        }
    }
}

@Composable
fun rememberRoomTitleColorState(roomId: String, http: WatchHttpClient): RoomTitleColorState {
    val scope = rememberCoroutineScope()
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    val state = remember(roomId, http, scope) { RoomTitleColorState(roomId, RoomTitleColorRepository(http), scope) }
    LaunchedEffect(state, lifecycle) {
        lifecycle.repeatOnLifecycle(Lifecycle.State.STARTED) {
            while (isActive) {
                state.refresh()
                delay(30_000)
            }
        }
    }
    return state
}

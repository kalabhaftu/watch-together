package com.watch.app.feature.catalog

import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import com.watch.app.core.network.ApiException
import com.watch.app.core.network.WatchHttpClient
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.delay
import java.io.IOException

data class AvailableRoomActivity(val id: String, val kind: String)

/** Discovers the room's active activity while the room is visible. */
@Composable
fun rememberRoomActivityAvailability(roomId: String, http: WatchHttpClient, paused: Boolean): AvailableRoomActivity? {
    val repository = remember(roomId, http) { RoomPlayActivityRepository(http, roomId) }
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    var activity by remember(roomId, http) { mutableStateOf<AvailableRoomActivity?>(null) }
    LaunchedEffect(repository, lifecycle, paused) {
        if (paused) return@LaunchedEffect
        lifecycle.repeatOnLifecycle(Lifecycle.State.STARTED) {
            var failures = 0
            while (true) {
                try {
                    activity = repository.current()?.let { AvailableRoomActivity(it.id, it.kind) }
                    failures = 0
                } catch (e: CancellationException) {
                    throw e
                } catch (e: IOException) {
                    if ((e as? ApiException)?.status in setOf(401, 403, 404)) {
                        activity = null
                        return@repeatOnLifecycle
                    }
                    failures = (failures + 1).coerceAtMost(3)
                } catch (_: IllegalArgumentException) {
                    activity = null
                    failures = (failures + 1).coerceAtMost(3)
                }
                delay(if (failures == 0) 8_000L else 5_000L * (1 shl failures))
            }
        }
    }
    return activity
}

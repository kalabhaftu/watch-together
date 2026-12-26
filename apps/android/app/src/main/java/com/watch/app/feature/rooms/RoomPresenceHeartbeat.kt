package com.watch.app.feature.rooms

import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import com.watch.app.core.contracts.RoomPresenceMember
import com.watch.app.core.network.ApiException
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.withContext
import java.util.UUID

/** Maintain a separate room lease only while the room is foregrounded. */
@Composable
fun RoomPresenceHeartbeat(
    roomId: String,
    repository: RoomsRepository,
    onPresence: (List<RoomPresenceMember>) -> Unit,
) {
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    val clientId = remember(roomId) { UUID.randomUUID().toString() }
    val updatePresence by rememberUpdatedState(onPresence)
    LaunchedEffect(roomId, repository, lifecycle, clientId) {
        lifecycle.repeatOnLifecycle(Lifecycle.State.STARTED) {
            try {
                while (isActive) {
                    try {
                        repository.sendPresenceHeartbeat(roomId, clientId)
                        updatePresence(repository.getRoomPresence(roomId).members)
                    } catch (e: CancellationException) {
                        throw e
                    } catch (e: ApiException) {
                        if (e.status in setOf(401, 403, 404)) {
                            updatePresence(emptyList())
                            return@repeatOnLifecycle
                        }
                    } catch (_: Exception) {
                        // Presence can recover on the next foreground heartbeat.
                    }
                    delay(15_000)
                }
            } finally {
                withContext(NonCancellable) {
                    runCatching { repository.sendPresenceHeartbeat(roomId, clientId, leave = true) }
                }
            }
        }
    }
}

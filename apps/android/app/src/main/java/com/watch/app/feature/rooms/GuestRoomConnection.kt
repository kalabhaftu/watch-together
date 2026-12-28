package com.watch.app.feature.rooms

import android.os.SystemClock
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import com.watch.app.core.contracts.GuestRoomViewResponse
import com.watch.app.core.network.ApiException
import com.watch.app.feature.auth.AuthRepository
import com.watch.app.feature.player.PlaybackClockEstimate
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch

/** Owns guest polling and revision-checked controls for one room. */
@Stable
internal class GuestRoomConnection(
    private val roomId: String,
    private val auth: AuthRepository,
    private val playback: GuestPlaybackRepository,
    private val scope: CoroutineScope,
) {
    private val clock = PlaybackClockEstimate()
    private var generation = 0
    private var active = false
    private var disconnectedAt: Long? = null
    var view by mutableStateOf<GuestRoomViewResponse?>(null)
        private set
    var offsetMs by mutableLongStateOf(0L)
        private set
    var failure by mutableStateOf<String?>(null)
        private set
    var reconnecting by mutableStateOf(false)
        private set
    var controlBusy by mutableStateOf(false)
        private set
    var controlError by mutableStateOf<String?>(null)
        private set
    var attempt by mutableIntStateOf(0)
        private set

    fun retry() { attempt++ }
    fun clearControlError() { controlError = null }

    suspend fun observe() {
        generation++
        active = true
        failure = null
        if (disconnectedAt?.let { SystemClock.elapsedRealtime() - it >= 60_000 } == true) view = null
        reconnecting = view != null || disconnectedAt != null
        var failures = 0
        try {
            while (kotlin.coroutines.coroutineContext.isActive) {
                val sentAt = clock.nowMs()
                try {
                    val result = auth.loadGuestRoom(roomId)
                    require(result.room.id.equals(roomId, ignoreCase = true)) { "Unexpected guest room." }
                    require(result.playback == null || result.playback.roomId.equals(roomId, ignoreCase = true))
                    offsetMs = clock.recordRequest(result.serverTime, sentAt, clock.nowMs())
                    val previous = view
                    view = if (previous?.playback != null && result.playback != null &&
                        previous.playback.revision > result.playback.revision) {
                        result.copy(playback = previous.playback, youTubeVideoId = previous.youTubeVideoId)
                    } else result
                    failures = 0
                    disconnectedAt = null
                    reconnecting = false
                } catch (cancelled: CancellationException) {
                    throw cancelled
                } catch (error: Exception) {
                    val status = (error as? ApiException)?.status
                    if (status != null && status in 400..499 && status != 408 && status != 429) {
                        view = null
                        failure = if (status == 401) "Your guest access expired. Ask the host for a new invite."
                            else "This guest room is no longer available. Ask the host for access."
                        reconnecting = false
                        return
                    }
                    failures++
                    val now = SystemClock.elapsedRealtime()
                    val disconnectedSince = disconnectedAt ?: now.also { disconnectedAt = it }
                    if (now - disconnectedSince >= 60_000 && view != null) {
                        view = null
                        generation++
                        controlBusy = false
                    }
                    reconnecting = true
                }
                delay(if (failures == 0) 2_500L else (2_500L * (1 shl (failures - 1).coerceAtMost(4))).coerceAtMost(30_000L))
            }
        } finally {
            active = false
            generation++
            controlBusy = false
        }
    }

    fun send(intent: GuestPlaybackIntent) {
        val current = view ?: return
        val snapshot = current.playback ?: return
        if (!active || !current.canControlPlayback || controlBusy || reconnecting) return
        val requestGeneration = generation
        val sentAt = clock.nowMs()
        controlBusy = true
        controlError = null
        scope.launch {
            try {
                val response = playback.send(roomId, snapshot.revision, intent)
                if (generation != requestGeneration) return@launch
                offsetMs = clock.recordRequest(response.serverTime, sentAt, clock.nowMs())
                val latest = view
                val next = response.playback
                if (latest != null && next != null && next.revision >= (latest.playback?.revision ?: 0)) {
                    view = latest.copy(playback = next)
                }
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (error: Exception) {
                if (generation == requestGeneration) controlError = error.message ?: "Could not update room playback."
            } finally {
                if (generation == requestGeneration) controlBusy = false
            }
        }
    }
}

@Composable
internal fun rememberGuestRoomConnection(roomId: String, auth: AuthRepository, playback: GuestPlaybackRepository): GuestRoomConnection {
    val scope = rememberCoroutineScope()
    val connection = remember(roomId, auth, playback, scope) { GuestRoomConnection(roomId, auth, playback, scope) }
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    LaunchedEffect(connection, lifecycle, connection.attempt) {
        lifecycle.repeatOnLifecycle(Lifecycle.State.STARTED) { connection.observe() }
    }
    LaunchedEffect(connection.controlError) {
        if (connection.controlError != null) {
            delay(5_000)
            connection.clearControlError()
        }
    }
    return connection
}

package com.watch.app.feature.social

import android.os.SystemClock
import com.watch.app.core.network.SseConnectionState
import com.watch.app.core.network.SseEvent
import com.watch.app.core.network.WatchHttpClient
import com.watch.app.core.network.WatchSseClient
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlin.math.min
import kotlin.random.Random

/** Switches to SSE when the socket is unavailable, and upgrades only after authorization. */
internal class DirectMessageRealtime(http: WatchHttpClient, private val sse: WatchSseClient) {
    private val socket = DirectMessageSocket(http)

    fun subscribe(
        scope: CoroutineScope,
        conversationId: String?,
        onState: (SseConnectionState) -> Unit,
        onEvent: (SseEvent) -> Unit,
    ): Job = scope.launch {
        // Callbacks and socket state are serialized on the owning UI scope.
        val owner = this
        var fallback: Job? = null
        var generation = 0
        var socketReady = false
        var fallbackClosed = false
        var backoff = 1_000L
        val path = conversationId?.let { "/direct-messages/conversations/${it.lowercase()}/events" }
            ?: "/direct-messages/events"
        try {
            onState(SseConnectionState.CONNECTING)
            while (!fallbackClosed) {
                var readyAt: Long? = null
                val result = try {
                    socket.run(conversationId?.lowercase(), onReady = {
                        socketReady = true
                        readyAt = SystemClock.elapsedRealtime()
                        generation++
                        fallback?.cancel()
                        fallback = null
                        onState(SseConnectionState.CONNECTED)
                    }, onEvent = onEvent)
                } catch (e: CancellationException) {
                    throw e
                } catch (_: Exception) {
                    DirectMessageSocket.Result.UNAVAILABLE
                }
                if (result == DirectMessageSocket.Result.REVOKED) {
                    generation++
                    fallback?.cancel()
                    onEvent(SseEvent("access-revoked", "{\"message\":\"Access has ended.\"}"))
                    break
                }
                socketReady = false
                onState(SseConnectionState.RECONNECTING)
                if (fallback?.isActive != true) {
                    val current = ++generation
                    fallback = sse.subscribe(owner, path, onState = { state ->
                        owner.launch {
                            if (!socketReady && current == generation) {
                                if (state == SseConnectionState.CLOSED) fallbackClosed = true
                                onState(state)
                            }
                        }
                    }, onEvent = { event ->
                        owner.launch { if (!socketReady && current == generation) onEvent(event) }
                    })
                }
                if (readyAt?.let { SystemClock.elapsedRealtime() - it >= 30_000 } == true) backoff = 1_000L
                delay(min((backoff * Random.nextDouble(0.75, 1.25)).toLong(), 30_000L))
                backoff = min(backoff * 2, 30_000L)
            }
        } finally {
            generation++
            fallback?.cancel()
            onState(SseConnectionState.CLOSED)
        }
    }
}

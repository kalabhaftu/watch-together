package com.watch.app.core.network

import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.suspendCancellableCoroutine
import okhttp3.Request
import okhttp3.Response
import java.io.BufferedReader
import java.io.InputStreamReader
import android.os.SystemClock
import kotlin.math.min
import kotlin.random.Random

data class SseEvent(
    val event: String,
    val data: String,
    val id: String? = null,
)

enum class SseConnectionState {
    CONNECTING,
    CONNECTED,
    RECONNECTING,
    CLOSED,
}

/** Lightweight SSE stream client built over the authenticated OkHttp client. */
class WatchSseClient(private val httpClient: WatchHttpClient) {
    fun subscribe(
        scope: CoroutineScope,
        path: String,
        onState: (SseConnectionState) -> Unit,
        onAccessDenied: () -> Unit = {},
        onEvent: (SseEvent) -> Unit,
    ): Job = scope.launch(Dispatchers.IO) {
        var backoffMs = 1_000L
        var lastEventId: String? = null
        try {
            while (isActive) {
                onState(SseConnectionState.CONNECTING)
                var connectedAt: Long? = null
                try {
                    val builder = Request.Builder()
                        .url(httpClient.url(path))
                        .header("Accept", "text/event-stream")
                        .header("Cache-Control", "no-cache")
                    lastEventId?.takeIf { it.isNotEmpty() }?.let { builder.header("Last-Event-ID", it) }
                    val call = httpClient.streamingOkHttp.newCall(builder.build())
                    // Cancel the HTTP call as soon as the owning screen or lifecycle stops.
                    val closed = suspendCancellableCoroutine<Boolean> { continuation ->
                        continuation.invokeOnCancellation { call.cancel() }
                        val result = runCatching {
                            call.execute().use { response ->
                                if (response.code in setOf(401, 403, 404)) {
                                    onAccessDenied()
                                    return@use true
                                }
                                if (!response.isSuccessful) throw ApiException(response.code, null, "SSE connection failed.")
                                onState(SseConnectionState.CONNECTED)
                                connectedAt = SystemClock.elapsedRealtime()
                                readEvents(response, { continuation.isActive }, onEvent) { lastEventId = it }
                                false
                            }
                        }
                        continuation.resumeWith(result)
                    }
                    if (closed) break
                } catch (e: CancellationException) {
                    throw e
                } catch (_: Exception) {
                    // Recover transient network failures with capped backoff.
                }
                if (!isActive) break
                onState(SseConnectionState.RECONNECTING)
                if (connectedAt?.let { SystemClock.elapsedRealtime() - it >= 10_000L } == true) backoffMs = 1_000L
                val jitteredDelay = min((backoffMs * Random.nextDouble(0.75, 1.25)).toLong(), 30_000L)
                delay(jitteredDelay)
                backoffMs = min(backoffMs * 2, 30_000L)
            }
        } finally {
            onState(SseConnectionState.CLOSED)
        }
    }

    private fun readEvents(
        response: Response,
        active: () -> Boolean,
        onEvent: (SseEvent) -> Unit,
        onId: (String) -> Unit,
    ) {
        val body = response.body ?: throw ApiException(null, "empty_stream", "Empty SSE body")
        val reader = BufferedReader(InputStreamReader(body.byteStream(), Charsets.UTF_8))
        var event = "message"
        val data = StringBuilder()
        var id: String? = null
        while (active()) {
            val line = reader.readLine() ?: break
            if (line.isEmpty()) {
                if (data.isNotEmpty()) onEvent(SseEvent(event, data.toString().trimEnd('\n'), id))
                id?.let(onId)
                event = "message"
                data.clear()
                id = null
                continue
            }
            if (line.startsWith(':')) continue
            val colon = line.indexOf(':')
            val field = if (colon >= 0) line.substring(0, colon) else line
            val raw = if (colon >= 0) line.substring(colon + 1) else ""
            val value = if (raw.startsWith(' ')) raw.substring(1) else raw
            when (field) {
                "event" -> event = value
                "data" -> {
                    if (data.length + value.length > 1_048_576) throw ApiException(null, "event_size", "SSE event is too large.")
                    data.append(value).append('\n')
                }
                "id" -> {
                    if (!value.contains('\u0000')) id = value
                }
            }
        }
    }
}

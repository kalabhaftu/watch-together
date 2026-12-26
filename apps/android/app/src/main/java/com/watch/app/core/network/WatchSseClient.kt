package com.watch.app.core.network

import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import okhttp3.Request
import java.io.BufferedReader
import java.io.InputStreamReader
import kotlin.math.min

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

/**
 * Lightweight SSE stream client built directly over OkHttp streaming body.
 */
class WatchSseClient(
    private val httpClient: WatchHttpClient,
) {
    fun subscribe(
        scope: CoroutineScope,
        path: String,
        onState: (SseConnectionState) -> Unit,
        onEvent: (SseEvent) -> Unit,
    ): Job = scope.launch(Dispatchers.IO) {
        var backoffMs = 1_500L
        var lastEventId: String? = null
        while (isActive) {
            onState(SseConnectionState.CONNECTING)
            try {
                val target = httpClient.url(path)
                val reqBuilder = Request.Builder()
                    .url(target)
                    .header("Accept", "text/event-stream")
                    .header("Cache-Control", "no-cache")
                if (!lastEventId.isNullOrBlank()) {
                    reqBuilder.header("Last-Event-ID", lastEventId)
                }

                httpClient.streamingOkHttp.newCall(reqBuilder.build()).execute().use { response ->
                    if (!response.isSuccessful) {
                        val code = response.code
                        if (code == 401 || code == 403 || code == 404) {
                            onState(SseConnectionState.CLOSED)
                            return@launch
                        }
                        throw ApiException(code, null, "SSE connection failed ($code)")
                    }
                    onState(SseConnectionState.CONNECTED)
                    backoffMs = 1_500L
                    val body = response.body ?: throw ApiException(null, "empty_stream", "Empty SSE body")
                    val reader = BufferedReader(InputStreamReader(body.byteStream(), Charsets.UTF_8))
                    var currentEvent = "message"
                    val dataLines = StringBuilder()
                    var currentId: String? = null

                    while (isActive) {
                        val line = reader.readLine() ?: break
                        if (line.isEmpty()) {
                            if (dataLines.isNotEmpty()) {
                                val payload = dataLines.toString().trimEnd('\n')
                                onEvent(SseEvent(event = currentEvent, data = payload, id = currentId))
                            }
                            currentEvent = "message"
                            dataLines.clear()
                            currentId = null
                            continue
                        }
                        if (line.startsWith(':')) continue
                        val colon = line.indexOf(':')
                        val field = if (colon >= 0) line.substring(0, colon) else line
                        val rawValue = if (colon >= 0) line.substring(colon + 1) else ""
                        val value = if (rawValue.startsWith(' ')) rawValue.substring(1) else rawValue
                        when (field) {
                            "event" -> currentEvent = value
                            "data" -> dataLines.append(value).append('\n')
                            "id" -> {
                                currentId = value.takeIf { it.isNotEmpty() && !it.contains('\u0000') }
                                if (currentId != null) lastEventId = currentId
                            }
                        }
                    }
                }
            } catch (_: Throwable) {
                // Reconnect with capped exponential backoff while active.
            }
            if (!isActive) break
            onState(SseConnectionState.RECONNECTING)
            delay(backoffMs)
            backoffMs = min(backoffMs * 2, 30_000L)
        }
        onState(SseConnectionState.CLOSED)
    }
}

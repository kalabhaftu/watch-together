package com.watch.app.feature.social

import com.watch.app.BuildConfig
import com.watch.app.core.network.SseEvent
import com.watch.app.core.network.WatchHttpClient
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.withTimeoutOrNull
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import okhttp3.Request
import okhttp3.Response
import okhttp3.WebSocket
import okhttp3.WebSocketListener
import okio.ByteString

/** A single Engine.IO v4 / Socket.IO default-namespace connection. */
internal class DirectMessageSocket(private val http: WatchHttpClient) {
    enum class Result { UNAVAILABLE, REVOKED }

    suspend fun run(
        conversationId: String?,
        onReady: () -> Unit,
        onEvent: (SseEvent) -> Unit,
    ): Result {
        val webOrigin = BuildConfig.WEB_ORIGIN.toHttpUrlOrNull() ?: return Result.UNAVAILABLE
        // The public Web origin proxies /socket.io/ to the realtime server.
        val endpoint = webOrigin.newBuilder().encodedPath("/socket.io/")
            .query(null).addQueryParameter("EIO", "4").addQueryParameter("transport", "websocket").build()
        val originHeader = webOrigin.newBuilder().encodedPath("/").query(null).fragment(null).build().toString().removeSuffix("/")
        val request = Request.Builder().url(endpoint)
            .header("Origin", originHeader)
            .build()
        val packets = Channel<String>(64)
        val socket = http.okHttp.newWebSocket(request, object : WebSocketListener() {
            override fun onMessage(webSocket: WebSocket, text: String) {
                if (text.length > 16_384 || packets.trySend(text).isFailure) {
                    packets.close()
                    webSocket.cancel()
                }
            }
            override fun onMessage(webSocket: WebSocket, bytes: ByteString) {
                packets.close()
                webSocket.cancel()
            }
            override fun onClosing(webSocket: WebSocket, code: Int, reason: String) {
                webSocket.close(1000, null)
                packets.close()
            }
            override fun onFailure(webSocket: WebSocket, t: Throwable, response: Response?) {
                response?.close()
                packets.close()
            }
        })
        val pending = mutableListOf<SseEvent>()
        var phase = 0
        var revoked = false
        fun receive(packet: String): Boolean {
            when {
                packet.startsWith("0") && phase == 0 -> {
                    val hello = runCatching { http.json.parseToJsonElement(packet.drop(1)) as? JsonObject }.getOrNull()
                    if (hello?.get("sid") !is JsonPrimitive || !socket.send("40")) return false
                    phase = 1
                }
                packet.startsWith("2") -> if (!socket.send("3${packet.drop(1)}")) return false
                packet.startsWith("40") && phase == 1 -> {
                    val subscription = buildJsonObject { if (conversationId != null) put("conversationId", conversationId) }
                    if (!socket.send("421[\"direct:subscribe\",$subscription]")) return false
                    phase = 2
                }
                packet.startsWith("431") && phase == 2 -> {
                    val ack = runCatching { http.json.parseToJsonElement(packet.drop(3)) as? JsonArray }.getOrNull()
                    val result = ack?.firstOrNull() as? JsonObject
                    if ((result?.get("ok") as? JsonPrimitive)?.content != "true") return false
                    phase = 3
                    onReady()
                    pending.forEach(onEvent)
                    pending.clear()
                }
                packet.startsWith("42") && phase >= 2 -> {
                    val event = decodeEvent(packet.drop(2), conversationId)
                    if (event?.first == "direct:closed") {
                        val reason = (http.json.parseToJsonElement(event.second.data) as? JsonObject)?.get("reason")
                        revoked = (reason as? JsonPrimitive)?.content == "revoked"
                        return false
                    }
                    if (event != null && event.first == "direct:event") {
                        if (phase == 3) onEvent(event.second)
                        else if (pending.size < 50) pending.add(event.second) else return false
                    }
                }
                packet == "1" || packet == "41" || packet.startsWith("44") -> return false
            }
            return true
        }
        try {
            val ready = withTimeoutOrNull(5_000) {
                while (phase < 3) {
                    val packet = packets.receiveCatching().getOrNull() ?: return@withTimeoutOrNull false
                    if (!receive(packet)) return@withTimeoutOrNull false
                }
                true
            } == true
            if (ready) {
                while (true) {
                    val packet = withTimeoutOrNull(45_000) { packets.receiveCatching().getOrNull() } ?: break
                    if (!receive(packet)) break
                }
            }
            return if (revoked) Result.REVOKED else Result.UNAVAILABLE
        } finally {
            packets.cancel()
            socket.cancel()
        }
    }

    private fun decodeEvent(raw: String, conversationId: String?): Pair<String, SseEvent>? {
        val array = runCatching { http.json.parseToJsonElement(raw) as? JsonArray }.getOrNull() ?: return null
        if (array.size != 2) return null
        val name = (array[0] as? JsonPrimitive)?.takeIf { it.isString }?.content ?: return null
        val envelope = array[1] as? JsonObject ?: return null
        val id = (envelope["conversationId"] as? JsonPrimitive)?.content?.lowercase()
        if (name == "direct:closed") {
            if (id != conversationId?.lowercase()) return null
            return name to SseEvent(name, envelope.toString())
        }
        if (name != "direct:event" || id == null || !UUID.matches(id)) return null
        if (conversationId != null && id != conversationId.lowercase()) return null
        val event = (envelope["event"] as? JsonPrimitive)?.content ?: return null
        val data = envelope["data"] as? JsonObject ?: return null
        val allowed = if (conversationId == null) setOf("call-changed", "messages-changed", "read-position-changed")
            else setOf("typing", "messages-changed", "read-position-changed", "message-change")
        if (event !in allowed) return null
        if (event == "typing") {
            if (data.keys != setOf("userId", "username", "displayName", "isTyping")) return null
            val userId = (data["userId"] as? JsonPrimitive)?.content ?: return null
            val username = (data["username"] as? JsonPrimitive)?.content ?: return null
            val displayName = (data["displayName"] as? JsonPrimitive)?.content ?: return null
            if (!UUID.matches(userId) || !Regex("[a-z0-9_]{3,24}").matches(username) || displayName.length !in 1..50 ||
                (data["isTyping"] as? JsonPrimitive)?.content !in setOf("true", "false")) return null
        } else {
            val payloadId = (data["conversationId"] as? JsonPrimitive)?.content?.lowercase()
            if (payloadId != id) return null
            if (event == "message-change") {
                if (data.keys != setOf("conversationId", "messageId")) return null
                val messageId = data["messageId"]
                if (messageId != kotlinx.serialization.json.JsonNull &&
                    ((messageId as? JsonPrimitive)?.content?.lowercase()?.let(UUID::matches) != true)) return null
            } else if (data.keys != setOf("conversationId")) return null
        }
        return name to SseEvent(event, data.toString())
    }

    private companion object {
        val UUID = Regex("[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}", RegexOption.IGNORE_CASE)
    }
}

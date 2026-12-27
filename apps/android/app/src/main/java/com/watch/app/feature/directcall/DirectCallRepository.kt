package com.watch.app.feature.directcall

import com.watch.app.core.contracts.RoomLiveKitSession
import com.watch.app.core.network.WatchHttpClient
import kotlinx.serialization.Serializable
import kotlinx.serialization.encodeToString
import okhttp3.RequestBody.Companion.toRequestBody
import java.util.UUID

@Serializable
data class DirectCall(
    val id: String, val conversationId: String, val callerId: String, val calleeId: String,
    val kind: String, val status: String, val createdAt: String, val acceptedAt: String? = null,
    val endedAt: String? = null, val expiresAt: String,
) {
    val isOpen get() = status == "ringing" || status == "active"
}

@Serializable private data class DirectCallResponse(val call: DirectCall?)
@Serializable private data class DirectCallList(val calls: List<DirectCall>)
@Serializable private data class DirectCallStart(val requestId: String, val kind: String)
@Serializable private data class DirectCallToken(
    val call: DirectCall, val serverUrl: String, val roomName: String, val token: String, val expiresAt: String,
)

/** The API authorizes each operation and issues short-lived LiveKit credentials. */
class DirectCallRepository(private val http: WatchHttpClient) {
    private fun validate(call: DirectCall): DirectCall {
        val uuid = Regex("^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$")
        require(listOf(call.id, call.conversationId, call.callerId, call.calleeId).all { uuid.matches(it) })
        require(call.kind in setOf("audio", "video") && call.status in setOf("ringing", "active", "ended", "declined", "missed", "cancelled"))
        return call
    }

    suspend fun open(): List<DirectCall> =
        http.get<DirectCallList>("/direct-calls/open").calls.take(50).map(::validate).filter { it.isOpen }

    suspend fun start(conversationId: String, kind: String): DirectCall {
        require(kind == "audio" || kind == "video")
        val origin = http.serverConfig.browserOrigin()
        val body = http.json.encodeToString(DirectCallStart(UUID.randomUUID().toString(), kind))
        return http.executeRaw("POST", "/direct-calls/conversations/$conversationId/call",
            body.toRequestBody(WatchHttpClient.JSON_MEDIA_TYPE), mapOf("Origin" to origin)) { response ->
            if (!response.isSuccessful) throw http.toApiException(response)
            validate(requireNotNull(http.json.decodeFromString<DirectCallResponse>(response.body?.string().orEmpty()).call))
        }
    }

    private suspend fun action(path: String): String {
        val origin = http.serverConfig.browserOrigin()
        return http.executeRaw("POST", path, ByteArray(0).toRequestBody(null), mapOf("Origin" to origin)) { response ->
            if (!response.isSuccessful) throw http.toApiException(response)
            response.body?.string().orEmpty()
        }
    }

    suspend fun act(id: String, actionName: String): DirectCall {
        require(actionName in setOf("accept", "decline", "end"))
        val result = http.json.decodeFromString<DirectCallResponse>(action("/direct-calls/$id/$actionName"))
        return validate(requireNotNull(result.call))
    }

    suspend fun token(id: String): RoomLiveKitSession {
        val result = http.json.decodeFromString<DirectCallToken>(action("/direct-calls/$id/token"))
        val call = validate(result.call)
        val uri = java.net.URI(result.serverUrl)
        val local = uri.host in setOf("localhost", "127.0.0.1", "::1", "[::1]")
        require(call.id.equals(id, true) && call.status == "active" && result.roomName == "watch-call:${call.id}")
        require((uri.scheme == "wss" || (local && uri.scheme == "ws")) && uri.host != null &&
            uri.userInfo == null && uri.query == null && uri.fragment == null && uri.path in setOf("", "/"))
        require(result.token.length in 1..8192)
        return RoomLiveKitSession(result.serverUrl, result.roomName, result.token, result.expiresAt)
    }
}

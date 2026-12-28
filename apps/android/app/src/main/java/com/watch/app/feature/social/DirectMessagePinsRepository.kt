package com.watch.app.feature.social

import com.watch.app.core.contracts.DirectMessage
import com.watch.app.core.network.ApiException
import com.watch.app.core.network.WatchHttpClient
import kotlinx.serialization.Serializable
import okhttp3.RequestBody.Companion.toRequestBody
import java.time.Instant

internal const val MAX_DIRECT_MESSAGE_PINS = 50
private val pinIdPattern = Regex("^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$")

internal data class DirectMessagePin(val message: DirectMessage, val pinnedAt: String)

@Serializable
private data class WireDirectMessagePin(val message: WireDirectMessage, val pinnedAt: String)

@Serializable
private data class WireDirectMessagePins(val pins: List<WireDirectMessagePin>)

@Serializable
private data class WireDirectMessagePinMutation(val messageId: String, val pinned: Boolean)

/** Shared pins are authorized by the conversation API on every request. */
internal class DirectMessagePinsRepository(private val http: WatchHttpClient) {
    private fun path(conversationId: String): String {
        require(pinIdPattern.matches(conversationId))
        return "/direct-messages/conversations/${conversationId.lowercase()}/pins"
    }

    suspend fun list(conversationId: String): List<DirectMessagePin> {
        val response = http.get<WireDirectMessagePins>(path(conversationId))
        val ids = mutableSetOf<String>()
        require(response.pins.size <= MAX_DIRECT_MESSAGE_PINS) { "Invalid pins response." }
        return response.pins.map { pin ->
            val message = pin.message.toContract()
            require(pinIdPattern.matches(message.id) && message.conversationId.equals(conversationId, true) &&
                message.deletedAt == null && ids.add(message.id.lowercase()) &&
                pin.pinnedAt.length <= 40 && runCatching { Instant.parse(pin.pinnedAt) }.isSuccess) {
                "Invalid pins response."
            }
            DirectMessagePin(message, pin.pinnedAt)
        }
    }

    suspend fun set(conversationId: String, messageId: String, pinned: Boolean) {
        require(pinIdPattern.matches(messageId))
        val origin = http.serverConfig.browserOrigin()
        http.executeRaw(
            if (pinned) "POST" else "DELETE",
            "${path(conversationId)}/${messageId.lowercase()}",
            if (pinned) ByteArray(0).toRequestBody(null) else null,
            mapOf("Origin" to origin),
        ) { response ->
            if (!response.isSuccessful) throw http.toApiException(response)
            val result = http.json.decodeFromString<WireDirectMessagePinMutation>(response.body?.string().orEmpty())
            if (!result.messageId.equals(messageId, true) || result.pinned != pinned) {
                throw ApiException(502, "invalid_pin_response", "The pin service returned an unexpected response.")
            }
        }
    }
}

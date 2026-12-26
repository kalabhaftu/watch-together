package com.watch.app.feature.chat

import com.watch.app.core.network.WatchHttpClient
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.longOrNull

/** Reads the server-authorized playback timestamps for visible room messages. */
class RoomChatPlaybackTimes(private val http: WatchHttpClient) {
    suspend fun load(roomId: String, messageIds: List<String>): Map<String, Long> {
        require(UUID_PATTERN.matches(roomId)) { "Invalid room identifier." }
        require(messageIds.all(UUID_PATTERN::matches)) { "Invalid message identifier." }
        val ids = messageIds.map { it.lowercase() }.distinct()
        val result = mutableMapOf<String, Long>()
        for (batch in ids.chunked(MAX_BATCH_SIZE)) {
            val response: JsonObject = http.get("/rooms/$roomId/message-playback-times?ids=${batch.joinToString(",")}")
            result.putAll(readTimes(response, batch.toSet()))
        }
        return result
    }

    private fun readTimes(response: JsonObject, requested: Set<String>): Map<String, Long> {
        fun invalid(): Nothing = throw IllegalStateException("The server returned invalid message playback times.")
        if (response.keys != setOf("items")) invalid()
        val items = response["items"] as? JsonArray ?: invalid()
        if (items.size > MAX_BATCH_SIZE) invalid()
        val result = mutableMapOf<String, Long>()
        for (element in items) {
            val item = element as? JsonObject ?: invalid()
            if (item.keys != setOf("messageId", "positionMs")) invalid()
            val idValue = item["messageId"] as? JsonPrimitive ?: invalid()
            if (!idValue.isString || !UUID_PATTERN.matches(idValue.content)) invalid()
            val id = idValue.content.lowercase()
            val positionValue = item["positionMs"] as? JsonPrimitive ?: invalid()
            if (positionValue.isString) invalid()
            val position = positionValue.longOrNull ?: invalid()
            if (id !in requested || id in result || position !in 0L..MAX_POSITION_MS) invalid()
            result[id] = position
        }
        return result
    }

    private companion object {
        val UUID_PATTERN = Regex("[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}")
        const val MAX_BATCH_SIZE = 50
        const val MAX_POSITION_MS = 604_800_000L
    }
}

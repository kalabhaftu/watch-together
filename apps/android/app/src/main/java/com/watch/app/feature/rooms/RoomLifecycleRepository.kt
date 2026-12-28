package com.watch.app.feature.rooms

import com.watch.app.core.network.WatchHttpClient
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import java.time.Instant

data class RoomLifecycle(val expiresAt: Instant?, val canManage: Boolean)

/** Reads the member-scoped lifetime and promotes only on explicit owner action. */
class RoomLifecycleRepository(private val http: WatchHttpClient) {
    suspend fun load(roomId: String): RoomLifecycle = read(http.get(path(roomId)))

    suspend fun promote(roomId: String): RoomLifecycle {
        val response: JsonObject = http.patchJson(path(roomId), mapOf("permanent" to true))
        return read(response).also {
            check(it.canManage && it.expiresAt == null) { "The room lifetime could not be confirmed." }
        }
    }

    suspend fun extend(roomId: String): RoomLifecycle {
        val response: JsonObject = http.patchJson(path(roomId), mapOf("extend" to true))
        return read(response).also {
            check(it.canManage && it.expiresAt != null) { "The room lifetime could not be confirmed." }
        }
    }

    private fun path(roomId: String): String {
        require(UUID_PATTERN.matches(roomId)) { "Invalid room identifier." }
        return "/rooms/$roomId/lifecycle"
    }

    private fun read(value: JsonObject): RoomLifecycle {
        fun invalid(): Nothing = throw IllegalStateException("The server returned an unexpected room lifetime.")
        if (value.keys != setOf("expiresAt", "canManage")) invalid()
        val manage = value["canManage"] as? JsonPrimitive ?: invalid()
        val canManage = manage.booleanOrNull?.takeIf { !manage.isString } ?: invalid()
        val expires = value["expiresAt"]
        val expiresAt = if (expires == JsonNull) null else {
            val text = (expires as? JsonPrimitive)?.takeIf { it.isString }?.content ?: invalid()
            if (!ISO_TIMESTAMP.matches(text)) invalid()
            runCatching { Instant.parse(text) }.getOrNull() ?: invalid()
        }
        return RoomLifecycle(expiresAt, canManage)
    }

    private companion object {
        val UUID_PATTERN = Regex("[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}")
        val ISO_TIMESTAMP = Regex("[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}\\.[0-9]{3}Z")
    }
}

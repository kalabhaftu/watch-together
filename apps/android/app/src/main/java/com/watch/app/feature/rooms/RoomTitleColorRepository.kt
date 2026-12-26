package com.watch.app.feature.rooms

import com.watch.app.core.network.WatchHttpClient
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

private val titleColorPattern = Regex("^#[0-9a-fA-F]{6}$")

fun normalizeTitleColor(value: String?): String? = value?.takeIf(titleColorPattern::matches)?.uppercase()

@Serializable
data class RoomTitleColor(val roomId: String, val color: String?, val canManage: Boolean)

class RoomTitleColorRepository(private val http: WatchHttpClient) {
    suspend fun read(roomId: String): RoomTitleColor = validate(http.get("/rooms/$roomId/title-color"), roomId)

    suspend fun update(roomId: String, color: String?): RoomTitleColor {
        require(color == null || normalizeTitleColor(color) == color)
        val response: RoomTitleColor = http.patchJson(
            "/rooms/$roomId/title-color",
            buildJsonObject { put("color", color?.let(::JsonPrimitive) ?: JsonNull) },
        )
        return validate(response, roomId).also { require(it.canManage && it.color == color) }
    }

    private fun validate(response: RoomTitleColor, roomId: String): RoomTitleColor {
        require(response.roomId.equals(roomId, ignoreCase = true))
        require(response.color == null || normalizeTitleColor(response.color) != null)
        return response.copy(color = normalizeTitleColor(response.color))
    }
}

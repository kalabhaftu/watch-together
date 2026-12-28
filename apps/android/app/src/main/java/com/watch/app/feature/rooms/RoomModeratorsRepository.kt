package com.watch.app.feature.rooms

import com.watch.app.core.network.WatchHttpClient
import com.watch.app.core.contracts.MAX_ROOM_CAPACITY
import kotlinx.serialization.Serializable
import kotlinx.serialization.encodeToString
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.RequestBody.Companion.toRequestBody

@Serializable
internal data class RoomModeratorMember(
    val userId: String, val username: String, val displayName: String, val isModerator: Boolean,
)

@Serializable
internal data class RoomModerators(
    val canManage: Boolean, val isModerator: Boolean, val members: List<RoomModeratorMember>,
)

@Serializable
private data class UpdateRoomModerator(val enabled: Boolean)

/** The server checks membership and the owner's authority on every mutation. */
internal class RoomModeratorsRepository(private val http: WatchHttpClient) {
    private val idPattern = Regex("^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}$")

    private fun path(roomId: String, userId: String? = null): String {
        require(idPattern.matches(roomId) && (userId == null || idPattern.matches(userId))) { "Invalid room or member." }
        return "/rooms/${roomId.lowercase()}/moderators" + (userId?.let { "/${it.lowercase()}" } ?: "")
    }

    private fun validate(value: RoomModerators): RoomModerators {
        require(value.members.size <= MAX_ROOM_CAPACITY && (value.canManage || value.isModerator || value.members.isEmpty()) &&
            value.members.map { it.userId.lowercase() }.distinct().size == value.members.size &&
            value.members.all { idPattern.matches(it.userId) && it.username.length in 1..64 &&
                it.displayName.length in 1..120 }) { "Invalid room moderation response." }
        return value
    }

    suspend fun get(roomId: String): RoomModerators = validate(http.get(path(roomId)))

    suspend fun update(roomId: String, userId: String, enabled: Boolean): RoomModerators {
        val body = http.json.encodeToString(UpdateRoomModerator(enabled)).toRequestBody("application/json".toMediaType())
        val origin = http.serverConfig.browserOrigin()
        val result = http.executeRaw("PUT", path(roomId, userId), body, mapOf("Origin" to origin)) { response ->
            if (!response.isSuccessful) throw http.toApiException(response)
            http.json.decodeFromString<RoomModerators>(response.body?.string() ?: error("Empty moderation response."))
        }
        return validate(result)
    }
}

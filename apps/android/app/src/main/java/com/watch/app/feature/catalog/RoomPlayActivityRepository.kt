package com.watch.app.feature.catalog

import com.watch.app.core.network.WatchHttpClient
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

@Serializable
internal data class PlayActivityPlayer(val id: String, val name: String)

@Serializable
internal data class PlayActivitySession(
    val id: String, val kind: String, val revision: Int, val hostId: String, val viewerId: String,
    val players: List<PlayActivityPlayer>, val status: String, val state: JsonObject? = null,
)

@Serializable
internal data class PlayActivityResponse(val session: PlayActivitySession? = null)

@Serializable
private data class CreatePlayActivity(val kind: String)

@Serializable
private data class PlayActivityCommandRequest(val expectedRevision: Int, val command: JsonObject)

internal class RoomPlayActivityRepository(private val http: WatchHttpClient, roomId: String) {
    private val path = "/rooms/$roomId/activities"
    suspend fun current(): PlayActivitySession? = http.get<PlayActivityResponse>("$path/current").session
    suspend fun create(kind: String): PlayActivitySession? =
        http.postJson<CreatePlayActivity, PlayActivityResponse>(path, CreatePlayActivity(kind)).session
    suspend fun command(session: PlayActivitySession, command: JsonObject): PlayActivitySession? =
        http.postJson<PlayActivityCommandRequest, PlayActivityResponse>(
            "$path/${session.id}/commands", PlayActivityCommandRequest(session.revision, command),
        ).session
}

internal fun activityCommand(type: String, fields: kotlinx.serialization.json.JsonObjectBuilder.() -> Unit = {}): JsonObject =
    buildJsonObject { put("type", type); fields() }

internal fun JsonObject.text(key: String): String? =
    (this[key] as? kotlinx.serialization.json.JsonPrimitive)?.content?.takeUnless { it == "null" }

internal fun JsonObject.number(key: String): Float? = text(key)?.toFloatOrNull()?.takeIf { it.isFinite() }

internal fun JsonObject.objects(key: String): List<JsonObject> =
    (this[key] as? kotlinx.serialization.json.JsonArray)?.mapNotNull { it as? JsonObject }.orEmpty()

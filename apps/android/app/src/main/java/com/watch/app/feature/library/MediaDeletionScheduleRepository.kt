package com.watch.app.feature.library

import com.watch.app.core.network.ApiException
import com.watch.app.core.network.WatchHttpClient
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import java.time.Instant
import java.time.format.DateTimeFormatterBuilder

internal class MediaDeletionScheduleRepository(private val http: WatchHttpClient) {
    suspend fun update(assetId: String, deleteAt: Instant?): String? {
        val timestamp = deleteAt?.let { canonical.format(it) }
        val body = buildJsonObject {
            if (timestamp == null) put("deleteAt", JsonNull) else put("deleteAt", JsonPrimitive(timestamp))
        }
        val response = http.putJson<JsonObject, JsonObject>("/media-library/$assetId/deletion-schedule", body)
        val value = response["deleteAt"]
        val actual = when (value) {
            JsonNull -> null
            is JsonPrimitive -> value.takeIf { it.isString }?.content
                ?: throw ApiException(502, "invalid_response", "The deletion schedule could not be confirmed.")
            else -> throw ApiException(502, "invalid_response", "The deletion schedule could not be confirmed.")
        }
        if (response.keys != setOf("deleteAt") || actual != timestamp) {
            throw ApiException(502, "invalid_response", "The deletion schedule could not be confirmed.")
        }
        return actual
    }

    private companion object {
        val canonical = DateTimeFormatterBuilder().appendInstant(3).toFormatter()
    }
}

package com.watch.app.feature.player

import com.watch.app.core.contracts.PlaybackResponse
import com.watch.app.core.network.ApiException
import com.watch.app.core.network.WatchHttpClient
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.encodeToJsonElement
import kotlinx.serialization.json.jsonObject
import java.io.IOException
import java.util.UUID

/** A lost response can be retried once with the same server-side request ID. */
internal suspend inline fun <reified T> WatchHttpClient.sendPlaybackCommand(path: String, command: T): PlaybackResponse {
    val fields = json.encodeToJsonElement(command).jsonObject
    val body = JsonObject(fields + ("requestId" to JsonPrimitive(UUID.randomUUID().toString())))
    return try {
        postJson(path, body)
    } catch (e: IOException) {
        if (e is ApiException && e.status != null && e.status !in setOf(502, 503, 504)) throw e
        postJson(path, body)
    }
}

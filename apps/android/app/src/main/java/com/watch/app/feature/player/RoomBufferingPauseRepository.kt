package com.watch.app.feature.player

import com.watch.app.core.network.WatchHttpClient
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull

internal data class RoomBufferingPausePolicy(val enabled: Boolean, val canManage: Boolean)

@Serializable
private data class BufferingPauseSetting(val enabled: Boolean)

@Serializable
private data class BufferingPauseReport(val expectedRevision: Int)

/** Shares the current policy between room settings and the foreground player. */
internal class RoomBufferingPauseRepository(private val http: WatchHttpClient, roomId: String) {
    private val path = "/rooms/$roomId/playback-buffering"
    private val mutex = Mutex()
    private val mutablePolicy = MutableStateFlow<RoomBufferingPausePolicy?>(null)
    val policy = mutablePolicy.asStateFlow()

    suspend fun refresh(): RoomBufferingPausePolicy = mutex.withLock {
        try {
            readPolicy(http.get(path)).also { mutablePolicy.value = it }
        } catch (cancelled: CancellationException) {
            throw cancelled
        } catch (error: Exception) {
            mutablePolicy.value = null
            throw error
        }
    }

    suspend fun update(enabled: Boolean): RoomBufferingPausePolicy = mutex.withLock {
        readPolicy(http.putJson(path, BufferingPauseSetting(enabled))).also { mutablePolicy.value = it }
    }

    suspend fun report(revision: Int): Boolean {
        require(revision in 1..2_147_483_646)
        val response = http.postJson<BufferingPauseReport, JsonObject>("$path/report", BufferingPauseReport(revision))
        require(response.keys == setOf("paused")) { "Invalid buffering response." }
        return response.boolean("paused")
    }
}

private fun readPolicy(value: JsonObject): RoomBufferingPausePolicy {
    require(value.keys == setOf("enabled", "canManage")) { "Invalid buffering policy." }
    return RoomBufferingPausePolicy(value.boolean("enabled"), value.boolean("canManage"))
}

private fun JsonObject.boolean(key: String): Boolean {
    val value = this[key] as? JsonPrimitive
    return value?.takeUnless { it.isString }?.booleanOrNull ?: error("Invalid buffering response.")
}

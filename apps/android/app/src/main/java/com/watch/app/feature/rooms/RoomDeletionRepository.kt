package com.watch.app.feature.rooms

import com.watch.app.core.network.WatchHttpClient
import kotlinx.coroutines.CancellationException
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.RequestBody.Companion.toRequestBody

enum class RoomDeletionResult { DELETED, DENIED, UNAVAILABLE, UNCERTAIN }

/** Sends the owner's explicit confirmation. Only a 204 confirms deletion. */
class RoomDeletionRepository(private val http: WatchHttpClient) {
    suspend fun delete(roomId: String, confirmation: String): RoomDeletionResult {
        require(UUID_PATTERN.matches(roomId) && confirmation == "DELETE")
        val body = """{"confirmation":"DELETE"}""".toRequestBody("application/json".toMediaType())
        return try {
            http.executeRaw("DELETE", "/rooms/$roomId", body) { response ->
                when (response.code) {
                    204 -> RoomDeletionResult.DELETED
                    400, 401, 403, 413, 415, 429 -> RoomDeletionResult.DENIED
                    404 -> RoomDeletionResult.UNAVAILABLE
                    else -> RoomDeletionResult.UNCERTAIN
                }
            }
        } catch (e: CancellationException) {
            throw e
        } catch (_: Exception) {
            RoomDeletionResult.UNCERTAIN
        }
    }

    private companion object {
        val UUID_PATTERN = Regex("[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}")
    }
}

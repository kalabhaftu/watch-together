package com.watch.app.feature.rooms

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import com.watch.app.core.network.WatchHttpClient
import kotlinx.serialization.Serializable
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.RequestBody.Companion.toRequestBody
import java.io.ByteArrayOutputStream

internal const val MAX_ROOM_COVER_BYTES = 524_288
internal const val MAX_ROOM_COVER_DIMENSION = 1024

@Serializable
internal data class RoomCoverSettings(val hasCover: Boolean, val canManage: Boolean, val revision: Long?)

internal class RoomCoverRepository(private val http: WatchHttpClient) {
    private fun path(roomId: String): String {
        require(Regex("^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}$").matches(roomId)) {
            "Invalid room identifier."
        }
        return "/rooms/${roomId.lowercase()}/cover"
    }

    private fun validate(settings: RoomCoverSettings): RoomCoverSettings {
        require(settings.hasCover == (settings.revision != null) && (settings.revision == null || settings.revision > 0)) {
            "Invalid room cover settings."
        }
        return settings
    }

    suspend fun settings(roomId: String) = validate(http.get(path(roomId) + "/settings"))

    suspend fun image(roomId: String, guest: Boolean = false): Bitmap {
        val memberPath = path(roomId)
        val imagePath = if (guest) "/room-guest/${roomId.lowercase()}/cover" else memberPath
        return http.executeRaw("GET", imagePath, null) { response ->
            if (!response.isSuccessful) throw http.toApiException(response)
            require(response.header("Content-Type")?.substringBefore(';') == "image/png") { "Invalid room cover image." }
            val bytes = response.body?.byteStream()?.use { input ->
                val output = ByteArrayOutputStream()
                val buffer = ByteArray(8192)
                while (true) {
                    val count = input.read(buffer)
                    if (count < 0) break
                    require(output.size() + count <= MAX_ROOM_COVER_BYTES) { "Room cover is too large." }
                    output.write(buffer, 0, count)
                }
                output.toByteArray()
            } ?: error("Empty room cover.")
            val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
            BitmapFactory.decodeByteArray(bytes, 0, bytes.size, bounds)
            require(bounds.outWidth in 1..MAX_ROOM_COVER_DIMENSION && bounds.outHeight in 1..MAX_ROOM_COVER_DIMENSION) {
                "Invalid room cover dimensions."
            }
            BitmapFactory.decodeByteArray(bytes, 0, bytes.size) ?: error("Invalid room cover image.")
        }
    }

    suspend fun save(roomId: String, png: ByteArray): RoomCoverSettings {
        require(png.size in 1..MAX_ROOM_COVER_BYTES)
        return mutate("PUT", roomId, png.toRequestBody("application/octet-stream".toMediaType()))
    }

    suspend fun remove(roomId: String) = mutate("DELETE", roomId, null)

    private suspend fun mutate(method: String, roomId: String, body: okhttp3.RequestBody?): RoomCoverSettings {
        val origin = http.serverConfig.browserOrigin()
        return http.executeRaw(method, path(roomId), body, mapOf("Origin" to origin)) { response ->
            if (!response.isSuccessful) throw http.toApiException(response)
            validate(http.json.decodeFromString<RoomCoverSettings>(response.body?.string() ?: error("Empty cover response.")))
        }
    }
}

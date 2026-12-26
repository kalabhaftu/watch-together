package com.watch.app.feature.rooms

import com.watch.app.BuildConfig
import com.watch.app.core.network.ServerConfigStore
import com.watch.app.core.network.WatchHttpClient
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import okhttp3.HttpUrl
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull

private val ROOM_SLUG_PATTERN = Regex("[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*")
private val ROOM_SLUG_PATH = Regex("/r/([A-Za-z0-9-]+)/?")
private val ROOM_SLUG_UUID = Regex("[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}")

fun normalizeRoomSlug(raw: String): String? {
    val slug = raw.trim()
    return slug.takeIf { it.length in 3..48 && ROOM_SLUG_PATTERN.matches(it) }?.lowercase()
}

/** Parses only the path. The repository separately checks the link origin. */
fun parseRoomSlugPath(path: String): String? =
    ROOM_SLUG_PATH.matchEntire(path)?.groupValues?.get(1)?.let(::normalizeRoomSlug)

/** Authenticated private member links never grant room membership. */
class RoomSlugRepository(private val http: WatchHttpClient) {
    suspend fun get(roomId: String): String? {
        require(ROOM_SLUG_UUID.matches(roomId)) { "Invalid room identifier." }
        return readSlug(http.get("/rooms/$roomId/slug"))
    }

    suspend fun update(roomId: String, slug: String?): String? {
        require(ROOM_SLUG_UUID.matches(roomId)) { "Invalid room identifier." }
        val normalized = slug?.let { requireNotNull(normalizeRoomSlug(it)) { "Invalid room link name." } }
        val body = buildJsonObject { put("slug", normalized?.let(::JsonPrimitive) ?: JsonNull) }
        val response: JsonObject = http.patchJson("/rooms/$roomId/slug", body)
        return readSlug(response).also { check(it == normalized) { "Invalid room link response." } }
    }

    suspend fun resolve(slug: String, linkOrigin: String): String {
        val normalized = requireNotNull(normalizeRoomSlug(slug)) { "Invalid room link name." }
        val expected = webOrigin()
        val supplied = parseOrigin(linkOrigin)
        require(supplied != null && supplied == expected) { "This link belongs to a different Watch server." }
        val response: JsonObject = http.get("/room-slugs/$normalized")
        val id = response["roomId"] as? JsonPrimitive
        check(response.keys == setOf("roomId") && id?.isString == true && ROOM_SLUG_UUID.matches(id.content)) {
            "Invalid room link response."
        }
        return id.content.lowercase()
    }

    fun memberLink(slug: String): String {
        val normalized = requireNotNull(normalizeRoomSlug(slug)) { "Invalid room link name." }
        return "${webOrigin()}/r/$normalized"
    }

    private fun webOrigin(): String {
        val configured = ServerConfigStore.normalizeApiOrigin(BuildConfig.WEB_ORIGIN)
        val origin = configured ?: if (BuildConfig.DEBUG && BuildConfig.DEFAULT_API_ORIGIN.startsWith("http://10.0.2.2:")) {
            "http://10.0.2.2:3000"
        } else null
        check(origin != null && (BuildConfig.DEBUG || origin.startsWith("https://"))) {
            "Configure the public Web origin to use private room links."
        }
        return origin
    }

    private fun parseOrigin(raw: String): String? {
        val url: HttpUrl = raw.toHttpUrlOrNull() ?: return null
        if (url.username.isNotEmpty() || url.password.isNotEmpty() || url.encodedPath != "/" ||
            url.query != null || url.fragment != null) return null
        return ServerConfigStore.normalizeApiOrigin(raw)
    }

    private fun readSlug(response: JsonObject): String? {
        check(response.keys == setOf("slug")) { "Invalid room link response." }
        val value = response["slug"]
        if (value == JsonNull) return null
        val primitive = value as? JsonPrimitive
        check(primitive?.isString == true) { "Invalid room link response." }
        return checkNotNull(normalizeRoomSlug(primitive.content)) { "Invalid room link response." }
    }
}

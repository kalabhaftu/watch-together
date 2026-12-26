package com.watch.app.feature.rooms

import com.watch.app.BuildConfig
import com.watch.app.core.contracts.RoomWatchlistItem
import com.watch.app.core.network.WatchHttpClient
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.intOrNull
import java.net.URI
import java.time.Instant

const val MAX_ROOM_MEDIA_PICKS = 30

data class RoomMediaPick(
    val id: String,
    val roomId: String,
    val sourceUrl: String,
    val title: String,
    val addedByUserId: String,
    val addedAt: String,
)

data class RoomMediaPicks(val items: List<RoomMediaPick>, val revision: Int, val canManage: Boolean)

@Serializable
private data class RoomMediaPicksUpdate(val itemIds: List<String>, val expectedRevision: Int)

/** Authenticated room picks. The server determines management rights and revisions. */
class RoomMediaPicksRepository(private val http: WatchHttpClient) {
    suspend fun load(roomId: String): RoomMediaPicks = read(http.get(path(roomId)), roomId)

    suspend fun update(roomId: String, itemIds: List<String>, expectedRevision: Int): RoomMediaPicks {
        val ids = itemIds.map { it.lowercase() }
        require(ids.size <= MAX_ROOM_MEDIA_PICKS && ids.distinct().size == ids.size && ids.all(UUID_PATTERN::matches))
        require(expectedRevision >= 0)
        val response: JsonObject = http.putJson(path(roomId), RoomMediaPicksUpdate(ids, expectedRevision))
        return read(response, roomId).also {
            check(it.canManage && it.items.map(RoomMediaPick::id) == ids && it.revision > expectedRevision) {
                "The server returned unexpected room picks."
            }
        }
    }

    private fun path(roomId: String): String {
        require(UUID_PATTERN.matches(roomId)) { "Invalid room identifier." }
        return "/rooms/$roomId/media-picks"
    }

    private fun read(value: JsonObject, roomId: String): RoomMediaPicks {
        fun invalid(): Nothing = throw IllegalStateException("The server returned unexpected room picks.")
        fun string(raw: Any?): String = (raw as? JsonPrimitive)?.takeIf { it.isString }?.content ?: invalid()
        if (value.keys != setOf("items", "revision", "canManage")) invalid()
        val revisionValue = value["revision"] as? JsonPrimitive ?: invalid()
        val revision = revisionValue.intOrNull?.takeIf { !revisionValue.isString && it >= 0 } ?: invalid()
        val manageValue = value["canManage"] as? JsonPrimitive ?: invalid()
        val canManage = manageValue.booleanOrNull?.takeIf { !manageValue.isString } ?: invalid()
        val rows = value["items"] as? JsonArray ?: invalid()
        if (rows.size > MAX_ROOM_MEDIA_PICKS) invalid()
        val seen = mutableSetOf<String>()
        val items = rows.map { raw ->
            val row = raw as? JsonObject ?: invalid()
            if (row.keys != setOf("id", "roomId", "sourceUrl", "title", "addedByUserId", "addedAt")) invalid()
            val id = string(row["id"]).lowercase()
            val room = string(row["roomId"]).lowercase()
            val author = string(row["addedByUserId"]).lowercase()
            val url = string(row["sourceUrl"])
            val title = string(row["title"])
            val addedAt = string(row["addedAt"])
            if (!UUID_PATTERN.matches(id) || !seen.add(id) || !room.equals(roomId, true) ||
                !UUID_PATTERN.matches(author) || !validMediaUrl(url) || !validTitle(title) ||
                addedAt.length > 40 || runCatching { Instant.parse(addedAt) }.isFailure) invalid()
            RoomMediaPick(id, room, url, title, author, addedAt)
        }
        return RoomMediaPicks(items, revision, canManage)
    }

    companion object {
        private val UUID_PATTERN = Regex("[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}")

        private fun validTitle(title: String): Boolean = title.isNotEmpty() && title == title.trim() &&
            title.codePointCount(0, title.length) <= 120 && title.toByteArray().size <= 480 &&
            title.none { it.code < 32 || it.code in 127..159 }

        private fun validMediaUrl(value: String): Boolean {
            if (value.length > 2048 || value.any { it.code < 32 || it.code in 127..159 }) return false
            val uri = runCatching { URI(value) }.getOrNull() ?: return false
            val host = uri.host?.lowercase()?.removePrefix("[")?.removeSuffix("]") ?: return false
            return uri.rawUserInfo == null && (uri.scheme.equals("https", true) ||
                (BuildConfig.DEBUG && uri.scheme.equals("http", true) && host in setOf("localhost", "127.0.0.1", "::1")))
        }
    }
}

internal fun RoomWatchlistItem.asMediaPick() = RoomMediaPick(id.lowercase(), roomId.lowercase(), sourceUrl, title, addedByUserId, addedAt)

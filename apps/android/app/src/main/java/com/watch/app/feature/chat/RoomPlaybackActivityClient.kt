package com.watch.app.feature.chat

import com.watch.app.core.network.WatchHttpClient
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.longOrNull
import java.time.Instant
import java.time.format.DateTimeParseException

enum class RoomPlaybackActivityKind(val wireName: String, val label: String) {
    SOURCE_CHANGED("source_changed", "Playback source changed"),
    PLAYED("played", "Playback started"),
    PAUSED("paused", "Playback paused"),
    SEEKED("seeked", "Playback position changed"),
    RATE_CHANGED("rate_changed", "Playback speed changed"),
    QUEUE_ADDED("queue_added", "Item added to the queue"),
    QUEUE_REMOVED("queue_removed", "Item removed from the queue"),
    QUEUE_MOVED("queue_moved", "Queue order changed"),
    QUEUE_SELECTED("queue_selected", "Queue item selected"),
}

data class RoomPlaybackActivityEvent(
    val id: String,
    val kind: RoomPlaybackActivityKind,
    val positionMs: Long?,
    val createdAt: String,
    val createdAtMs: Long,
)

data class RoomPlaybackActivityPage(val events: List<RoomPlaybackActivityEvent>, val nextCursor: String?)

/** Loads member-authorized playback activity from the Watch API. */
class RoomPlaybackActivityClient(private val http: WatchHttpClient) {
    suspend fun load(roomId: String, before: String? = null): RoomPlaybackActivityPage {
        require(UUID_PATTERN.matches(roomId)) { "Invalid room identifier." }
        require(before == null || CURSOR_PATTERN.matches(before)) { "Invalid activity cursor." }
        val query = "?limit=$PAGE_SIZE" + (before?.let { "&before=$it" } ?: "")
        val response: JsonObject = http.get("/rooms/$roomId/playback-activity$query")
        val page = readPage(response)
        check(before == null || page.nextCursor != before) { "Invalid activity cursor response." }
        return page
    }

    private fun readPage(response: JsonObject): RoomPlaybackActivityPage {
        fun invalid(): Nothing = throw IllegalStateException("The server returned invalid playback activity.")
        fun string(value: Any?): String = (value as? JsonPrimitive)?.takeIf { it.isString }?.content ?: invalid()
        if (response.keys != setOf("events", "nextCursor")) invalid()
        val rawEvents = response["events"] as? JsonArray ?: invalid()
        if (rawEvents.size > PAGE_SIZE) invalid()
        val cursor = if (response["nextCursor"] == JsonNull) null else string(response["nextCursor"])
        if (cursor != null && !CURSOR_PATTERN.matches(cursor)) invalid()
        val ids = mutableSetOf<String>()
        val events = rawEvents.map { raw ->
            val item = raw as? JsonObject ?: invalid()
            if (item.keys != setOf("id", "kind", "positionMs", "createdAt")) invalid()
            val id = string(item["id"]).lowercase()
            if (!UUID_PATTERN.matches(id) || !ids.add(id)) invalid()
            val kindName = string(item["kind"])
            val kind = RoomPlaybackActivityKind.entries.firstOrNull { it.wireName == kindName } ?: invalid()
            val position = if (item["positionMs"] == JsonNull) null else {
                val number = item["positionMs"] as? JsonPrimitive ?: invalid()
                if (number.isString) invalid()
                (number.longOrNull ?: invalid()).also { if (it !in 0L..604_800_000L) invalid() }
            }
            val createdAt = string(item["createdAt"])
            if (createdAt.length > 40) invalid()
            val time = try {
                Instant.parse(createdAt).toEpochMilli()
            } catch (_: DateTimeParseException) {
                invalid()
            } catch (_: ArithmeticException) {
                invalid()
            }
            RoomPlaybackActivityEvent(id, kind, position, createdAt, time)
        }
        return RoomPlaybackActivityPage(events, cursor)
    }

    private companion object {
        val UUID_PATTERN = Regex("[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}")
        val CURSOR_PATTERN = Regex("[A-Za-z0-9_-]{1,256}")
        const val PAGE_SIZE = 30
    }
}

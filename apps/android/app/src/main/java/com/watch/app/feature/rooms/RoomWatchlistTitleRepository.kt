package com.watch.app.feature.rooms

import com.watch.app.core.contracts.RoomWatchlistItem
import com.watch.app.core.network.WatchHttpClient
import kotlinx.serialization.Serializable

@Serializable private data class WatchlistTitlePatch(val title: String)
@Serializable private data class WatchlistTitleResponse(val item: RoomWatchlistItem)

internal fun validWatchlistTitle(value: String): String? {
    val title = value.trim()
    if (title.isEmpty() || title.codePointCount(0, title.length) > 120 || title.toByteArray(Charsets.UTF_8).size > 480 ||
        title.any { it.code in 0..31 || it.code in 127..159 }) return null
    return title
}

internal class RoomWatchlistTitleRepository(private val http: WatchHttpClient) {
    suspend fun update(roomId: String, itemId: String, title: String): RoomWatchlistItem {
        val normalized = requireNotNull(validWatchlistTitle(title)) { "Enter a plain-text title up to 120 characters." }
        require(UUID.matches(roomId) && UUID.matches(itemId)) { "Invalid watchlist identifier." }
        val response: WatchlistTitleResponse = http.patchJson("/rooms/$roomId/watchlist/$itemId", WatchlistTitlePatch(normalized))
        val item = response.item
        check(item.id.equals(itemId, true) && item.roomId.equals(roomId, true) && item.title == normalized) {
            "The watchlist update could not be confirmed. Refresh before retrying."
        }
        return item
    }

    private companion object {
        val UUID = Regex("[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}")
    }
}

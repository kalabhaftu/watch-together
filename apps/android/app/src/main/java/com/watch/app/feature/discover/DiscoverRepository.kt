package com.watch.app.feature.discover

import com.watch.app.core.contracts.AddWatchlistItemRequest
import com.watch.app.core.contracts.DiscoveryDetailResponse
import com.watch.app.core.contracts.DiscoveryGenresResponse
import com.watch.app.core.contracts.DiscoveryPageResponse
import com.watch.app.core.contracts.PersonalWatchlistItem
import com.watch.app.core.contracts.RoomListResponse
import com.watch.app.core.contracts.RoomSummary
import com.watch.app.core.contracts.RoomWatchlistItem
import com.watch.app.core.network.WatchHttpClient
import com.watch.app.feature.library.mutateWatchlist
import kotlinx.serialization.Serializable
import java.net.URLEncoder

@Serializable
private data class SavedPersonalWatchlistItemResponse(val item: PersonalWatchlistItem)

@Serializable
private data class SavedRoomWatchlistItemResponse(val item: RoomWatchlistItem)
class DiscoverRepository(private val http: WatchHttpClient) {
    internal val refreshCache = DiscoveryRefreshCache()

    suspend fun trending(page: Int, window: String): DiscoveryPageResponse =
        http.get("/discovery/trending?page=$page&window=$window")

    suspend fun search(query: String, mediaType: String, page: Int): DiscoveryPageResponse {
        val encoded = URLEncoder.encode(query, "UTF-8")
        return http.get("/discovery/search?query=$encoded&mediaType=$mediaType&page=$page")
    }

    suspend fun genres(mediaType: String): DiscoveryGenresResponse =
        http.get("/discovery/genres?mediaType=$mediaType")

    suspend fun browseByGenre(mediaType: String, genreId: Int, page: Int): DiscoveryPageResponse =
        http.get("/discovery/browse?mediaType=$mediaType&genreId=$genreId&page=$page")

    suspend fun detail(mediaType: String, id: Int): DiscoveryDetailResponse =
        http.get("/discovery/$mediaType/$id")

    suspend fun saveToPersonalWatchlist(title: String, catalogUrl: String) {
        mutateWatchlist { http.postJson<AddWatchlistItemRequest, SavedPersonalWatchlistItemResponse>(
            "/watchlist",
            AddWatchlistItemRequest(sourceUrl = catalogUrl, title = title),
        ) }
    }

    suspend fun listMyRooms(): List<RoomSummary> = http.get<RoomListResponse>("/rooms").rooms

    suspend fun saveToRoomWatchlist(roomId: String, title: String, catalogUrl: String) {
        mutateWatchlist { http.postJson<AddWatchlistItemRequest, SavedRoomWatchlistItemResponse>(
            "/rooms/$roomId/watchlist",
            AddWatchlistItemRequest(sourceUrl = catalogUrl, title = title),
        ) }
    }
}

package com.watch.app.feature.discover

import com.watch.app.core.contracts.DiscoveryGenre
import com.watch.app.core.contracts.DiscoveryPageResponse

internal data class DiscoveryViewKey(
    val mode: String,
    val query: String,
    val filter: String,
    val window: String,
    val page: Int,
    val genreType: String,
    val genreId: Int?,
)

/** Retains the last successful viewer-scoped results while each visit refreshes them. */
internal class DiscoveryRefreshCache {
    private val genres = mutableMapOf<String, List<DiscoveryGenre>>()
    private var viewer: String? = null
    private val entries = LinkedHashMap<DiscoveryViewKey, DiscoveryPageResponse>()

    @Synchronized
    fun read(viewerId: String, key: DiscoveryViewKey): DiscoveryPageResponse? {
        if (viewer != viewerId) {
            entries.clear()
            genres.clear()
            viewer = viewerId
        }
        return entries[key]
    }

    @Synchronized
    fun write(viewerId: String, key: DiscoveryViewKey, page: DiscoveryPageResponse) {
        if (viewer != viewerId || !page.available) return
        entries.remove(key)
        entries[key] = page
        if (entries.size > 80) entries.remove(entries.keys.first())
    }

    @Synchronized
    fun readGenres(viewerId: String, type: String): List<DiscoveryGenre>? {
        if (viewer != viewerId) return null
        return genres[type]
    }

    @Synchronized
    fun writeGenres(viewerId: String, type: String, values: List<DiscoveryGenre>) {
        if (viewer == viewerId) genres[type] = values.toList()
    }

    @Synchronized
    fun clear(viewerId: String) {
        if (viewer == viewerId) {
            entries.clear()
            genres.clear()
        }
    }
}

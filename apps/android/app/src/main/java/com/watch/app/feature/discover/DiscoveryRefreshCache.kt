package com.watch.app.feature.discover

import android.os.SystemClock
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

/** In-memory results are scoped to the current viewer and refreshed after every visit. */
internal class DiscoveryRefreshCache {
    private data class Entry(val page: DiscoveryPageResponse, val savedAt: Long)
    private data class GenresEntry(val genres: List<DiscoveryGenre>, val savedAt: Long)
    private val genres = mutableMapOf<String, GenresEntry>()
    private var viewer: String? = null
    private val entries = LinkedHashMap<DiscoveryViewKey, Entry>()

    @Synchronized
    fun read(viewerId: String, key: DiscoveryViewKey): DiscoveryPageResponse? {
        if (viewer != viewerId) {
            entries.clear()
            genres.clear()
            viewer = viewerId
        }
        val entry = entries[key] ?: return null
        if (SystemClock.elapsedRealtime() - entry.savedAt > 120_000L) {
            entries.remove(key)
            return null
        }
        return entry.page
    }

    @Synchronized
    fun write(viewerId: String, key: DiscoveryViewKey, page: DiscoveryPageResponse) {
        if (viewer != viewerId || !page.available) return
        entries.remove(key)
        entries[key] = Entry(page, SystemClock.elapsedRealtime())
        if (entries.size > 80) entries.remove(entries.keys.first())
    }

    @Synchronized
    fun readGenres(viewerId: String, type: String): List<DiscoveryGenre>? {
        if (viewer != viewerId) return null
        val entry = genres[type] ?: return null
        if (SystemClock.elapsedRealtime() - entry.savedAt > 120_000L) {
            genres.remove(type)
            return null
        }
        return entry.genres
    }

    @Synchronized
    fun writeGenres(viewerId: String, type: String, values: List<DiscoveryGenre>) {
        if (viewer == viewerId) genres[type] = GenresEntry(values, SystemClock.elapsedRealtime())
    }

    @Synchronized
    fun clear(viewerId: String) {
        if (viewer == viewerId) {
            entries.clear()
            genres.clear()
        }
    }
}

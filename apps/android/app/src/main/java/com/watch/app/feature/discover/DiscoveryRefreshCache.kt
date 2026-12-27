package com.watch.app.feature.discover

import android.os.SystemClock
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
    private var viewer: String? = null
    private val entries = LinkedHashMap<DiscoveryViewKey, Entry>()

    @Synchronized
    fun read(viewerId: String, key: DiscoveryViewKey): DiscoveryPageResponse? {
        if (viewer != viewerId) {
            entries.clear()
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
    fun clear(viewerId: String) {
        if (viewer == viewerId) entries.clear()
    }
}

package com.watch.app.feature.shell

import android.os.SystemClock
import androidx.compose.runtime.staticCompositionLocalOf

/** Keys are shared by a screen and its refresh handler. Values stay in memory. */
internal class TabDataKey<T : Any>

internal class WatchTabDataCache {
    private data class Entry(val value: Any, val savedAt: Long)
    private val entries = LinkedHashMap<TabDataKey<*>, Entry>()

    @Synchronized
    @Suppress("UNCHECKED_CAST")
    fun <T : Any> read(key: TabDataKey<T>): T? {
        val entry = entries[key] ?: return null
        if (SystemClock.elapsedRealtime() - entry.savedAt > 120_000L) {
            entries.remove(key)
            return null
        }
        return entry.value as T
    }

    @Synchronized
    fun <T : Any> write(key: TabDataKey<T>, value: T) {
        entries.remove(key)
        entries[key] = Entry(value, SystemClock.elapsedRealtime())
        if (entries.size > 24) entries.remove(entries.keys.first())
    }

    @Synchronized
    fun remove(key: TabDataKey<*>) { entries.remove(key) }
}

internal val LocalWatchTabDataCache = staticCompositionLocalOf<WatchTabDataCache> {
    error("Tab cache is available only inside the signed-in app.")
}

internal fun WatchRoute.tabStateKey(): String? = when (this) {
    WatchRoute.Home -> "home"
    WatchRoute.Discover -> "discover"
    is WatchRoute.Rooms -> "rooms"
    WatchRoute.Friends -> "friends"
    is WatchRoute.Messages -> "messages"
    WatchRoute.Notifications -> "notifications"
    WatchRoute.MediaLibrary -> "library"
    WatchRoute.Watchlist -> "watchlist"
    WatchRoute.WatchHistory -> "history"
    else -> null
}

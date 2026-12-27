package com.watch.app.feature.rooms

import android.os.SystemClock
import com.watch.app.core.contracts.RoomSummary

/** Short-lived, account-scoped room lists. Nothing is persisted to disk. */
internal object RoomListRefreshCache {
    private const val MAX_AGE_MS = 120_000L
    private const val MAX_ACCOUNTS = 8
    private data class Entry(val rooms: List<RoomSummary>, val savedAt: Long)
    private val entries = LinkedHashMap<String, Entry>()

    @Synchronized
    fun read(viewerId: String): List<RoomSummary>? {
        val entry = entries[viewerId] ?: return null
        if (SystemClock.elapsedRealtime() - entry.savedAt > MAX_AGE_MS) {
            entries.remove(viewerId)
            return null
        }
        return entry.rooms
    }

    @Synchronized
    fun write(viewerId: String, rooms: List<RoomSummary>) {
        entries.remove(viewerId)
        entries[viewerId] = Entry(rooms.toList(), SystemClock.elapsedRealtime())
        if (entries.size > MAX_ACCOUNTS) entries.remove(entries.keys.first())
    }

    @Synchronized
    fun clear(viewerId: String) {
        entries.remove(viewerId)
    }
}

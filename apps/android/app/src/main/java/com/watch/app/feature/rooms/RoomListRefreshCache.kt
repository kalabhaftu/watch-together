package com.watch.app.feature.rooms

import com.watch.app.core.contracts.RoomSummary

/** Retains the last successful room list while it revalidates. Nothing is persisted to disk. */
internal object RoomListRefreshCache {
    private const val MAX_ACCOUNTS = 8
    private val entries = LinkedHashMap<String, List<RoomSummary>>()

    @Synchronized
    fun read(viewerId: String): List<RoomSummary>? {
        return entries[viewerId]
    }

    @Synchronized
    fun write(viewerId: String, rooms: List<RoomSummary>) {
        entries.remove(viewerId)
        entries[viewerId] = rooms.toList()
        if (entries.size > MAX_ACCOUNTS) entries.remove(entries.keys.first())
    }

    @Synchronized
    fun clear(viewerId: String) {
        entries.remove(viewerId)
    }
}

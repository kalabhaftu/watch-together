package com.watch.app.feature.chat

import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import com.watch.app.core.contracts.RoomMessage
import com.watch.app.core.contracts.RoomMessagePageResponse
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock

/** Keeps loaded history while refreshing newer messages and reconciling edits or access changes. */
@Stable
internal class RoomChatHistory(private val roomId: String, private val repository: RoomChatRepository) {
    var messages by mutableStateOf<List<RoomMessage>>(emptyList())
        private set
    var olderCursor by mutableStateOf<String?>(null)
        private set
    var loaded by mutableStateOf(false)
        private set
    private var latestCursor: String? = null
    private val mutex = Mutex()

    private fun checked(page: RoomMessagePageResponse): RoomMessagePageResponse {
        require(page.latestCursor.isNotBlank() && page.messages.all { it.roomId.equals(roomId, true) })
        return page
    }

    private fun merge(incoming: List<RoomMessage>) {
        messages = (messages + incoming).associateBy { it.id.lowercase() }.values.sortedBy { it.sequence }
    }

    suspend fun refresh() = mutex.withLock {
        val start = latestCursor
        if (start == null) {
            val page = checked(repository.loadMessages(roomId))
            messages = page.messages.sortedBy { it.sequence }
            olderCursor = page.nextCursor
            latestCursor = page.latestCursor
            loaded = true
            return@withLock
        }
        var cursor: String = start
        do {
            val page = checked(repository.loadMessagesAfter(roomId, cursor))
            merge(page.messages)
            val next = page.nextCursor
            if (next != null) require(next != cursor) { "The chat cursor did not advance." }
            cursor = next ?: page.latestCursor
            latestCursor = cursor
        } while (next != null)

    }

    suspend fun reconcile() = mutex.withLock {
        // Recheck loaded messages so edits, deletions and visibility changes reach older pages too.
        for (ids in messages.map { it.id }.chunked(50)) {
            val page = checked(repository.loadKnownMessages(roomId, ids))
            val requested = ids.map { it.lowercase() }.toSet()
            require(page.messages.all { it.id.lowercase() in requested })
            val replacements = page.messages.associateBy { it.id.lowercase() }
            messages = messages.mapNotNull { message ->
                val id = message.id.lowercase()
                if (id in requested) replacements[id] else message
            }.sortedBy { it.sequence }
        }
    }

    suspend fun loadOlder() = mutex.withLock {
        val cursor = olderCursor ?: return@withLock
        val page = checked(repository.loadMessages(roomId, cursor))
        merge(page.messages)
        olderCursor = page.nextCursor
    }
}

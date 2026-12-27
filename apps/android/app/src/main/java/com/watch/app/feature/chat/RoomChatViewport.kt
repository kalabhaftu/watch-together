package com.watch.app.feature.chat

import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshotFlow
import androidx.compose.runtime.withFrameNanos
import com.watch.app.core.contracts.RoomMessage
import kotlinx.coroutines.flow.collect

/** Follows new messages only while the reader is at the bottom of the conversation. */
internal class RoomChatViewport(private val list: LazyListState) {
    var unreadCount by mutableIntStateOf(0)
        private set
    private var following = true
    private var jumping = false
    private var latestSequence: Long? = null

    fun onScroll(scrolling: Boolean, canScrollForward: Boolean) {
        if (jumping) return
        if (scrolling || !canScrollForward) {
            following = !canScrollForward
            if (following) unreadCount = 0
        }
    }

    fun followLatest() {
        following = true
        unreadCount = 0
    }

    suspend fun jumpToLatest() {
        followLatest()
        withFrameNanos { }
        val last = list.layoutInfo.totalItemsCount - 1
        if (last < 0 || !following) return
        jumping = true
        try {
            list.scrollToItem(last)
        } finally {
            jumping = false
        }
    }

    suspend fun onMessages(messages: List<RoomMessage>, accountId: String) {
        val latest = messages.maxOfOrNull { it.sequence } ?: return
        val previous = latestSequence
        if (previous != null && latest <= previous) return
        latestSequence = latest
        if (following) {
            jumpToLatest()
        } else if (previous != null) {
            unreadCount += messages.count { it.sequence > previous && it.deletedAt == null && !it.sender.userId.equals(accountId, true) }
        }
    }
}

@Composable
internal fun RoomChatViewportEffects(
    viewport: RoomChatViewport, accountId: String, messages: List<RoomMessage>, list: LazyListState,
) {
    LaunchedEffect(viewport, list) {
        snapshotFlow { list.isScrollInProgress to list.canScrollForward }
            .collect { (scrolling, canScrollForward) -> viewport.onScroll(scrolling, canScrollForward) }
    }
    LaunchedEffect(viewport, messages.lastOrNull()?.sequence) { viewport.onMessages(messages, accountId) }
}

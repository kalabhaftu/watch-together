package com.watch.app.feature.chat

import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import com.watch.app.core.contracts.MessageAttachment
import com.watch.app.core.contracts.RoomMessage

/** Keeps room chat history, position and drafts while switching tabs. */
internal class RoomChatSession(
    val history: RoomChatHistory,
    val list: LazyListState,
    val viewport: RoomChatViewport,
) {
    val draft = mutableStateOf("")
    val replyTarget = mutableStateOf<RoomMessage?>(null)
    val pendingAttachments = mutableStateOf<List<MessageAttachment>>(emptyList())
    val includePlaybackTime = mutableStateOf(false)
}

@Composable
internal fun rememberRoomChatSession(
    roomId: String, accountId: String, repository: RoomChatRepository,
): RoomChatSession {
    val list = rememberChatListState()
    return remember(roomId, accountId, repository, list) {
        RoomChatSession(RoomChatHistory(roomId, repository), list, RoomChatViewport(list))
    }
}

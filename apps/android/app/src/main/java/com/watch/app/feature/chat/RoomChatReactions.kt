package com.watch.app.feature.chat

import com.watch.app.core.contracts.ReactionCount

internal suspend fun loadRoomChatReactions(
    roomId: String,
    messageIds: List<String>,
    repository: RoomChatRepository,
): Map<String, List<ReactionCount>> {
    val result = mutableMapOf<String, List<ReactionCount>>()
    for (ids in messageIds.chunked(50)) {
        result.putAll(repository.listReactions(roomId, ids))
    }
    return result
}

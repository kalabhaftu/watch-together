package com.watch.app.feature.chat

import com.watch.app.core.contracts.RoomMember

/** Mirrors the room moderation hierarchy. The API authorizes every mutation independently. */
internal fun canDeleteRoomMessage(
    isOwn: Boolean,
    isOwner: Boolean,
    currentUserId: String,
    senderId: String,
    members: List<RoomMember>,
): Boolean {
    if (isOwn || isOwner) return true
    val actor = members.find { it.userId.equals(currentUserId, ignoreCase = true) } ?: return false
    val target = members.find { it.userId.equals(senderId, ignoreCase = true) } ?: return false
    return actor.role == "member" && actor.isModerator && target.role == "member" && !target.isModerator
}

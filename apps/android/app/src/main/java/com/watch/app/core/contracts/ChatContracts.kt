package com.watch.app.core.contracts

import kotlinx.serialization.Serializable

@Serializable
data class MessageAttachment(
    val id: String,
    val fileName: String,
    val mediaType: String,
    val sizeBytes: Long,
) {
    val isImage: Boolean
        get() = mediaType in setOf("image/png", "image/jpeg", "image/gif", "image/webp")
}

@Serializable
data class MessageSender(
    val userId: String,
    val username: String,
    val displayName: String,
)

@Serializable
data class MessageReplyPreview(
    val id: String,
    val sequence: Long,
    val senderDisplayName: String,
    val excerpt: String? = null,
    val attachmentCount: Int = 0,
)

@Serializable
data class RoomMessage(
    val id: String,
    val roomId: String,
    val sequence: Long,
    val sender: MessageSender,
    val content: String,
    val createdAt: String,
    val editedAt: String? = null,
    val deletedAt: String? = null,
    val replyTo: MessageReplyPreview? = null,
    val attachments: List<MessageAttachment> = emptyList(),
)

@Serializable
data class RoomMessageResponse(
    val message: RoomMessage,
)

@Serializable
data class RoomMessagePageResponse(
    val messages: List<RoomMessage>,
    val nextCursor: String? = null,
    val latestCursor: String = "",
)

@Serializable
data class RoomMessageCreateRequest(
    val content: String,
    val clientMessageId: String? = null,
    val expectedAccountId: String? = null,
    val replyToMessageId: String? = null,
    val attachmentIds: List<String>? = null,
    val includePlaybackTime: Boolean? = null,
)

@Serializable
data class MessageEditRequest(
    val content: String,
    val expectedAccountId: String? = null,
)

@Serializable
data class TypingRequest(
    val isTyping: Boolean,
)

@Serializable
data class TypingEvent(
    val userId: String,
    val username: String,
    val displayName: String,
    val isTyping: Boolean,
)

@Serializable
data class ReactionCount(
    val emoji: String,
    val count: Int,
    val reactedByMe: Boolean = false,
)

@Serializable
data class MessageReactionsEntry(
    val messageId: String,
    val reactions: List<ReactionCount>,
)

@Serializable
data class MessageReactionsBatchResponse(
    val reactionsByMessageId: Map<String, List<ReactionCount>> = emptyMap(),
)

@Serializable
data class ToggleReactionRequest(
    val emoji: String,
)

@Serializable
data class RoomMessagePin(
    val message: RoomMessage,
    val pinnedAt: String,
)

@Serializable
data class RoomMessagePinsResponse(
    val pins: List<RoomMessagePin>,
)

@Serializable
data class DirectMessagePeer(
    val id: String,
    val username: String,
    val displayName: String,
    val isDeleted: Boolean = false,
)

@Serializable
data class DirectMessageLastPreview(
    val id: String,
    val senderId: String,
    val content: String,
    val createdAt: String,
    val sequence: Long,
    val editedAt: String? = null,
    val deletedAt: String? = null,
    val attachmentCount: Int = 0,
)

@Serializable
data class DirectMessageSummary(
    val id: String,
    val peer: DirectMessagePeer,
    val unreadCount: Int = 0,
    val lastMessage: DirectMessageLastPreview? = null,
)

@Serializable
data class DirectMessageConversationsResponse(
    val conversations: List<DirectMessageSummary>,
)

@Serializable
data class CreateConversationRequest(
    val friendId: String,
)

@Serializable
data class DirectMessageConversationResponse(
    val conversation: DirectMessageSummary,
)

@Serializable
data class DirectMessage(
    val id: String,
    val conversationId: String,
    val sequence: Long,
    val sender: MessageSender,
    val content: String,
    val createdAt: String,
    val editedAt: String? = null,
    val deletedAt: String? = null,
    val replyTo: MessageReplyPreview? = null,
    val attachments: List<MessageAttachment> = emptyList(),
)

@Serializable
data class DirectMessagePageResponse(
    val messages: List<DirectMessage>,
    val nextCursor: String? = null,
    val latestCursor: String = "",
    val peerReadSequence: Long? = null,
)

@Serializable
data class DirectMessageResponse(
    val message: DirectMessage,
)

@Serializable
data class RoomMessageReportRequest(
    val reason: String,
    val details: String? = null,
)

@Serializable
data class RoomMessageReport(
    val id: String,
    val messageId: String,
    val messagePreview: String? = null,
    val reason: String,
    val details: String? = null,
    val createdAt: String,
)

@Serializable
data class RoomMessageReportsResponse(
    val reports: List<RoomMessageReport>,
    val nextCursor: String? = null,
)

@Serializable
data class RoomMessageReportDecisionRequest(
    val status: String,
)

@Serializable
data class EscalateReportRequest(
    val note: String,
)

@Serializable
data class ChatClearRequest(
    val username: String? = null,
)

@Serializable
data class ChatClearResponse(
    val deletedCount: Int = 0,
    val hasMore: Boolean = false,
)

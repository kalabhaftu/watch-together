package com.watch.app.feature.chat

import com.watch.app.core.contracts.MessageAttachment
import com.watch.app.core.contracts.MessageEditRequest
import com.watch.app.core.contracts.ReactionCount
import com.watch.app.core.contracts.RoomMessage
import com.watch.app.core.contracts.RoomMessageCreateRequest
import com.watch.app.core.contracts.RoomMessagePageResponse
import com.watch.app.core.contracts.RoomMessagePin
import com.watch.app.core.contracts.RoomMessagePinsResponse
import com.watch.app.core.contracts.RoomMessageReportRequest
import com.watch.app.core.contracts.RoomMessageResponse
import com.watch.app.core.contracts.TypingRequest
import com.watch.app.core.network.WatchHttpClient
import kotlinx.serialization.Serializable
import java.net.URLEncoder

@Serializable private data class AttachmentUploadResponse(val attachment: MessageAttachment)
@Serializable private data class RoomReactionGroup(val messageId: String, val reactions: List<ReactionCount>)
@Serializable private data class RoomReactionsListResponse(val reactions: List<RoomReactionGroup> = emptyList())
@Serializable private data class RoomReactionPatch(val emoji: String, val active: Boolean)

class RoomChatRepository(private val http: WatchHttpClient) {
    val messageReads = RoomMessageReads(http)
    private val playbackTimes = RoomChatPlaybackTimes(http)
    private val playbackActivity = RoomPlaybackActivityClient(http)

    suspend fun loadPlaybackActivity(roomId: String, before: String?): RoomPlaybackActivityPage =
        playbackActivity.load(roomId, before)

    suspend fun loadPlaybackTimes(roomId: String, messageIds: List<String>): Map<String, Long> =
        playbackTimes.load(roomId, messageIds)

    suspend fun loadMessages(roomId: String, cursor: String? = null): RoomMessagePageResponse {
        val qs = if (cursor != null) "?cursor=${URLEncoder.encode(cursor, "UTF-8")}" else ""
        return http.get("/rooms/$roomId/messages$qs")
    }

    suspend fun loadMessagesAfter(roomId: String, cursor: String): RoomMessagePageResponse =
        http.get("/rooms/$roomId/messages?after=${URLEncoder.encode(cursor, "UTF-8")}")

    suspend fun loadKnownMessages(roomId: String, ids: List<String>): RoomMessagePageResponse {
        require(ids.size in 1..50)
        return http.get("/rooms/$roomId/messages?ids=${ids.joinToString(",")}")
    }

    suspend fun searchMessages(roomId: String, query: String, cursor: String? = null): RoomMessagePageResponse {
        val q = URLEncoder.encode(query.trim(), "UTF-8")
        val c = if (cursor != null) "&cursor=${URLEncoder.encode(cursor, "UTF-8")}" else ""
        return http.get("/rooms/$roomId/messages/search?query=$q$c")
    }

    suspend fun sendMessage(
        roomId: String,
        content: String,
        clientMessageId: String,
        expectedAccountId: String,
        replyToMessageId: String? = null,
        attachmentIds: List<String>? = null,
        includePlaybackTime: Boolean = false,
    ): RoomMessage {
        return http.postJson<RoomMessageCreateRequest, RoomMessageResponse>(
            "/rooms/$roomId/messages",
            RoomMessageCreateRequest(
                content = content,
                clientMessageId = clientMessageId,
                expectedAccountId = expectedAccountId,
                replyToMessageId = replyToMessageId,
                attachmentIds = attachmentIds?.takeIf { it.isNotEmpty() },
                includePlaybackTime = true.takeIf { includePlaybackTime },
            ),
        ).message
    }

    suspend fun editMessage(roomId: String, messageId: String, content: String, expectedAccountId: String): RoomMessage {
        return http.patchJson<MessageEditRequest, RoomMessageResponse>(
            "/rooms/$roomId/messages/$messageId",
            MessageEditRequest(content = content, expectedAccountId = expectedAccountId),
        ).message
    }

    suspend fun deleteMessage(roomId: String, messageId: String) =
        http.deleteNoContent("/rooms/$roomId/messages/$messageId")

    suspend fun sendTyping(roomId: String, isTyping: Boolean) {
        runCatching {
            http.postJson<TypingRequest, Unit>("/rooms/$roomId/chat/typing", TypingRequest(isTyping))
        }
    }

    suspend fun listReactions(roomId: String, messageIds: List<String>): Map<String, List<ReactionCount>> {
        if (messageIds.isEmpty()) return emptyMap()
        val ids = messageIds.take(50).joinToString(",")
        val res: RoomReactionsListResponse = http.get("/rooms/$roomId/message-reactions?messageIds=$ids")
        return res.reactions.associate { it.messageId.lowercase() to it.reactions }
    }

    suspend fun setReaction(roomId: String, messageId: String, emoji: String, active: Boolean) {
        http.patchJson<RoomReactionPatch, Unit>(
            "/rooms/$roomId/messages/$messageId/reaction",
            RoomReactionPatch(emoji = emoji, active = active),
        )
    }

    suspend fun listPins(roomId: String): List<RoomMessagePin> =
        http.get<RoomMessagePinsResponse>("/rooms/$roomId/message-pins").pins

    suspend fun pinMessage(roomId: String, messageId: String) {
        http.postJson<Map<String, String>, Unit>("/rooms/$roomId/message-pins/$messageId", emptyMap())
    }

    suspend fun unpinMessage(roomId: String, messageId: String) =
        http.deleteNoContent("/rooms/$roomId/message-pins/$messageId")

    suspend fun reportMessage(roomId: String, messageId: String, reason: String, details: String?) {
        http.postJson<RoomMessageReportRequest, Unit>(
            "/rooms/$roomId/messages/$messageId/reports",
            RoomMessageReportRequest(reason = reason, details = details?.takeIf { it.isNotBlank() }),
        )
    }

    suspend fun uploadAttachment(roomId: String, fileName: String, bytes: ByteArray): MessageAttachment {
        val encoded = URLEncoder.encode(fileName, "UTF-8").replace("+", "%20")
        return http.uploadBytes<AttachmentUploadResponse>(
            method = "POST",
            path = "/message-attachments/rooms/$roomId",
            bytes = bytes,
            extraHeaders = mapOf("X-File-Name" to encoded),
        ).attachment
    }

    suspend fun deletePendingAttachment(attachmentId: String) =
        http.deleteNoContent("/message-attachments/$attachmentId")

    suspend fun downloadAttachmentBytes(attachmentId: String): ByteArray =
        http.downloadBytes("/message-attachments/$attachmentId")

    suspend fun attachmentUrl(attachmentId: String): String =
        http.url("/message-attachments/$attachmentId")
}

package com.watch.app.feature.social

import android.net.Uri
import com.watch.app.core.contracts.DirectMessage
import com.watch.app.core.contracts.DirectMessageConversationResponse
import com.watch.app.core.contracts.DirectMessageConversationsResponse
import com.watch.app.core.contracts.DirectMessagePageResponse
import com.watch.app.core.contracts.DirectMessageSummary
import com.watch.app.core.contracts.MessageAttachment
import com.watch.app.core.contracts.MessageEditRequest
import com.watch.app.core.contracts.MessageReactionsEntry
import com.watch.app.core.contracts.MessageReplyPreview
import com.watch.app.core.contracts.MessageSender
import com.watch.app.core.contracts.ReactionCount
import com.watch.app.core.contracts.RoomMessageCreateRequest
import com.watch.app.core.contracts.TypingEvent
import com.watch.app.core.contracts.TypingRequest
import com.watch.app.core.network.ApiException
import com.watch.app.core.network.SseConnectionState
import com.watch.app.core.network.WatchHttpClient
import com.watch.app.core.network.WatchSseClient
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.serialization.Serializable
import java.net.URLEncoder

val DM_REACTION_EMOJIS = listOf("👍", "❤️", "😂", "🎉", "😮", "👀")
const val MAX_DM_ATTACHMENTS = 5
const val MAX_DM_ATTACHMENT_BYTES = 4_194_304

sealed interface DmAccountEvent {
    data class CallChanged(val conversationId: String) : DmAccountEvent
    data class MessagesChanged(val conversationId: String) : DmAccountEvent
    data class ReadPositionChanged(val conversationId: String) : DmAccountEvent
    data class AccessRevoked(val message: String) : DmAccountEvent
}

sealed interface DmConversationEvent {
    data class Typing(val event: TypingEvent) : DmConversationEvent
    data class MessagesChanged(val conversationId: String) : DmConversationEvent
    data class ReadPositionChanged(val conversationId: String) : DmConversationEvent
    data class MessageChange(val conversationId: String, val messageId: String?) : DmConversationEvent
    data class AccessRevoked(val message: String) : DmConversationEvent
}

@Serializable
private data class CreateDmConversationBody(val userId: String)

@Serializable
internal data class WireMessageAttachment(
    val id: String,
    val fileName: String,
    val mediaType: String = "application/octet-stream",
    val mimeType: String? = null,
    val sizeBytes: Long,
    val isImage: Boolean? = null,
) {
    fun toContract(): MessageAttachment {
        val resolvedMime = mimeType ?: mediaType
        val resolvedIsImage = isImage ?: resolvedMime.startsWith("image/", ignoreCase = true)
        return MessageAttachment(
            id = id,
            fileName = fileName,
            mediaType = if (resolvedIsImage) resolvedMime else "application/octet-stream",
            sizeBytes = sizeBytes,
        )
    }
}

@Serializable
internal data class WireDirectMessage(
    val id: String,
    val conversationId: String,
    val sequence: Long,
    val sender: MessageSender,
    val content: String,
    val createdAt: String,
    val editedAt: String? = null,
    val deletedAt: String? = null,
    val replyTo: MessageReplyPreview? = null,
    val attachments: List<WireMessageAttachment> = emptyList(),
) {
    fun toContract(): DirectMessage = DirectMessage(
        id = id,
        conversationId = conversationId,
        sequence = sequence,
        sender = sender,
        content = content,
        createdAt = createdAt,
        editedAt = editedAt,
        deletedAt = deletedAt,
        replyTo = replyTo,
        attachments = attachments.map { it.toContract() },
    )
}

@Serializable
private data class WireDirectMessagePageResponse(
    val messages: List<WireDirectMessage>,
    val nextCursor: String? = null,
    val latestCursor: String = "",
    val peerReadSequence: Long? = null,
)

@Serializable
private data class WireDirectMessageSearchResponse(
    val messages: List<WireDirectMessage>,
    val nextCursor: String? = null,
)

@Serializable
private data class WireDirectMessageChangesResponse(
    val messages: List<WireDirectMessage>,
)

@Serializable
private data class WireDirectMessageResponse(
    val message: WireDirectMessage,
)

@Serializable
private data class WireAttachmentUploadResponse(
    val attachment: WireMessageAttachment,
)

@Serializable
private data class WireReactionsListResponse(
    val reactions: List<MessageReactionsEntry>,
)

@Serializable
private data class WireReactionMutationBody(
    val emoji: String,
    val active: Boolean,
)

@Serializable
private data class WireReactionMutationResponse(
    val messageId: String,
    val emoji: String,
    val active: Boolean,
)

@Serializable
private data class WireConversationWakePayload(
    val conversationId: String = "",
    val messageId: String? = null,
    val message: String? = null,
)

class DirectMessagesRepository(
    private val http: WatchHttpClient,
    sse: WatchSseClient,
) {
    private val realtime = DirectMessageRealtime(http, sse)
    internal val pins = DirectMessagePinsRepository(http)

    suspend fun listConversations(): List<DirectMessageSummary> =
        http.get<DirectMessageConversationsResponse>("/direct-messages/conversations").conversations

    suspend fun createOrOpenConversation(friendId: String): DirectMessageSummary =
        http.postJson<CreateDmConversationBody, DirectMessageConversationResponse>(
            "/direct-messages/conversations",
            CreateDmConversationBody(friendId.lowercase()),
        ).conversation

    suspend fun listMessages(
        conversationId: String,
        cursor: String? = null,
        after: String? = null,
        limit: Int = 50,
    ): DirectMessagePageResponse {
        val params = buildList {
            add("limit=${limit.coerceIn(1, 50)}")
            if (!cursor.isNullOrBlank()) add("cursor=${Uri.encode(cursor)}")
            if (!after.isNullOrBlank()) add("after=${Uri.encode(after)}")
        }.joinToString("&")
        val wire = http.get<WireDirectMessagePageResponse>(
            "/direct-messages/conversations/${conversationId.lowercase()}/messages?$params",
        )
        return DirectMessagePageResponse(
            messages = wire.messages.map { it.toContract() },
            nextCursor = wire.nextCursor,
            latestCursor = wire.latestCursor,
            peerReadSequence = wire.peerReadSequence,
        )
    }

    suspend fun searchMessages(
        conversationId: String,
        query: String,
        cursor: String? = null,
        limit: Int = 20,
    ): DirectMessagePageResponse {
        val trimmed = query.trim()
        val params = buildList {
            add("query=${Uri.encode(trimmed)}")
            add("limit=${limit.coerceIn(1, 30)}")
            if (!cursor.isNullOrBlank()) add("cursor=${Uri.encode(cursor)}")
        }.joinToString("&")
        val wire = http.get<WireDirectMessageSearchResponse>(
            "/direct-messages/conversations/${conversationId.lowercase()}/messages/search?$params",
        )
        return DirectMessagePageResponse(
            messages = wire.messages.map { it.toContract() },
            nextCursor = wire.nextCursor,
        )
    }

    suspend fun getChangedMessages(conversationId: String, ids: List<String>): List<DirectMessage> {
        val cleanIds = ids.map { it.lowercase() }.distinct()
        if (cleanIds.isEmpty()) return emptyList()
        val out = mutableListOf<DirectMessage>()
        for (chunk in cleanIds.chunked(50)) {
            val joined = chunk.joinToString(",")
            val res = http.get<WireDirectMessageChangesResponse>(
                "/direct-messages/conversations/${conversationId.lowercase()}/messages/changes?ids=$joined",
            )
            out += res.messages.map { it.toContract() }
        }
        return out
    }

    suspend fun sendMessage(
        conversationId: String,
        content: String,
        clientMessageId: String,
        expectedAccountId: String,
        replyToMessageId: String? = null,
        attachmentIds: List<String> = emptyList(),
    ): DirectMessage {
        val req = RoomMessageCreateRequest(
            content = content,
            clientMessageId = clientMessageId.lowercase(),
            expectedAccountId = expectedAccountId.lowercase(),
            replyToMessageId = replyToMessageId?.lowercase(),
            attachmentIds = attachmentIds.map { it.lowercase() }.takeIf { it.isNotEmpty() },
        )
        return http.postJson<RoomMessageCreateRequest, WireDirectMessageResponse>(
            "/direct-messages/conversations/${conversationId.lowercase()}/messages",
            req,
        ).message.toContract()
    }

    suspend fun editMessage(
        conversationId: String,
        messageId: String,
        content: String,
        expectedAccountId: String,
    ): DirectMessage = http.patchJson<MessageEditRequest, WireDirectMessageResponse>(
        "/direct-messages/conversations/${conversationId.lowercase()}/messages/${messageId.lowercase()}",
        MessageEditRequest(content = content, expectedAccountId = expectedAccountId.lowercase()),
    ).message.toContract()

    suspend fun deleteMessage(conversationId: String, messageId: String) {
        http.deleteNoContent(
            "/direct-messages/conversations/${conversationId.lowercase()}/messages/${messageId.lowercase()}",
        )
    }

    suspend fun setTyping(conversationId: String, isTyping: Boolean) {
        http.postJson<TypingRequest, Unit>(
            "/direct-messages/conversations/${conversationId.lowercase()}/typing",
            TypingRequest(isTyping = isTyping),
        )
    }

    suspend fun listReactions(
        conversationId: String,
        messageIds: List<String>,
    ): Map<String, List<ReactionCount>> {
        val cleanIds = messageIds.map { it.lowercase() }.distinct()
        if (cleanIds.isEmpty()) return emptyMap()
        val result = linkedMapOf<String, List<ReactionCount>>()
        for (chunk in cleanIds.chunked(50)) {
            val joined = chunk.joinToString(",")
            val res = http.get<WireReactionsListResponse>(
                "/direct-messages/conversations/${conversationId.lowercase()}/reactions?messageIds=$joined",
            )
            for (entry in res.reactions) {
                result[entry.messageId.lowercase()] = entry.reactions
            }
        }
        return result
    }

    suspend fun setReaction(
        conversationId: String,
        messageId: String,
        emoji: String,
        active: Boolean,
    ) {
        http.putJson<WireReactionMutationBody, WireReactionMutationResponse>(
            "/direct-messages/conversations/${conversationId.lowercase()}/messages/${messageId.lowercase()}/reaction",
            WireReactionMutationBody(emoji = emoji, active = active),
        )
    }

    suspend fun uploadAttachment(
        conversationId: String,
        fileName: String,
        bytes: ByteArray,
    ): MessageAttachment {
        if (bytes.isEmpty() || bytes.size > MAX_DM_ATTACHMENT_BYTES) {
            throw ApiException(413, "attachment_size", "Attachments must be between 1 byte and 4 MiB.")
        }
        val encodedName = URLEncoder.encode(fileName, "UTF-8").replace("+", "%20")
        return http.uploadBytes<WireAttachmentUploadResponse>(
            method = "POST",
            path = "/message-attachments/conversations/${conversationId.lowercase()}",
            bytes = bytes,
            extraHeaders = mapOf(
                "X-File-Name" to encodedName,
                "Content-Length" to bytes.size.toString(),
            ),
        ).attachment.toContract()
    }

    suspend fun downloadAttachment(attachmentId: String): ByteArray =
        http.downloadBytes("/message-attachments/${attachmentId.lowercase()}")

    suspend fun deleteAttachment(attachmentId: String) {
        http.deleteNoContent("/message-attachments/${attachmentId.lowercase()}")
    }

    suspend fun attachmentUrl(attachmentId: String): String =
        http.url("/message-attachments/${attachmentId.lowercase()}")

    suspend fun photoBaseUrl(): String =
        http.url("/profile-photos").trimEnd('/')

    fun subscribeAccountEvents(
        scope: CoroutineScope,
        onState: (SseConnectionState) -> Unit,
        onEvent: (DmAccountEvent) -> Unit,
    ): Job = realtime.subscribe(
        scope = scope,
        conversationId = null,
        onState = onState,
    ) { sseEvent ->
        val payload = runCatching {
            http.json.decodeFromString<WireConversationWakePayload>(sseEvent.data)
        }.getOrNull()
        when (sseEvent.event) {
            "call-changed" -> payload?.conversationId?.takeIf { it.isNotEmpty() }?.let {
                onEvent(DmAccountEvent.CallChanged(it))
            }
            "messages-changed" -> payload?.conversationId?.takeIf { it.isNotEmpty() }?.let {
                onEvent(DmAccountEvent.MessagesChanged(it))
            }
            "read-position-changed" -> payload?.conversationId?.takeIf { it.isNotEmpty() }?.let {
                onEvent(DmAccountEvent.ReadPositionChanged(it))
            }
            "access-revoked" -> onEvent(
                DmAccountEvent.AccessRevoked(payload?.message ?: "Sign in again to receive message updates."),
            )
        }
    }

    fun subscribeConversationEvents(
        scope: CoroutineScope,
        conversationId: String,
        onState: (SseConnectionState) -> Unit,
        onEvent: (DmConversationEvent) -> Unit,
    ): Job = realtime.subscribe(
        scope = scope,
        conversationId = conversationId,
        onState = onState,
    ) { sseEvent ->
        when (sseEvent.event) {
            "typing" -> runCatching {
                http.json.decodeFromString<TypingEvent>(sseEvent.data)
            }.getOrNull()?.let { onEvent(DmConversationEvent.Typing(it)) }

            "messages-changed" -> runCatching {
                http.json.decodeFromString<WireConversationWakePayload>(sseEvent.data)
            }.getOrNull()?.conversationId?.takeIf { it.isNotEmpty() }?.let {
                onEvent(DmConversationEvent.MessagesChanged(it))
            }

            "read-position-changed" -> runCatching {
                http.json.decodeFromString<WireConversationWakePayload>(sseEvent.data)
            }.getOrNull()?.conversationId?.takeIf { it.isNotEmpty() }?.let {
                onEvent(DmConversationEvent.ReadPositionChanged(it))
            }

            "message-change" -> runCatching {
                http.json.decodeFromString<WireConversationWakePayload>(sseEvent.data)
            }.getOrNull()?.takeIf { it.conversationId.isNotEmpty() }?.let {
                onEvent(DmConversationEvent.MessageChange(it.conversationId, it.messageId))
            }

            "access-revoked" -> {
                val msg = runCatching {
                    http.json.decodeFromString<WireConversationWakePayload>(sseEvent.data).message
                }.getOrNull()
                onEvent(DmConversationEvent.AccessRevoked(msg ?: "Conversation is no longer available."))
            }
        }
    }
}

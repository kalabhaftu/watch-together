package com.watch.app.feature.chat

import com.watch.app.core.network.WatchHttpClient
import com.watch.app.core.contracts.MAX_ROOM_CAPACITY
import kotlinx.serialization.Serializable

@Serializable
private data class MarkRoomMessageRead(val messageId: String, val expectedAccountId: String)

@Serializable
data class RoomMessageReadPosition(val sequence: Long)

@Serializable
private data class RoomMessageReceipt(val messageId: String, val readCount: Int)

@Serializable
private data class RoomMessageReceipts(val receipts: List<RoomMessageReceipt>)

class RoomMessageReads(private val http: WatchHttpClient) {
    suspend fun mark(roomId: String, messageId: String, accountId: String): Long {
        val position = http.postJson<MarkRoomMessageRead, RoomMessageReadPosition>(
            "/rooms/$roomId/message-reads", MarkRoomMessageRead(messageId, accountId.lowercase()),
        )
        require(position.sequence >= 0) { "Invalid read position." }
        return position.sequence
    }

    suspend fun counts(roomId: String, messageIds: List<String>): Map<String, Int> {
        if (messageIds.isEmpty()) return emptyMap()
        val ids = messageIds.distinct().takeLast(50).map { it.lowercase() }
        val response = http.get<RoomMessageReceipts>("/rooms/$roomId/message-reads?ids=${ids.joinToString(",")}")
        require(response.receipts.size <= 50 && response.receipts.all { it.messageId.lowercase() in ids && it.readCount in 0 until MAX_ROOM_CAPACITY })
        require(response.receipts.map { it.messageId.lowercase() }.distinct().size == response.receipts.size)
        return response.receipts.associate { it.messageId.lowercase() to it.readCount }
    }
}

package com.watch.app.feature.chat

import com.watch.app.core.contracts.RoomMessage
import java.time.Instant
import java.time.format.DateTimeParseException

sealed interface RoomChatTimelineItem {
    val key: String

    data class Message(val message: RoomMessage) : RoomChatTimelineItem {
        override val key: String get() = "message:${message.id}"
    }

    data class Activity(val event: RoomPlaybackActivityEvent) : RoomChatTimelineItem {
        override val key: String get() = "activity:${event.id}"
    }
}

private data class TimedItem(val item: RoomChatTimelineItem, val time: Long)

/** Keeps message sequence stable when transaction timestamps move backwards. */
fun mergeRoomChatTimeline(
    messages: List<RoomMessage>,
    events: List<RoomPlaybackActivityEvent>,
    chatHistoryExhausted: Boolean,
): List<RoomChatTimelineItem> {
    fun messageTime(message: RoomMessage): Long = try {
        Instant.parse(message.createdAt).toEpochMilli()
    } catch (_: DateTimeParseException) {
        Long.MIN_VALUE
    } catch (_: ArithmeticException) {
        Long.MIN_VALUE
    }

    val oldest = messages.minOfOrNull(::messageTime)
    var previousTime = Long.MIN_VALUE
    val items = messages.sortedBy { it.sequence }.map { message ->
        previousTime = maxOf(previousTime, messageTime(message))
        TimedItem(RoomChatTimelineItem.Message(message), previousTime)
    }.toMutableList()
    if (oldest != null || chatHistoryExhausted) {
        events.filter { chatHistoryExhausted || (oldest != null && it.createdAtMs >= oldest) }
            .forEach { items.add(TimedItem(RoomChatTimelineItem.Activity(it), it.createdAtMs)) }
    }
    return items.sortedWith(compareBy<TimedItem> { it.time }.thenComparator { a, b ->
        val first = a.item
        val second = b.item
        if (first is RoomChatTimelineItem.Message && second is RoomChatTimelineItem.Message) {
            first.message.sequence.compareTo(second.message.sequence)
        } else {
            first.key.compareTo(second.key)
        }
    }).map { it.item }
}

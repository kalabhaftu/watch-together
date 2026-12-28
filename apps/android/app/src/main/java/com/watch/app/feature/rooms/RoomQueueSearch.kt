package com.watch.app.feature.rooms

import com.watch.app.core.contracts.QueueItem
import java.text.Normalizer
import java.util.Locale

private fun searchableQueueText(value: String): String =
    Normalizer.normalize(value, Normalizer.Form.NFKC).lowercase(Locale.ROOT).trim()

internal fun filterRoomQueue(items: List<QueueItem>, query: String): List<IndexedValue<QueueItem>> {
    val terms = searchableQueueText(query).split(Regex("\\s+")).filter(String::isNotBlank)
    return items.withIndex().filter { (_, item) ->
        val text = searchableQueueText("${item.title} ${item.sourceUrl}")
        terms.all { it in text }
    }
}

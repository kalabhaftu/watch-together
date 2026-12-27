package com.watch.app.core.offline

internal object OutboxPolicy {
    fun forScope(entries: List<OutboxMessageEntry>, accountId: String, scopeType: String, scopeId: String) =
        entries.filter {
            it.expectedAccountId.equals(accountId, ignoreCase = true) &&
                it.scopeType == scopeType && it.scopeId.equals(scopeId, ignoreCase = true)
        }

    fun enqueue(entries: List<OutboxMessageEntry>, entry: OutboxMessageEntry): List<OutboxMessageEntry> {
        val current = entries.filterNot { it.clientMessageId == entry.clientMessageId }
        val perScope = forScope(current, entry.expectedAccountId, entry.scopeType, entry.scopeId).size
        val perAccount = current.count { it.expectedAccountId.equals(entry.expectedAccountId, true) }
        check(perScope < 20 && perAccount < 100) {
            "The pending message limit has been reached. Retry or remove a pending message first."
        }
        return current + entry
    }
}

package com.watch.app.core.offline

import android.content.Context
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.map
import kotlinx.serialization.Serializable
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json

private val Context.outboxDataStore by preferencesDataStore(name = "watch_message_outbox")

@Serializable
data class OutboxMessageEntry(
    val clientMessageId: String,
    val expectedAccountId: String,
    val scopeType: String, // "room" | "dm"
    val scopeId: String,
    val content: String,
    val replyToMessageId: String? = null,
    val attachmentIds: List<String> = emptyList(),
    val includePlaybackTime: Boolean = false,
    val attempts: Int = 0,
    val lastError: String? = null,
    val retryable: Boolean = true,
    val createdAtMs: Long = System.currentTimeMillis(),
)

/**
 * Persistent bounded message outbox scoped by account and room/conversation.
 */
class MessageOutboxStore(private val context: Context) {
    private val json = Json { ignoreUnknownKeys = true; encodeDefaults = true }
    private val key = stringPreferencesKey("entries_json")

    val entriesFlow: Flow<List<OutboxMessageEntry>> = context.outboxDataStore.data.map { prefs ->
        val raw = prefs[key] ?: return@map emptyList()
        runCatching { json.decodeFromString<List<OutboxMessageEntry>>(raw) }.getOrDefault(emptyList())
    }

    suspend fun listForScope(accountId: String, scopeType: String, scopeId: String): List<OutboxMessageEntry> {
        return entriesFlow.first().filter {
            it.expectedAccountId.equals(accountId, ignoreCase = true) &&
                it.scopeType == scopeType &&
                it.scopeId.equals(scopeId, ignoreCase = true)
        }
    }

    suspend fun enqueue(entry: OutboxMessageEntry) {
        context.outboxDataStore.edit { prefs ->
            val current = decode(prefs[key]).toMutableList()
            current.removeAll { it.clientMessageId == entry.clientMessageId }
            val perScope = current.count {
                it.expectedAccountId.equals(entry.expectedAccountId, true) &&
                    it.scopeType == entry.scopeType &&
                    it.scopeId.equals(entry.scopeId, true)
            }
            val perAccount = current.count { it.expectedAccountId.equals(entry.expectedAccountId, true) }
            check(perScope < 20 && perAccount < 100) { "The pending message limit has been reached. Retry or remove a pending message first." }
            current.add(entry)
            prefs[key] = json.encodeToString(current)
        }
        OutboxRetryWorker.schedule(context, entry.expectedAccountId)
    }

    suspend fun markFailed(clientMessageId: String, error: String, retryable: Boolean = true) {
        context.outboxDataStore.edit { prefs ->
            val current = decode(prefs[key]).map {
                if (it.clientMessageId == clientMessageId) {
                    it.copy(attempts = it.attempts + 1, lastError = error, retryable = retryable)
                } else it
            }
            prefs[key] = json.encodeToString(current)
        }
    }

    suspend fun remove(clientMessageId: String) {
        context.outboxDataStore.edit { prefs ->
            val current = decode(prefs[key]).filterNot { it.clientMessageId == clientMessageId }
            prefs[key] = json.encodeToString(current)
        }
    }

    suspend fun clearForAccount(accountId: String) {
        context.outboxDataStore.edit { prefs ->
            val current = decode(prefs[key]).filterNot { it.expectedAccountId.equals(accountId, ignoreCase = true) }
            prefs[key] = json.encodeToString(current)
        }
    }

    suspend fun clearAll() {
        context.outboxDataStore.edit { prefs -> prefs.remove(key) }
    }

    private fun decode(raw: String?): List<OutboxMessageEntry> {
        if (raw.isNullOrBlank()) return emptyList()
        return runCatching { json.decodeFromString<List<OutboxMessageEntry>>(raw) }.getOrDefault(emptyList())
    }
}

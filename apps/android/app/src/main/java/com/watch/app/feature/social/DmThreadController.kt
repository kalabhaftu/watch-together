package com.watch.app.feature.social

import android.content.Context
import android.net.Uri
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import com.watch.app.core.contracts.DirectMessage
import com.watch.app.core.contracts.MessageAttachment
import com.watch.app.core.contracts.ReactionCount
import com.watch.app.core.network.ApiException
import com.watch.app.core.offline.isRetryableOutboxSendFailure
import com.watch.app.core.offline.MessageOutboxStore
import com.watch.app.core.offline.OutboxMessageEntry
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.util.UUID

internal data class DmThreadSnapshot(
    val messages: List<DirectMessage>,
    val nextCursor: String?,
    val newestPageCursor: String?,
    val latestCursor: String,
    val peerReadSequence: Long?,
    val reactions: Map<String, List<ReactionCount>>,
    val attachmentBaseUrl: String?,
    val photoBaseUrl: String?,
    val draft: String,
)

internal class DmThreadController(
    val conversationId: String,
    val currentUserId: String,
    val isReadOnly: Boolean,
    private val repository: DirectMessagesRepository,
    private val outboxStore: MessageOutboxStore,
    private val scope: CoroutineScope,
    private val onMessagesRead: () -> Unit,
    cached: DmThreadSnapshot? = null,
) {
    val pins = DmMessagePins(conversationId, repository.pins, scope, !isReadOnly)
    var messages by mutableStateOf(cached?.messages.orEmpty())
    var nextCursor by mutableStateOf(cached?.nextCursor)
    private var newestPageCursor = cached?.newestPageCursor
    var latestCursor by mutableStateOf(cached?.latestCursor.orEmpty())
    var peerReadSequence by mutableStateOf(cached?.peerReadSequence)
    var reactionsByMessage by mutableStateOf(cached?.reactions.orEmpty())
    var attachmentBaseUrl by mutableStateOf(cached?.attachmentBaseUrl)
    var photoBaseUrl by mutableStateOf(cached?.photoBaseUrl)

    var loading by mutableStateOf(cached == null)
    var hasSnapshot by mutableStateOf(cached != null)
        private set
    var loadingOlder by mutableStateOf(false)
    var bannerMessage by mutableStateOf<String?>(null)
    var bannerIsError by mutableStateOf(false)

    var showSearch by mutableStateOf(false)
    var searchQuery by mutableStateOf("")
    var searchResults by mutableStateOf<List<DirectMessage>>(emptyList())
    var searchNextCursor by mutableStateOf<String?>(null)
    var searching by mutableStateOf(false)
    var searchActive by mutableStateOf(false)
    private var submittedSearch = ""
    private var searchJob: Job? = null
    private var searchGeneration = 0L

    var peerTyping by mutableStateOf(false)
    private var lastTypingSentMs by mutableLongStateOf(0L)

    var draft by mutableStateOf(cached?.draft.orEmpty())
    var replyTarget by mutableStateOf<DirectMessage?>(null)
    private val attachmentDrafts = DmAttachmentDrafts()
    val pendingAttachments get() = attachmentDrafts.items
    val attachmentBusy get() = attachmentDrafts.busy
    var sending by mutableStateOf(false)

    fun snapshot(): DmThreadSnapshot {
        val boundedMessages = if (messages.size > 200) messages.take(50) else messages
        val ids = boundedMessages.mapTo(hashSetOf()) { it.id }
        return DmThreadSnapshot(
            boundedMessages, if (messages.size > 200) newestPageCursor else nextCursor,
            newestPageCursor, latestCursor, peerReadSequence,
            reactionsByMessage.filterKeys { it in ids }, attachmentBaseUrl, photoBaseUrl, draft,
        )
    }

    fun setStatus(msg: String?, isError: Boolean = false) {
        bannerMessage = msg
        bannerIsError = isError
    }

    private suspend fun loadReactionsFor(list: List<DirectMessage>) {
        val activeIds = list.filter { it.deletedAt == null }.map { it.id }
        if (activeIds.isEmpty()) return
        runCatching { repository.listReactions(conversationId, activeIds) }
            .onSuccess { fetched -> reactionsByMessage = reactionsByMessage + fetched }
    }

    fun loadInitial() {
        scope.launch {
            loading = !hasSnapshot
            try {
                val page = repository.listMessages(conversationId, limit = 50)
                val older = messages.size > 50
                messages = if (older) {
                    (page.messages + messages).distinctBy { it.id }.sortedByDescending { it.sequence }
                } else page.messages.sortedByDescending { it.sequence }
                newestPageCursor = page.nextCursor
                if (!older) nextCursor = page.nextCursor
                latestCursor = page.latestCursor
                hasSnapshot = true
                peerReadSequence = page.peerReadSequence
                attachmentBaseUrl = runCatching { repository.attachmentUrl("") }.getOrNull()?.trimEnd('/')
                photoBaseUrl = runCatching { repository.photoBaseUrl() }.getOrNull()
                loadReactionsFor(messages)
                onMessagesRead()
            } catch (e: ApiException) {
                if (e.status == 401 || e.status == 403) {
                    messages = emptyList()
                    reactionsByMessage = emptyMap()
                    draft = ""
                    hasSnapshot = false
                }
                setStatus(e.message, isError = true)
            } finally {
                loading = false
            }
        }
    }

    fun fetchUpdates() {
        scope.launch {
            val cursor = latestCursor.takeIf { it.isNotBlank() }
            runCatching {
                if (cursor == null) repository.listMessages(conversationId, limit = 50)
                else repository.listMessages(conversationId, after = cursor, limit = 50)
            }.onSuccess { page ->
                if (page.latestCursor.isNotBlank()) latestCursor = page.latestCursor
                peerReadSequence = page.peerReadSequence
                if (page.messages.isNotEmpty()) {
                    messages = (page.messages + messages).associateBy { it.id }.values
                        .sortedByDescending { it.sequence }
                    loadReactionsFor(page.messages)
                    onMessagesRead()
                }
            }
        }
    }

    fun loadOlder() {
        val cursor = nextCursor ?: return
        if (loadingOlder) return
        scope.launch {
            loadingOlder = true
            runCatching { repository.listMessages(conversationId, cursor = cursor, limit = 50) }
                .onSuccess { page ->
                    messages = (messages + page.messages).associateBy { it.id }.values
                        .sortedByDescending { it.sequence }
                    nextCursor = page.nextCursor
                    loadReactionsFor(page.messages)
                }
                .onFailure { setStatus(it.message ?: "Failed to load older messages.", isError = true) }
            loadingOlder = false
        }
    }

    fun refreshChanged(messageId: String?) {
        scope.launch {
            val ids = if (messageId == null) messages.take(50).map { it.id } else listOf(messageId)
            if (ids.isEmpty()) return@launch
            runCatching { repository.getChangedMessages(conversationId, ids) }.onSuccess { updated ->
                val map = updated.associateBy { it.id }
                messages = messages.map { map[it.id] ?: it }
                loadReactionsFor(updated.filter { it.deletedAt == null })
            }
        }
    }

    fun toggleSearch() {
        showSearch = !showSearch
        if (!showSearch) clearSearch()
    }

    fun clearSearch() {
        searchGeneration++
        searchJob?.cancel()
        searchJob = null
        searching = false
        searchActive = false
        searchQuery = ""
        submittedSearch = ""
        searchResults = emptyList()
        searchNextCursor = null
    }

    fun runSearch(loadMore: Boolean = false) {
        val query = if (loadMore) submittedSearch else searchQuery.trim()
        val cursor = if (loadMore) searchNextCursor ?: return else null
        if (query.isEmpty()) return
        if (query.codePointCount(0, query.length) > 120 || query.any { it.code < 32 || it.code == 127 }) {
            setStatus("Search terms can contain up to 120 characters without control characters.", isError = true)
            return
        }
        requestSearch(query, cursor, loadMore)
    }

    private fun requestSearch(query: String, cursor: String?, loadMore: Boolean) {
        searchJob?.cancel()
        val generation = ++searchGeneration
        if (!loadMore) {
            submittedSearch = query
            searchResults = emptyList()
            searchNextCursor = null
        }
        searching = true
        searchActive = true
        searchJob = scope.launch {
            try {
                val result = repository.searchMessages(conversationId, query, cursor = cursor)
                if (generation != searchGeneration) return@launch
                searchResults = if (loadMore) (searchResults + result.messages).distinctBy { it.id } else result.messages
                searchNextCursor = result.nextCursor
            } catch (e: CancellationException) {
                throw e
            } catch (e: ApiException) {
                if (generation == searchGeneration) setStatus(e.message, isError = true)
            } finally {
                if (generation == searchGeneration) searching = false
            }
        }
    }

    private fun refreshActiveSearch() {
        if (!showSearch || !searchActive || submittedSearch.isEmpty()) return
        requestSearch(submittedSearch, null, false)
    }

    fun updateDraft(value: String) {
        draft = value
        if (isReadOnly) return
        val now = System.currentTimeMillis()
        if (value.isNotEmpty() && now - lastTypingSentMs > 3_000L) {
            lastTypingSentMs = now
            scope.launch { runCatching { repository.setTyping(conversationId, true) } }
        } else if (value.isEmpty()) {
            scope.launch { runCatching { repository.setTyping(conversationId, false) } }
        }
    }

    fun sendDraft(context: Context) {
        if (sending || attachmentBusy || isReadOnly || (draft.isBlank() && pendingAttachments.isEmpty())) return
        val content = draft.trim()
        val replyId = replyTarget?.id
        sending = true
        scope.launch {
            try {
                val ids = attachmentDrafts.uploadAll(context, conversationId, repository)
                val entry = OutboxMessageEntry(
                    clientMessageId = UUID.randomUUID().toString().lowercase(),
                    expectedAccountId = currentUserId.lowercase(),
                    scopeType = "dm",
                    scopeId = conversationId.lowercase(),
                    content = content,
                    replyToMessageId = replyId,
                    attachmentIds = ids,
                )
                outboxStore.enqueue(entry)
                if (draft.trim() == entry.content) draft = ""
                attachmentDrafts.removeSubmitted(entry.attachmentIds)
                if (replyTarget?.id == entry.replyToMessageId) replyTarget = null
                runCatching { repository.setTyping(conversationId, false) }
                sendEntry(entry)
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                setStatus(e.message ?: "Could not prepare the message. Try again.", isError = true)
            } finally {
                sending = false
            }
        }
    }

    fun sendOutboxEntry(entry: OutboxMessageEntry) {
        if (sending) return
        scope.launch {
            sending = true
            try {
                sendEntry(entry)
            } finally {
                sending = false
            }
        }
    }

    private suspend fun sendEntry(entry: OutboxMessageEntry) {
            try {
                val sent = repository.sendMessage(
                    conversationId = conversationId,
                    content = entry.content,
                    clientMessageId = entry.clientMessageId,
                    expectedAccountId = entry.expectedAccountId,
                    replyToMessageId = entry.replyToMessageId,
                    attachmentIds = entry.attachmentIds,
                )
                outboxStore.remove(entry.clientMessageId)
                messages = (listOf(sent) + messages).associateBy { it.id }.values
                    .sortedByDescending { it.sequence }
            } catch (e: ApiException) {
                outboxStore.markFailed(entry.clientMessageId, e.message, isRetryableOutboxSendFailure(e.status))
                setStatus(e.message, isError = true)
            }
    }

    fun removeOutboxEntry(clientMessageId: String) {
        scope.launch { outboxStore.remove(clientMessageId) }
    }

    fun toggleReaction(messageId: String, emoji: String, active: Boolean) {
        scope.launch {
            runCatching { repository.setReaction(conversationId, messageId, emoji, active) }
                .onSuccess { refreshChanged(messageId) }
                .onFailure { setStatus(it.message ?: "Reaction failed.", isError = true) }
        }
    }

    fun saveEdit(messageId: String, newContent: String) {
        scope.launch {
            runCatching { repository.editMessage(conversationId, messageId, newContent, currentUserId) }
                .onSuccess { edited ->
                    messages = messages.map { if (it.id == edited.id) edited else it }
                    pins.refresh()
                }
                .onFailure { setStatus(it.message ?: "Edit failed.", isError = true) }
        }
    }

    fun deleteMessage(messageId: String) {
        scope.launch {
            runCatching { repository.deleteMessage(conversationId, messageId) }
                .onSuccess { refreshChanged(messageId); pins.refresh() }
                .onFailure { setStatus(it.message ?: "Delete failed.", isError = true) }
        }
    }

    fun addPickedUris(context: Context, uris: List<Uri>) {
        if (uris.isEmpty() || sending || attachmentBusy || isReadOnly) return
        scope.launch {
            try {
                val warning = attachmentDrafts.add(context, uris)
                setStatus(warning, isError = warning != null)
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                setStatus(e.message ?: "Could not select attachments.", isError = true)
            }
        }
    }

    fun retryAttachment(context: Context, id: String) {
        if (sending || attachmentBusy) return
        scope.launch {
            try {
                attachmentDrafts.upload(context, conversationId, repository, id)
                setStatus(null)
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                setStatus(e.message ?: "Attachment upload failed.", isError = true)
            }
        }
    }

    fun removePendingAttachment(id: String) {
        if (sending || attachmentBusy) return
        val uploaded = attachmentDrafts.remove(id) ?: return
        scope.launch { runCatching { repository.deleteAttachment(uploaded.id) } }
    }

    fun saveAttachmentToUri(context: Context, att: MessageAttachment, targetUri: Uri) {
        scope.launch {
            try {
                val bytes = repository.downloadAttachment(att.id)
                withContext(Dispatchers.IO) {
                    context.contentResolver.openOutputStream(targetUri)?.use { it.write(bytes) }
                }
                setStatus("Saved ${att.fileName}.")
            } catch (e: Throwable) {
                setStatus(e.message ?: "Could not save attachment.", isError = true)
            }
        }
    }

    fun handleSseEvent(event: DmConversationEvent) {
        when (event) {
            is DmConversationEvent.Typing -> {
                if (!event.event.userId.equals(currentUserId, ignoreCase = true)) {
                    peerTyping = event.event.isTyping
                }
            }
            is DmConversationEvent.MessagesChanged -> {
                fetchUpdates()
                refreshActiveSearch()
            }
            is DmConversationEvent.ReadPositionChanged -> fetchUpdates()
            is DmConversationEvent.MessageChange -> {
                refreshChanged(event.messageId)
                pins.refresh()
                refreshActiveSearch()
            }
            is DmConversationEvent.AccessRevoked -> {
                pins.revoke(event.message)
                setStatus(event.message, isError = true)
            }
        }
    }
}

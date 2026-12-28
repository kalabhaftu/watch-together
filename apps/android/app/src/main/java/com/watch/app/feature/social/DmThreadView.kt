package com.watch.app.feature.social

import com.watch.app.core.design.WatchColors

import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.snapshotFlow
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import com.watch.app.core.contracts.DirectMessage
import com.watch.app.core.contracts.DirectMessageSummary
import com.watch.app.core.contracts.MessageAttachment
import com.watch.app.core.design.WatchBanner
import com.watch.app.core.design.WatchEmptyState
import com.watch.app.core.design.WatchIcons
import com.watch.app.core.design.WatchSecondaryButton
import com.watch.app.core.design.WatchTokens
import com.watch.app.core.network.SseConnectionState
import com.watch.app.core.offline.MessageOutboxStore
import com.watch.app.feature.chat.rememberChatListState
import com.watch.app.feature.shell.LocalWatchTabDataCache
import com.watch.app.feature.shell.TabDataKey
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

private val threadCacheKey = TabDataKey<Map<String, DmThreadSnapshot>>()

@Composable
fun DmThreadView(
    conversation: DirectMessageSummary,
    repository: DirectMessagesRepository,
    outboxStore: MessageOutboxStore,
    currentUserId: String,
    onStartCall: (String) -> Unit = {},
    showBackButton: Boolean = false,
    onBack: () -> Unit = {},
    onBlockPeer: suspend (peerId: String) -> Unit,
    onPeerBlocked: () -> Unit = {},
    onMessagesRead: () -> Unit = {},
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val chatListState = rememberChatListState()
    val convId = conversation.id
    val peer = conversation.peer
    val isReadOnly = peer.isDeleted

    val cache = LocalWatchTabDataCache.current
    val controller = remember(convId, currentUserId, isReadOnly, cache) {
        DmThreadController(
            conversationId = convId,
            currentUserId = currentUserId,
            isReadOnly = isReadOnly,
            repository = repository,
            outboxStore = outboxStore,
            scope = scope,
            onMessagesRead = onMessagesRead,
            cached = cache.read(threadCacheKey)?.get(convId),
        )
    }

    var confirmDeleteMessage by remember(convId) { mutableStateOf<DirectMessage?>(null) }
    var confirmBlockPeer by remember(convId) { mutableStateOf(false) }
    var previewImage by remember(convId) { mutableStateOf<MessageAttachment?>(null) }
    var pendingDownload by remember(convId) { mutableStateOf<MessageAttachment?>(null) }

    val allOutbox by outboxStore.entriesFlow.collectAsState(initial = emptyList())
    val pendingOutbox = remember(allOutbox, currentUserId, convId) {
        allOutbox.filter {
            it.expectedAccountId.equals(currentUserId, ignoreCase = true) &&
                it.scopeType == "dm" &&
                it.scopeId.equals(convId, ignoreCase = true)
        }
    }

    val pickAttachments = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.GetMultipleContents(),
    ) { uris: List<Uri> -> controller.addPickedUris(context, uris) }

    val saveAttachmentLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.CreateDocument("*/*"),
    ) { targetUri: Uri? ->
        val att = pendingDownload ?: return@rememberLauncherForActivityResult
        pendingDownload = null
        if (targetUri != null) controller.saveAttachmentToUri(context, att, targetUri)
    }

    fun saveThread(snapshot: DmThreadSnapshot) {
        val previous = cache.read(threadCacheKey).orEmpty()
        cache.write(threadCacheKey, (previous - convId + (convId to snapshot)).entries.toList().takeLast(8).associate { it.toPair() })
    }

    LaunchedEffect(controller) {
        snapshotFlow { if (controller.hasSnapshot) controller.snapshot() else null }.collect { snapshot ->
            if (snapshot != null) saveThread(snapshot)
            else {
                val previous = cache.read(threadCacheKey).orEmpty()
                if (convId in previous) cache.write(threadCacheKey, previous - convId)
            }
        }
    }
    DisposableEffect(controller) {
        onDispose { if (controller.hasSnapshot) saveThread(controller.snapshot()) }
    }
    LaunchedEffect(controller) { controller.loadInitial() }
    LaunchedEffect(controller, isReadOnly) {
        if (!isReadOnly) {
            while (true) {
                controller.pins.refresh()
                delay(30_000)
            }
        }
    }

    LaunchedEffect(controller.peerTyping) {
        if (controller.peerTyping) {
            delay(6_000)
            controller.peerTyping = false
        }
    }

    LaunchedEffect(controller.draft, isReadOnly) {
        if (isReadOnly || controller.draft.isEmpty()) return@LaunchedEffect
        delay(3_500)
        runCatching { repository.setTyping(convId, false) }
    }

    DisposableEffect(convId) {
        var connectedOnce = false
        val job = repository.subscribeConversationEvents(
            scope = scope,
            conversationId = convId,
            onState = { state ->
                if (state == SseConnectionState.CONNECTED) {
                    if (connectedOnce) {
                        controller.fetchUpdates()
                        controller.refreshChanged(null)
                    } else {
                        connectedOnce = true
                    }
                    controller.pins.refresh()
                }
            },
            onEvent = controller::handleSseEvent,
        )
        onDispose {
            job.cancel()
            if (!isReadOnly) {
                scope.launch { runCatching { repository.setTyping(convId, false) } }
            }
        }
    }

    Column(modifier = Modifier.fillMaxSize().background(WatchTokens.colorBackground)) {
        DmThreadHeader(
            peer = peer,
            photoUrl = if (isReadOnly) null else controller.photoBaseUrl?.let { "$it/${peer.id}" },
            showBackButton = showBackButton,
            onBack = onBack,
            onStartCall = onStartCall,
            onToggleSearch = controller::toggleSearch,
            onRequestBlock = { confirmBlockPeer = true },
        )

        controller.bannerMessage?.let { msg ->
            Box(modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp)) {
                WatchBanner(message = msg, isError = controller.bannerIsError)
            }
        }

        if (!isReadOnly) DirectMessagePinsPanel(controller.pins)

        if (controller.showSearch) {
            DmSearchBar(
                query = controller.searchQuery,
                searching = controller.searching,
                onQueryChange = { controller.searchQuery = it },
                onSearch = { controller.runSearch(loadMore = false) },
                onClear = controller::clearSearch,
            )
        }

        Box(modifier = Modifier.weight(1f).fillMaxWidth()) {
            when {
                controller.searchActive -> LazyColumn(
                    modifier = Modifier.fillMaxSize(),
                    contentPadding = PaddingValues(12.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    if (controller.searchResults.isEmpty() && !controller.searching) {
                        item {
                            WatchEmptyState(
                                title = "No matching messages",
                                description = "Try a different keyword from this conversation.",
                                icon = WatchIcons.Search01,
                            )
                        }
                    }
                    items(controller.searchResults, key = { "sr:${it.id}" }) { msg ->
                        DmMessageBubble(
                            message = msg,
                            isOwn = msg.sender.userId.equals(currentUserId, ignoreCase = true),
                            isReadOnly = true,
                            peerReadSequence = controller.peerReadSequence,
                            reactions = controller.reactionsByMessage[msg.id.lowercase()].orEmpty(),
                            attachmentBaseUrl = controller.attachmentBaseUrl,
                            onReply = {},
                            onToggleReaction = { _, _ -> },
                            onSaveEdit = {},
                            onRequestDelete = {},
                            onPreviewImage = { previewImage = it },
                            onDownloadAttachment = { att ->
                                pendingDownload = att
                                saveAttachmentLauncher.launch(att.fileName)
                            },
                        )
                    }
                    if (controller.searchNextCursor != null) {
                        item {
                            WatchSecondaryButton(
                                text = "Load more results",
                                modifier = Modifier.fillMaxWidth(),
                                onClick = { controller.runSearch(loadMore = true) },
                            )
                        }
                    }
                }

                controller.loading && controller.messages.isEmpty() -> Box(
                    Modifier.fillMaxSize(),
                    contentAlignment = Alignment.Center,
                ) {
                    CircularProgressIndicator(color = WatchTokens.colorTextPrimary)
                }

                controller.messages.isEmpty() && pendingOutbox.isEmpty() -> Box(
                    Modifier.fillMaxSize().padding(16.dp),
                    contentAlignment = Alignment.Center,
                ) {
                    WatchEmptyState(
                        title = "Say hello",
                        description = "Messages with ${peer.displayName} will appear here.",
                        icon = WatchIcons.Message01,
                    )
                }

                else -> LazyColumn(
                    state = chatListState,
                    modifier = Modifier.fillMaxSize(),
                    reverseLayout = true,
                    contentPadding = PaddingValues(12.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    items(pendingOutbox.reversed(), key = { "outbox:${it.clientMessageId}" }) { entry ->
                        OutboxPendingCard(
                            entry = entry,
                            busy = controller.sending,
                            onRetry = { controller.sendOutboxEntry(entry) },
                            onRemove = { controller.removeOutboxEntry(entry.clientMessageId) },
                        )
                    }
                    items(controller.messages, key = { it.id }) { msg ->
                        DmMessageBubble(
                            message = msg,
                            isOwn = msg.sender.userId.equals(currentUserId, ignoreCase = true),
                            isReadOnly = isReadOnly,
                            pinned = controller.pins.isPinned(msg.id),
                            pinEnabled = controller.pins.loaded && controller.pins.pending == null &&
                                (controller.pins.isPinned(msg.id) || controller.pins.pins.size < MAX_DIRECT_MESSAGE_PINS),
                            onTogglePin = { controller.pins.toggle(msg, !controller.pins.isPinned(msg.id)) },
                            peerReadSequence = controller.peerReadSequence,
                            reactions = controller.reactionsByMessage[msg.id.lowercase()].orEmpty(),
                            attachmentBaseUrl = controller.attachmentBaseUrl,
                            onReply = { controller.replyTarget = msg },
                            onToggleReaction = { emoji, active ->
                                controller.toggleReaction(msg.id, emoji, active)
                            },
                            onSaveEdit = { newContent -> controller.saveEdit(msg.id, newContent) },
                            onRequestDelete = { confirmDeleteMessage = msg },
                            onPreviewImage = { previewImage = it },
                            onDownloadAttachment = { att ->
                                pendingDownload = att
                                saveAttachmentLauncher.launch(att.fileName)
                            },
                        )
                    }
                    if (controller.nextCursor != null) {
                        item(key = "load_older") {
                            WatchSecondaryButton(
                                text = if (controller.loadingOlder) "Loading…" else "Load older messages",
                                busy = controller.loadingOlder,
                                modifier = Modifier.fillMaxWidth(),
                                onClick = controller::loadOlder,
                            )
                        }
                    }
                }
            }
        }

        if (controller.peerTyping && !isReadOnly) {
            Text(
                text = "${peer.displayName} is typing…",
                style = MaterialTheme.typography.bodySmall,
                color = WatchColors.textSecondary,
                modifier = Modifier.padding(horizontal = 16.dp, vertical = 4.dp),
            )
        }

        HorizontalDivider(color = WatchTokens.colorBorder)

        if (isReadOnly) {
            Text(
                text = "This account was deleted. Message history is read-only.",
                style = MaterialTheme.typography.bodySmall,
                color = WatchColors.textMuted,
                modifier = Modifier.fillMaxWidth().background(WatchTokens.colorSurface).padding(14.dp),
            )
        } else {
            DmComposerBar(
                peerDisplayName = peer.displayName,
                draft = controller.draft,
                replyTarget = controller.replyTarget,
                pendingAttachments = controller.pendingAttachments,
                attachmentBusy = controller.attachmentBusy,
                sending = controller.sending,
                onDraftChange = controller::updateDraft,
                onCancelReply = { controller.replyTarget = null },
                onPickAttachments = { pickAttachments.launch("*/*") },
                onRemoveAttachment = controller::removePendingAttachment,
                onRetryAttachment = { id -> controller.retryAttachment(context, id) },
                onSend = { controller.sendDraft(context) },
            )
        }
    }

    confirmDeleteMessage?.let { target ->
        DmDeleteMessageDialog(
            onConfirm = {
                confirmDeleteMessage = null
                controller.deleteMessage(target.id)
            },
            onDismiss = { confirmDeleteMessage = null },
        )
    }

    if (confirmBlockPeer) {
        DmBlockPeerDialog(
            peer = peer,
            onConfirm = {
                confirmBlockPeer = false
                scope.launch {
                    runCatching { onBlockPeer(peer.id) }
                        .onSuccess { onPeerBlocked() }
                        .onFailure { controller.setStatus(it.message ?: "Block failed.", isError = true) }
                }
            },
            onDismiss = { confirmBlockPeer = false },
        )
    }

    previewImage?.let { att ->
        DmImagePreviewDialog(
            attachment = att,
            attachmentBaseUrl = controller.attachmentBaseUrl,
            onDownload = {
                previewImage = null
                pendingDownload = att
                saveAttachmentLauncher.launch(att.fileName)
            },
            onDismiss = { previewImage = null },
        )
    }
}

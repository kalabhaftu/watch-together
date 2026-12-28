package com.watch.app.feature.chat

import com.watch.app.core.design.WatchColors

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.relocation.BringIntoViewRequester
import androidx.compose.foundation.relocation.bringIntoViewRequester
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.FilterChip
import androidx.compose.material3.IconToggleButton
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import com.watch.app.core.contracts.MessageAttachment
import com.watch.app.core.contracts.ReactionCount
import com.watch.app.core.contracts.RoomMessage
import com.watch.app.core.contracts.RoomMember
import com.watch.app.core.contracts.RoomMessagePin
import com.watch.app.core.design.WatchAvatar
import com.watch.app.core.design.WatchBanner
import com.watch.app.core.design.WatchIcon
import com.watch.app.core.design.WatchIcons
import com.watch.app.core.design.WatchPrimaryButton
import com.watch.app.core.design.WatchSecondaryButton
import com.watch.app.core.design.WatchSurfaceCard
import com.watch.app.core.design.WatchTextField
import com.watch.app.core.design.WatchTokens
import com.watch.app.core.network.ApiException
import com.watch.app.core.offline.isRetryableOutboxSendFailure
import com.watch.app.core.network.SseConnectionState
import com.watch.app.core.offline.MessageOutboxStore
import com.watch.app.core.offline.OutboxMessageEntry
import kotlinx.coroutines.launch
import kotlinx.coroutines.delay
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.util.UUID

private val QUICK_REACTION_EMOJIS = listOf("👍", "❤️", "😂", "🎉", "😮", "👀")

@Composable
internal fun RoomChatPanel(
    roomId: String,
    currentUserId: String,
    mentionMembers: List<RoomMember>,
    isOwner: Boolean,
    chatEnabled: Boolean,
    playbackAvailable: Boolean,
    sseState: SseConnectionState,
    refreshSignal: Int,
    typingLabel: String?,
    photoBaseUrl: String?,
    repository: RoomChatRepository,
    session: RoomChatSession,
    outboxStore: MessageOutboxStore,
    modifier: Modifier = Modifier,
    historyHeight: Dp? = null,
    viewing: Boolean = true,
    readRefreshSignal: Int = 0,
    mutationRefreshSignal: Int = 0,
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val listState = session.list
    val allOutbox by outboxStore.entriesFlow.collectAsState(initial = emptyList())
    val pendingForRoom = remember(allOutbox, roomId, currentUserId) {
        allOutbox.filter {
            it.scopeType == "room" &&
                it.scopeId.equals(roomId, ignoreCase = true) &&
                it.expectedAccountId.equals(currentUserId, ignoreCase = true)
        }
    }

    val history = session.history
    val messages = history.messages
    val nextCursor = history.olderCursor
    val historyLoaded = history.loaded
    val viewport = session.viewport
    RoomChatViewportEffects(viewport, currentUserId, messages, listState)
    var reactions by remember(roomId) { mutableStateOf<Map<String, List<ReactionCount>>>(emptyMap()) }
    var pins by remember(roomId) { mutableStateOf<List<RoomMessagePin>>(emptyList()) }
    val messageActions = remember(roomId) { RoomChatMessageActionState() }
    var reactionRevision by remember(roomId) { androidx.compose.runtime.mutableIntStateOf(0) }
    var draft by session.draft
    val draftEditor = rememberMessageDraftEditor(draft)
    var typingSent by remember(roomId) { mutableStateOf(false) }
    var composerFocused by remember(roomId) { mutableStateOf(false) }
    val composerPosition = remember(roomId) { BringIntoViewRequester() }
    LaunchedEffect(composerFocused) {
        if (composerFocused) {
            delay(300)
            composerPosition.bringIntoView()
        }
    }
    var replyTarget by session.replyTarget
    var editingTarget by remember(roomId) { mutableStateOf<RoomMessage?>(null) }
    var deletingTarget by remember(roomId) { mutableStateOf<RoomMessage?>(null) }
    var editDraft by remember { mutableStateOf("") }
    var reportTarget by remember { mutableStateOf<RoomMessage?>(null) }
    val attachments = session.attachments

    var showPins by remember { mutableStateOf(false) }
    var showSearch by remember { mutableStateOf(false) }
    var showEmojiBar by remember { mutableStateOf(false) }
    var pendingDownload by remember(roomId) { mutableStateOf<MessageAttachment?>(null) }
    var attachmentOrigin by remember { mutableStateOf<String?>(null) }
    var feedback by remember { mutableStateOf<String?>(null) }
    var actionNotice by remember(roomId) { mutableStateOf<String?>(null) }
    var sending by remember(roomId) { mutableStateOf(false) }
    var includePlaybackTime by session.includePlaybackTime
    LaunchedEffect(playbackAvailable) {
        if (!playbackAvailable) includePlaybackTime = false
    }
    val playbackTimes = rememberRoomChatPlaybackTimes(
        roomId, messages.filter { it.deletedAt == null }.map { it.id }, repository,
    )
    val readCounts = rememberRoomChatReadCounts(roomId, currentUserId, messages, listState, viewing, readRefreshSignal, repository.messageReads)
    val historyExhausted = historyLoaded && nextCursor == null
    val activity = rememberRoomPlaybackActivity(
        roomId, messages, historyExhausted, refreshSignal, repository::loadPlaybackActivity,
    )
    val timeline = mergeRoomChatTimeline(messages, activity.events, historyExhausted)

    LaunchedEffect(roomId, messages.map { it.id }, refreshSignal, mutationRefreshSignal, reactionRevision) {
        val ids = messages.filter { it.deletedAt == null }.map { it.id }
        try {
            reactions = loadRoomChatReactions(roomId, ids, repository)
        } catch (e: kotlinx.coroutines.CancellationException) {
            throw e
        } catch (e: Exception) {
            messageActions.showError(e.message ?: "Reactions could not be refreshed.")
        }
    }

    val saveAttachment = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("application/octet-stream")) { uri ->
        val attachment = pendingDownload
        pendingDownload = null
        if (uri != null && attachment != null) {
            scope.launch {
                runCatching {
                    val bytes = repository.downloadAttachmentBytes(attachment.id)
                    withContext(Dispatchers.IO) {
                        val stream = context.contentResolver.openOutputStream(uri) ?: error("Could not open the selected destination.")
                        stream.use { it.write(bytes) }
                    }
                }.onSuccess { feedback = "Saved ${attachment.fileName}." }
                    .onFailure { feedback = it.message ?: "Could not save the attachment." }
            }
        }
    }

    fun loadLatest(reconcile: Boolean = true) {
        scope.launch {
            try {
                history.refresh()
                if (reconcile) history.reconcile()
                try {
                    pins = repository.listPins(roomId)
                } catch (e: kotlinx.coroutines.CancellationException) {
                    throw e
                } catch (e: Exception) {
                    messageActions.showError(e.message ?: "Pinned messages could not be refreshed.")
                }
                attachmentOrigin = runCatching { repository.attachmentUrl("") }.getOrNull()?.trimEnd('/')
            } catch (e: kotlinx.coroutines.CancellationException) {
                throw e
            } catch (e: Exception) {
                feedback = e.message ?: "Chat could not be refreshed."
            }
        }
    }

    fun changePin(messageId: String, pinned: Boolean) {
        scope.launch {
            messageActions.run(messageId, "The pin could not be changed.", {
                if (pinned) repository.pinMessage(roomId, messageId)
                else repository.unpinMessage(roomId, messageId)
            }) { loadLatest() }
        }
    }

    LaunchedEffect(roomId, refreshSignal) { loadLatest(reconcile = false) }
    LaunchedEffect(roomId, mutationRefreshSignal) {
        if (mutationRefreshSignal > 0) loadLatest()
    }

    LaunchedEffect(roomId, draft, chatEnabled) {
        if (chatEnabled) {
            if (draft.isBlank()) {
                if (typingSent) {
                    repository.sendTyping(roomId, false)
                    typingSent = false
                }
            } else {
                delay(300)
                if (!typingSent) {
                    repository.sendTyping(roomId, true)
                    typingSent = true
                }
                delay(3_000)
                repository.sendTyping(roomId, false)
                typingSent = false
            }
        }
    }

    val attachLauncher = rememberLauncherForActivityResult(ActivityResultContracts.GetMultipleContents()) { uris ->
        if (uris.isNotEmpty()) scope.launch { attachments.add(context, uris)?.let { feedback = it } }
    }

    fun sendCurrent() {
        if (sending || attachments.busy) return
        val text = draft.trim()
        if (text.isEmpty() && attachments.items.isEmpty()) return
        val clientId = UUID.randomUUID().toString()
        val replyId = replyTarget?.id
        val captureTime = includePlaybackTime && playbackAvailable
        sending = true
        scope.launch {
            var enqueued = false
            try {
                val attachIds = attachments.uploadAll(context, roomId, repository).map { it.id }
                val entry = OutboxMessageEntry(
                    clientMessageId = clientId,
                    expectedAccountId = currentUserId.lowercase(),
                    scopeType = "room",
                    scopeId = roomId,
                    content = text,
                    replyToMessageId = replyId,
                    attachmentIds = attachIds,
                    includePlaybackTime = captureTime,
                )
                outboxStore.enqueue(entry)
                enqueued = true
                if (draft.trim() == text) draft = ""
                if (replyTarget?.id == replyId) replyTarget = null
                attachments.removeSubmitted(attachIds)
                includePlaybackTime = false
                repository.sendMessage(roomId, text, clientId, currentUserId.lowercase(), replyId, attachIds, captureTime)
                viewport.followLatest()
                outboxStore.remove(clientId)
                runCatching { repository.sendTyping(roomId, false) }
                loadLatest()
            } catch (e: ApiException) {
                if (enqueued) outboxStore.markFailed(clientId, e.message, isRetryableOutboxSendFailure(e.status))
                feedback = e.message
            } catch (cancel: kotlinx.coroutines.CancellationException) {
                throw cancel
            } catch (e: Exception) {
                feedback = e.message ?: "Could not save the pending message."
            } finally {
                sending = false
            }
        }
    }

    var showChatSettings by remember(roomId) { mutableStateOf(false) }
    Column(
        modifier = modifier
            .then(if (historyHeight == null) Modifier.fillMaxSize() else Modifier.fillMaxWidth())
            .background(WatchTokens.colorSurface)
            .padding(12.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween,
        ) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("Chat", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
                val dotColor = when (sseState) {
                    SseConnectionState.CONNECTED -> WatchTokens.colorSuccess
                    SseConnectionState.RECONNECTING, SseConnectionState.CONNECTING -> WatchTokens.colorWarning
                    SseConnectionState.CLOSED -> WatchTokens.colorError
                }
                Box(Modifier.size(7.dp).clip(CircleShape).background(dotColor))
            }
            Row {
                IconButton(onClick = { showPins = !showPins }, modifier = Modifier.size(40.dp)) {
                    WatchIcon(WatchIcons.Pin, "Pinned messages (${pins.size})", size = 18.dp)
                }
                IconButton(onClick = { showSearch = !showSearch }, modifier = Modifier.size(40.dp)) {
                    WatchIcon(WatchIcons.Search01, "Search chat", size = 18.dp)
                }
                Box {
                    IconButton(onClick = { showChatSettings = true }, modifier = Modifier.size(40.dp)) {
                        WatchIcon(WatchIcons.MoreHorizontal, "Chat settings", size = 18.dp)
                    }
                    DropdownMenu(expanded = showChatSettings, onDismissRequest = { showChatSettings = false }) {
                        Box(Modifier.widthIn(min = 240.dp, max = 280.dp).padding(horizontal = 12.dp, vertical = 8.dp)) {
                            NotificationSoundToggle()
                        }
                    }
                }
            }
        }

        if (feedback != null) {
            WatchBanner(message = feedback!!, isError = true)
        }
        messageActions.error?.let { error ->
            Row(verticalAlignment = Alignment.CenterVertically) {
                WatchBanner(message = error, isError = true, modifier = Modifier.weight(1f))
                TextButton(onClick = messageActions::clearError) { Text("Dismiss") }
            }
        }
        actionNotice?.let { notice ->
            Row(verticalAlignment = Alignment.CenterVertically) {
                WatchBanner(message = notice, modifier = Modifier.weight(1f))
                TextButton(onClick = { actionNotice = null }) { Text("Dismiss") }
            }
        }
        if (showPins) {
            WatchSurfaceCard {
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text("Pinned (${pins.size})", style = MaterialTheme.typography.titleSmall)
                    if (pins.isEmpty()) Text("No pinned messages.", style = MaterialTheme.typography.bodySmall, color = WatchColors.textMuted)
                    pins.forEach { pin ->
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                            Text(
                                "${pin.message.sender.displayName}: ${pin.message.content}",
                                maxLines = 2,
                                overflow = TextOverflow.Ellipsis,
                                style = MaterialTheme.typography.bodySmall,
                                modifier = Modifier.weight(1f),
                            )
                            if (isOwner) {
                                TextButton(
                                    enabled = pin.message.id.lowercase() !in messageActions.pendingIds,
                                    onClick = { changePin(pin.message.id, false) },
                                ) { Text("Unpin", color = WatchColors.textSecondary) }
                            }
                        }
                    }
                }
            }
        }

        if (showSearch) {
            RoomMessageSearchPanel(
                roomId = roomId,
                repository = repository,
                onReply = { replyTarget = it; showSearch = false },
            )
        }

        LazyColumn(
            state = listState,
            modifier = (if (historyHeight == null) Modifier.weight(1f) else Modifier.height(historyHeight))
                .fillMaxWidth(),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            if (nextCursor != null) {
                item {
                    WatchSecondaryButton(
                        text = "Load older messages",
                        onClick = {
                            scope.launch {
                                try {
                                    history.loadOlder()
                                } catch (e: kotlinx.coroutines.CancellationException) {
                                    throw e
                                } catch (e: Exception) {
                                    feedback = e.message ?: "Older messages could not be loaded."
                                }
                            }
                        },
                        modifier = Modifier.fillMaxWidth(),
                    )
                }
            }
            if (historyExhausted && activity.hasOlder) {
                item {
                    WatchSecondaryButton(
                        text = "Load older playback activity",
                        enabled = !activity.loadingOlder,
                        onClick = activity::loadOlder,
                        modifier = Modifier.fillMaxWidth(),
                    )
                }
            }
            items(timeline, key = { it.key }) { item ->
                if (item is RoomChatTimelineItem.Activity) {
                    RoomPlaybackActivityItem(item.event)
                    return@items
                }
                val msg = (item as RoomChatTimelineItem.Message).message
                val isOwn = msg.sender.userId.equals(currentUserId, ignoreCase = true)
                val msgReactions = reactions[msg.id.lowercase()].orEmpty()
                val isPinned = pins.any { it.message.id.equals(msg.id, ignoreCase = true) }
                RoomChatMessageRow(
                    message = msg,
                    playbackTimeMs = playbackTimes[msg.id.lowercase()],
                    isOwn = isOwn,
                    isOwner = isOwner,
                    canDelete = canDeleteRoomMessage(isOwn, isOwner, currentUserId, msg.sender.userId, mentionMembers),
                    canSend = chatEnabled,
                    isPinned = isPinned,
                    actionPending = msg.id.lowercase() in messageActions.pendingIds,
                    reactions = msgReactions,
                    readCount = readCounts[msg.id.lowercase()],
                    avatarUrl = photoBaseUrl?.let { "$it/${msg.sender.userId}" },
                    attachmentOrigin = attachmentOrigin,
                    onReact = { emoji, active ->
                        scope.launch {
                            messageActions.run(msg.id, "The reaction could not be changed.", {
                                repository.setReaction(roomId, msg.id, emoji, active)
                            }) { reactionRevision++ }
                        }
                    },
                    onReply = { replyTarget = msg },
                    onPin = { changePin(msg.id, !isPinned) },
                    onEdit = {
                        messageActions.clearError()
                        editingTarget = msg
                        editDraft = msg.content
                    },
                    onDelete = { messageActions.clearError(); deletingTarget = msg },
                    onReport = { messageActions.clearError(); reportTarget = msg },
                    onCopy = {
                        val cm = context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                        cm.setPrimaryClip(ClipData.newPlainText("Message", msg.content))
                    },
                    onDownloadAttachment = { att ->
                        pendingDownload = att
                        saveAttachment.launch(att.fileName)
                    },
                )
            }
        }

        if (viewport.unreadCount > 0) {
            TextButton(onClick = { scope.launch { viewport.jumpToLatest() } }) {
                Text(viewport.unreadCount.toString() + (if (viewport.unreadCount == 1) " new message" else " new messages") + " · Jump to latest")
            }
        }

        if (pendingForRoom.isNotEmpty()) {
            WatchSurfaceCard {
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text("Pending (${pendingForRoom.size})", style = MaterialTheme.typography.labelMedium)
                    pendingForRoom.forEach { entry ->
                        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween) {
                            Text(entry.content.ifBlank { "[Attachment]" }, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f))
                            Row {
                                TextButton(onClick = {
                                    scope.launch {
                                        runCatching {
                                            repository.sendMessage(
                                                roomId,
                                                entry.content,
                                                entry.clientMessageId,
                                                entry.expectedAccountId,
                                                entry.replyToMessageId,
                                                entry.attachmentIds,
                                                entry.includePlaybackTime,
                                            )
                                        }.onSuccess {
                                            viewport.followLatest()
                                            outboxStore.remove(entry.clientMessageId)
                                            loadLatest()
                                        }.onFailure {
                                            outboxStore.markFailed(entry.clientMessageId, it.message ?: "Retry failed")
                                        }
                                    }
                                }) { Text("Retry") }
                                TextButton(onClick = { scope.launch { outboxStore.remove(entry.clientMessageId) } }) {
                                    Text("Remove", color = WatchTokens.colorError)
                                }
                            }
                        }
                    }
                }
            }
        }

        if (!typingLabel.isNullOrBlank()) {
            Text(typingLabel, style = MaterialTheme.typography.bodySmall, color = WatchColors.textSecondary)
        }

        if (replyTarget != null) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(WatchTokens.colorElevated, RoundedCornerShape(8.dp))
                    .padding(horizontal = 10.dp, vertical = 6.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text("Replying to ${replyTarget!!.sender.displayName}: ${replyTarget!!.content}", maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f), style = MaterialTheme.typography.bodySmall)
                IconButton(onClick = { replyTarget = null }, modifier = Modifier.size(28.dp)) {
                    WatchIcon(WatchIcons.Cancel01, "Cancel reply", size = 16.dp)
                }
            }
        }

        RoomAttachmentDraftRow(
            drafts = attachments.items,
            enabled = !sending && !attachments.busy,
            onRemove = { id ->
                attachments.remove(id)?.let { uploaded ->
                    scope.launch { runCatching { repository.deletePendingAttachment(uploaded.id) } }
                }
            },
            onRetry = { id ->
                scope.launch {
                    try {
                        attachments.upload(context, roomId, repository, id)
                    } catch (cancel: kotlinx.coroutines.CancellationException) {
                        throw cancel
                    } catch (e: Exception) {
                        feedback = e.message ?: "Attachment upload failed."
                    }
                }
            },
        )

        if (showEmojiBar) {
            MessageEmojiPicker(
                onSelect = { emoji -> draftEditor.insert(emoji) { draft = it } },
                onDismiss = { showEmojiBar = false },
            )
        }

        if (!chatEnabled) {
            WatchBanner(message = "Room chat is disabled by the owner.")
        } else {
            if (composerFocused && !sending) {
                RoomMentionSuggestions(draftEditor, mentionMembers) { draft = it }
            }
            Box(Modifier.bringIntoViewRequester(composerPosition).padding(bottom = 8.dp)) {
                MessageComposerFrame { interactionSource ->
                    ComposerIconButton(
                        WatchIcons.Paperclip, "Attach files", { attachLauncher.launch("*/*") },
                        enabled = !sending && !attachments.busy && attachments.items.size < MAX_ROOM_ATTACHMENTS,
                    )
                    MessageDraftField(
                        editor = draftEditor,
                        onChange = { draft = it },
                        interactionSource = interactionSource,
                        label = "Message or @mention",
                        maxLines = 3,
                        modifier = Modifier.weight(1f).onFocusChanged { composerFocused = it.isFocused },
                    )
                    if (playbackAvailable) {
                        ComposerIconButton(WatchIcons.TimeQuarter, "Include room playback time",
                            { includePlaybackTime = !includePlaybackTime }, highlighted = includePlaybackTime)
                    }
                    ComposerEmojiButton { showEmojiBar = !showEmojiBar }
                    ComposerIconButton(
                        icon = WatchIcons.Sent,
                        label = "Send message",
                        onClick = ::sendCurrent,
                        enabled = !sending && !attachments.busy && (draft.trim().isNotEmpty() || attachments.items.isNotEmpty()),
                        send = true,
                    )
                }
            }
        }
    }

    if (deletingTarget != null) {
        val target = deletingTarget!!
        val pending = target.id.lowercase() in messageActions.pendingIds
        AlertDialog(
            onDismissRequest = { if (!pending) deletingTarget = null },
            containerColor = WatchTokens.colorSurface,
            title = { Text("Delete message?") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("This message will be deleted for everyone in the room.")
                    messageActions.error?.let { Text(it, color = WatchTokens.colorError) }
                }
            },
            confirmButton = {
                WatchPrimaryButton(text = "Delete", busy = pending, onClick = {
                    scope.launch {
                        messageActions.run(target.id, "The message could not be deleted.", {
                            repository.deleteMessage(roomId, target.id)
                        }) { deletingTarget = null; loadLatest(); reactionRevision++ }
                    }
                })
            },
            dismissButton = { TextButton(enabled = !pending, onClick = { deletingTarget = null; messageActions.clearError() }) { Text("Cancel") } },
        )
    }

    if (editingTarget != null) {
        val target = editingTarget!!
        val pending = target.id.lowercase() in messageActions.pendingIds
        AlertDialog(
            onDismissRequest = { if (!pending) { editingTarget = null; messageActions.clearError() } },
            containerColor = WatchTokens.colorSurface,
            title = { Text("Edit message") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    WatchTextField(value = editDraft, onValueChange = { editDraft = it }, label = "Message", singleLine = false, maxLines = 4)
                    messageActions.error?.let { Text(it, color = WatchTokens.colorError) }
                }
            },
            confirmButton = {
                WatchPrimaryButton(text = "Save", busy = pending, enabled = editDraft.isNotBlank(), onClick = {
                    scope.launch {
                        messageActions.run(target.id, "The message could not be edited.", {
                            repository.editMessage(roomId, target.id, editDraft.trim(), currentUserId.lowercase())
                            Unit
                        }) { editingTarget = null; loadLatest() }
                    }
                })
            },
            dismissButton = { TextButton(enabled = !pending, onClick = { editingTarget = null; messageActions.clearError() }) { Text("Cancel") } },
        )
    }

    if (reportTarget != null) {
        val target = reportTarget!!
        val pending = target.id.lowercase() in messageActions.pendingIds
        var reason by remember { mutableStateOf("spam") }
        var details by remember { mutableStateOf("") }
        AlertDialog(
            onDismissRequest = { if (!pending) { reportTarget = null; messageActions.clearError() } },
            containerColor = WatchTokens.colorSurface,
            title = { Text("Report message") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        listOf("spam", "harassment", "inappropriate", "other").forEach { r ->
                            FilterChip(selected = reason == r, onClick = { reason = r }, label = { Text(r) })
                        }
                    }
                    WatchTextField(value = details, onValueChange = { details = it }, label = "Details (optional)")
                    messageActions.error?.let { Text(it, color = WatchTokens.colorError) }
                }
            },
            confirmButton = {
                WatchPrimaryButton(text = "Submit report", busy = pending, onClick = {
                    scope.launch {
                        messageActions.run(target.id, "The report could not be submitted.", {
                            repository.reportMessage(roomId, target.id, reason, details)
                        }) { reportTarget = null; actionNotice = "Report submitted." }
                    }
                })
            },
            dismissButton = { TextButton(enabled = !pending, onClick = { reportTarget = null; messageActions.clearError() }) { Text("Cancel") } },
        )
    }
}

@Composable
private fun RoomChatMessageRow(
    message: RoomMessage,
    playbackTimeMs: Long?,
    isOwn: Boolean,
    isOwner: Boolean,
    canDelete: Boolean,
    canSend: Boolean,
    isPinned: Boolean,
    actionPending: Boolean,
    reactions: List<ReactionCount>,
    readCount: Int?,
    avatarUrl: String?,
    attachmentOrigin: String?,
    onReact: (String, Boolean) -> Unit,
    onReply: () -> Unit,
    onPin: () -> Unit,
    onEdit: () -> Unit,
    onDelete: () -> Unit,
    onReport: () -> Unit,
    onCopy: () -> Unit,
    onDownloadAttachment: (MessageAttachment) -> Unit,
) {
    var menuExpanded by remember { mutableStateOf(false) }

    Column(
        modifier = Modifier.fillMaxWidth(),
        horizontalAlignment = if (isOwn) Alignment.End else Alignment.Start,
    ) {
        Row(
            verticalAlignment = Alignment.Top,
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            modifier = Modifier.widthIn(max = 320.dp),
        ) {
            if (!isOwn) {
                WatchAvatar(displayName = message.sender.displayName, photoUrl = avatarUrl, size = 28.dp)
            }
            Surface(
                shape = RoundedCornerShape(12.dp),
                color = if (isOwn) WatchTokens.colorElevated else WatchTokens.colorSurface,
                border = BorderStroke(1.dp, WatchTokens.colorBorder),
            ) {
                Column(Modifier.padding(horizontal = 10.dp, vertical = 8.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        Text(message.sender.displayName, style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.SemiBold)
                        if (message.editedAt != null && message.deletedAt == null) {
                            Text("edited", style = MaterialTheme.typography.labelSmall, color = WatchColors.textMuted)
                        }
                        if (message.deletedAt == null) {
                            Box {
                                IconButton(onClick = { menuExpanded = true }, modifier = Modifier.size(22.dp)) {
                                    WatchIcon(WatchIcons.MoreHorizontal, "Message actions", size = 14.dp, tint = WatchColors.textMuted)
                                }
                                DropdownMenu(
                                    expanded = menuExpanded,
                                    onDismissRequest = { menuExpanded = false },
                                    containerColor = WatchTokens.colorElevated,
                                ) {
                                    Row(Modifier.padding(horizontal = 8.dp)) {
                                        QUICK_REACTION_EMOJIS.forEach { emoji ->
                                            val existing = reactions.firstOrNull { it.emoji == emoji }?.reactedByMe == true
                                            TextButton(
                                                enabled = !actionPending,
                                                onClick = { menuExpanded = false; onReact(emoji, !existing) },
                                                modifier = Modifier.size(34.dp),
                                                contentPadding = PaddingValues(0.dp),
                                            ) { Text(emoji) }
                                        }
                                    }
                                    DropdownMenuItem(enabled = canSend && !actionPending, text = { Text("Reply") }, leadingIcon = { WatchIcon(WatchIcons.Reply, null) },
                                        onClick = { menuExpanded = false; onReply() })
                                    if (isOwner) {
                                        DropdownMenuItem(enabled = !actionPending, text = { Text(if (isPinned) "Unpin message" else "Pin message") }, leadingIcon = { WatchIcon(WatchIcons.Pin, null) },
                                            onClick = { menuExpanded = false; onPin() })
                                    }
                                    if (isOwn && canSend) {
                                        DropdownMenuItem(enabled = !actionPending, text = { Text("Edit message") }, leadingIcon = { WatchIcon(WatchIcons.PencilEdit01, null) },
                                            onClick = { menuExpanded = false; onEdit() })
                                    }
                                    if (canDelete) {
                                        DropdownMenuItem(enabled = !actionPending, text = { Text("Delete message", color = WatchTokens.colorError) },
                                            leadingIcon = { WatchIcon(WatchIcons.Delete02, null, tint = WatchTokens.colorError) },
                                            onClick = { menuExpanded = false; onDelete() })
                                    }
                                    if (!isOwn) {
                                        DropdownMenuItem(enabled = !actionPending, text = { Text("Report message") }, leadingIcon = { WatchIcon(WatchIcons.Flag01, null) },
                                            onClick = { menuExpanded = false; onReport() })
                                    }
                                    if (message.content.isNotBlank()) {
                                        DropdownMenuItem(text = { Text("Copy message") }, leadingIcon = { WatchIcon(WatchIcons.Copy01, null) },
                                            onClick = { menuExpanded = false; onCopy() })
                                    }
                                }
                            }
                        }
                    }

                    message.replyTo?.let { reply ->
                        Surface(
                            shape = RoundedCornerShape(6.dp),
                            color = WatchTokens.colorBackground,
                        ) {
                            Text(
                                "↳ ${reply.senderDisplayName}: ${reply.excerpt ?: "[Attachment]"}",
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                                style = MaterialTheme.typography.bodySmall,
                                color = WatchColors.textMuted,
                                modifier = Modifier.padding(horizontal = 6.dp, vertical = 3.dp),
                            )
                        }
                    }

                    if (message.deletedAt != null) {
                        Text("Message deleted", style = MaterialTheme.typography.bodySmall, color = WatchColors.textMuted)
                    } else {
                        if (playbackTimeMs != null) {
                            Text(
                                "Playback ${roomChatPlaybackTimeLabel(playbackTimeMs)}",
                                style = MaterialTheme.typography.labelSmall,
                                color = WatchColors.textMuted,
                            )
                        }
                        if (message.content.isNotBlank()) {
                            MessageLinkedText(message.content, style = MaterialTheme.typography.bodyMedium)
                        }
                        message.attachments.forEach { att ->
                            if (att.isImage && attachmentOrigin != null) {
                                AsyncImage(
                                    model = "$attachmentOrigin/${att.id}",
                                    contentDescription = att.fileName,
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .heightIn(max = 180.dp)
                                        .clip(RoundedCornerShape(8.dp))
                                        .clickable { onDownloadAttachment(att) },
                                    contentScale = ContentScale.Crop,
                                )
                            } else {
                                TextButton(onClick = { onDownloadAttachment(att) }) {
                                    Text("📎 ${att.fileName}", color = WatchTokens.colorAccent)
                                }
                            }
                        }
                        if (isOwn && readCount != null) {
                            Text(
                                if (readCount == 0) "Sent" else "Read by $readCount",
                                style = MaterialTheme.typography.labelSmall,
                                color = WatchColors.textMuted,
                            )
                        }
                        if (reactions.isNotEmpty()) {
                            Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                                reactions.forEach { r ->
                                    FilterChip(
                                        selected = r.reactedByMe,
                                        enabled = !actionPending,
                                        onClick = { onReact(r.emoji, !r.reactedByMe) },
                                        label = { Text("${r.emoji} ${r.count}", fontSize = 12.sp) },
                                    )
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

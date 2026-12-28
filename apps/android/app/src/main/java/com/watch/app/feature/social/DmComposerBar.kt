package com.watch.app.feature.social

import com.watch.app.core.design.WatchColors

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.watch.app.core.contracts.DirectMessage
import com.watch.app.core.design.WatchDangerButton
import com.watch.app.core.design.WatchIcon
import com.watch.app.core.design.WatchIcons
import com.watch.app.core.design.WatchPrimaryButton
import com.watch.app.core.design.WatchSecondaryButton
import com.watch.app.core.design.WatchSurfaceCard
import com.watch.app.core.design.WatchTokens
import com.watch.app.core.offline.OutboxMessageEntry
import com.watch.app.feature.chat.MessageEmojiPicker
import com.watch.app.feature.chat.MessageDraftField
import com.watch.app.feature.chat.MessageComposerFrame
import com.watch.app.feature.chat.ComposerIconButton
import com.watch.app.feature.chat.ComposerEmojiButton
import com.watch.app.feature.chat.rememberMessageDraftEditor

@Composable
internal fun DmComposerBar(
    peerDisplayName: String,
    draft: String,
    replyTarget: DirectMessage?,
    pendingAttachments: List<DmAttachmentDraft>,
    attachmentBusy: Boolean,
    sending: Boolean,
    onDraftChange: (String) -> Unit,
    onCancelReply: () -> Unit,
    onPickAttachments: () -> Unit,
    onRemoveAttachment: (String) -> Unit,
    onRetryAttachment: (String) -> Unit,
    onSend: () -> Unit,
) {
    var showEmojiPicker by remember { mutableStateOf(false) }
    val draftEditor = rememberMessageDraftEditor(draft)
    if (showEmojiPicker) {
        MessageEmojiPicker(
            onSelect = { emoji -> draftEditor.insert(emoji, onDraftChange) },
            onDismiss = { showEmojiPicker = false },
        )
    }
    Surface(color = WatchTokens.colorSurface) {
        Column(
            modifier = Modifier.fillMaxWidth().padding(10.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            replyTarget?.let { target ->
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(WatchTokens.radiusMedium))
                        .background(WatchTokens.colorElevated)
                        .border(1.dp, WatchTokens.colorBorder, RoundedCornerShape(WatchTokens.radiusMedium))
                        .padding(horizontal = 10.dp, vertical = 6.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween,
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = "Replying to ${target.sender.displayName}",
                            fontSize = 12.sp,
                            fontWeight = FontWeight.SemiBold,
                        )
                        Text(
                            text = target.content.ifBlank { "${target.attachments.size} attachment(s)" },
                            style = MaterialTheme.typography.bodySmall,
                            color = WatchColors.textMuted,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                    }
                    IconButton(onClick = onCancelReply, modifier = Modifier.size(28.dp)) {
                        WatchIcon(WatchIcons.Cancel01, contentDescription = "Cancel reply", size = 16.dp)
                    }
                }
            }

            DmAttachmentDraftRow(
                drafts = pendingAttachments,
                enabled = !sending && !attachmentBusy,
                onRemove = onRemoveAttachment,
                onRetry = onRetryAttachment,
            )

            MessageComposerFrame { interactionSource ->
                ComposerIconButton(
                    icon = WatchIcons.Paperclip,
                    label = "Attach files (max 5 × 4 MiB)",
                    onClick = onPickAttachments,
                    enabled = !attachmentBusy && !sending && pendingAttachments.size < MAX_DM_ATTACHMENTS,
                )
                MessageDraftField(
                    editor = draftEditor,
                    onChange = onDraftChange,
                    interactionSource = interactionSource,
                    label = "Message…",
                    maxLines = 4,
                    modifier = Modifier.weight(1f),
                )
                ComposerEmojiButton { showEmojiPicker = true }
                val canSend = (draft.trim().isNotEmpty() || pendingAttachments.isNotEmpty()) &&
                    !sending && !attachmentBusy
                ComposerIconButton(
                    icon = WatchIcons.Sent,
                    label = "Send message",
                    enabled = canSend,
                    onClick = onSend,
                    send = true,
                )
            }
        }
    }
}

@Composable
internal fun OutboxPendingCard(
    entry: OutboxMessageEntry,
    busy: Boolean,
    onRetry: () -> Unit,
    onRemove: () -> Unit,
) {
    WatchSurfaceCard(borderColor = if (entry.lastError != null) WatchTokens.colorError else WatchTokens.colorWarning) {
        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Text(
                text = if (entry.lastError != null) "Failed to send" else "Pending send",
                style = MaterialTheme.typography.labelMedium,
                color = if (entry.lastError != null) WatchTokens.colorError else WatchTokens.colorWarning,
            )
            if (entry.content.isNotEmpty()) {
                Text(entry.content, style = MaterialTheme.typography.bodyMedium)
            }
            if (entry.attachmentIds.isNotEmpty()) {
                Text(
                    text = "${entry.attachmentIds.size} attachment(s)",
                    style = MaterialTheme.typography.bodySmall,
                    color = WatchColors.textMuted,
                )
            }
            entry.lastError?.let {
                Text(it, style = MaterialTheme.typography.bodySmall, color = WatchTokens.colorError)
            }
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                WatchSecondaryButton(text = "Retry", enabled = !busy, onClick = onRetry)
                WatchDangerButton(text = "Remove", enabled = !busy, onClick = onRemove)
            }
        }
    }
}

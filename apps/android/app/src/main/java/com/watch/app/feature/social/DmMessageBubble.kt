package com.watch.app.feature.social

import com.watch.app.core.design.WatchColors

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import com.watch.app.core.contracts.DirectMessage
import com.watch.app.core.contracts.MessageAttachment
import com.watch.app.core.contracts.ReactionCount
import com.watch.app.core.design.WatchIcon
import com.watch.app.core.design.WatchIcons
import com.watch.app.core.design.WatchPrimaryButton
import com.watch.app.core.design.WatchSecondaryButton
import com.watch.app.core.design.WatchTextField
import com.watch.app.core.design.WatchTokens
import com.watch.app.feature.chat.MessageLinkedText
import java.util.Locale

@Composable
internal fun DmMessageBubble(
    message: DirectMessage,
    isOwn: Boolean,
    isReadOnly: Boolean,
    peerReadSequence: Long?,
    reactions: List<ReactionCount>,
    attachmentBaseUrl: String?,
    onReply: () -> Unit,
    onToggleReaction: (emoji: String, active: Boolean) -> Unit,
    onSaveEdit: (newContent: String) -> Unit,
    onRequestDelete: () -> Unit,
    onPreviewImage: (MessageAttachment) -> Unit,
    onDownloadAttachment: (MessageAttachment) -> Unit,
) {
    var showReactionPicker by remember(message.id) { mutableStateOf(false) }
    var editing by remember(message.id) { mutableStateOf(false) }
    var editDraft by remember(message.id, message.content) { mutableStateOf(message.content) }

    val isDeleted = message.deletedAt != null
    val isRead = isOwn && peerReadSequence != null && message.sequence <= peerReadSequence
    val timestamp = message.createdAt.take(16).replace('T', ' ')

    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = if (isOwn) Arrangement.End else Arrangement.Start,
    ) {
        Surface(
            modifier = Modifier.widthIn(max = 320.dp),
            shape = RoundedCornerShape(WatchTokens.radiusLarge),
            color = if (isOwn) WatchTokens.colorElevated else WatchTokens.colorSurface,
            border = BorderStroke(1.dp, WatchTokens.colorBorder),
        ) {
            Column(
                modifier = Modifier.padding(12.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(
                        text = if (isOwn) "You" else message.sender.displayName,
                        style = MaterialTheme.typography.labelMedium,
                        color = WatchColors.textSecondary,
                        fontWeight = FontWeight.SemiBold,
                    )
                    Text(
                        text = buildString {
                            append(timestamp)
                            if (message.editedAt != null && !isDeleted) append(" · Edited")
                        },
                        fontSize = 11.sp,
                        color = WatchColors.textMuted,
                    )
                }

                if (isDeleted) {
                    Text(
                        text = "Message deleted",
                        style = MaterialTheme.typography.bodyMedium,
                        fontStyle = FontStyle.Italic,
                        color = WatchColors.textMuted,
                    )
                } else {
                    message.replyTo?.let { reply ->
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(WatchTokens.radiusMedium))
                                .background(WatchTokens.colorBackground)
                                .border(1.dp, WatchTokens.colorBorder, RoundedCornerShape(WatchTokens.radiusMedium))
                                .padding(horizontal = 10.dp, vertical = 6.dp),
                            verticalArrangement = Arrangement.spacedBy(2.dp),
                        ) {
                            Text(
                                text = "Reply to ${reply.senderDisplayName}",
                                fontSize = 11.sp,
                                fontWeight = FontWeight.SemiBold,
                                color = WatchColors.textSecondary,
                            )
                            val excerpt = reply.excerpt?.takeIf { it.isNotBlank() }
                                ?: if (reply.attachmentCount > 0) "${reply.attachmentCount} attachment(s)" else "Message deleted"
                            Text(
                                text = excerpt,
                                style = MaterialTheme.typography.bodySmall,
                                color = WatchColors.textMuted,
                                maxLines = 2,
                                overflow = TextOverflow.Ellipsis,
                            )
                        }
                    }

                    if (editing) {
                        WatchTextField(
                            value = editDraft,
                            onValueChange = { editDraft = it },
                            label = "Edit message",
                            singleLine = false,
                            maxLines = 5,
                        )
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            WatchPrimaryButton(
                                text = "Save",
                                enabled = editDraft.trim().isNotEmpty() && editDraft.length <= 2_000,
                                onClick = {
                                    onSaveEdit(editDraft.trim())
                                    editing = false
                                },
                            )
                            WatchSecondaryButton(
                                text = "Cancel",
                                onClick = {
                                    editDraft = message.content
                                    editing = false
                                },
                            )
                        }
                    } else if (message.content.isNotEmpty()) {
                        MessageLinkedText(
                            content = message.content,
                            style = MaterialTheme.typography.bodyMedium,
                            color = WatchTokens.colorTextPrimary,
                        )
                    }

                    if (message.attachments.isNotEmpty()) {
                        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            message.attachments.forEach { att ->
                                AttachmentRow(
                                    attachment = att,
                                    attachmentUrl = attachmentBaseUrl?.let { "$it/${att.id}" },
                                    onPreviewImage = { onPreviewImage(att) },
                                    onDownload = { onDownloadAttachment(att) },
                                )
                            }
                        }
                    }

                    if (reactions.isNotEmpty()) {
                        Row(
                            modifier = Modifier.horizontalScroll(rememberScrollState()),
                            horizontalArrangement = Arrangement.spacedBy(6.dp),
                        ) {
                            reactions.forEach { reaction ->
                                Surface(
                                    shape = RoundedCornerShape(WatchTokens.radiusPill),
                                    color = if (reaction.reactedByMe) WatchTokens.colorHover else WatchTokens.colorBackground,
                                    border = BorderStroke(
                                        1.dp,
                                        if (reaction.reactedByMe) WatchTokens.colorTextPrimary else WatchTokens.colorBorder,
                                    ),
                                    modifier = Modifier.clickable(enabled = !isReadOnly) {
                                        onToggleReaction(reaction.emoji, !reaction.reactedByMe)
                                    },
                                ) {
                                    Text(
                                        text = "${reaction.emoji} ${reaction.count}",
                                        fontSize = 12.sp,
                                        color = WatchTokens.colorTextPrimary,
                                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp),
                                    )
                                }
                            }
                        }
                    }

                    if (showReactionPicker && !isReadOnly) {
                        Row(
                            modifier = Modifier
                                .clip(RoundedCornerShape(WatchTokens.radiusMedium))
                                .background(WatchTokens.colorBackground)
                                .border(1.dp, WatchTokens.colorBorder, RoundedCornerShape(WatchTokens.radiusMedium))
                                .padding(horizontal = 4.dp, vertical = 2.dp),
                            horizontalArrangement = Arrangement.spacedBy(2.dp),
                        ) {
                            DM_REACTION_EMOJIS.forEach { emoji ->
                                val alreadyReacted = reactions.any { it.emoji == emoji && it.reactedByMe }
                                TextButton(
                                    onClick = {
                                        onToggleReaction(emoji, !alreadyReacted)
                                        showReactionPicker = false
                                    },
                                ) {
                                    Text(text = emoji, fontSize = 16.sp)
                                }
                            }
                        }
                    }

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        if (!isReadOnly) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                IconButton(
                                    onClick = onReply,
                                    modifier = Modifier.size(30.dp),
                                ) {
                                    WatchIcon(
                                        WatchIcons.Reply,
                                        contentDescription = "Reply",
                                        size = 15.dp,
                                        tint = WatchColors.textSecondary,
                                    )
                                }
                                IconButton(
                                    onClick = { showReactionPicker = !showReactionPicker },
                                    modifier = Modifier.size(30.dp),
                                ) {
                                    WatchIcon(
                                        WatchIcons.PlusSign,
                                        contentDescription = "Add reaction",
                                        size = 15.dp,
                                        tint = WatchColors.textSecondary,
                                    )
                                }
                                if (isOwn && !editing) {
                                    IconButton(
                                        onClick = {
                                            editDraft = message.content
                                            editing = true
                                        },
                                        modifier = Modifier.size(30.dp),
                                    ) {
                                        WatchIcon(
                                            WatchIcons.PencilEdit01,
                                            contentDescription = "Edit message",
                                            size = 15.dp,
                                            tint = WatchColors.textSecondary,
                                        )
                                    }
                                    IconButton(
                                        onClick = onRequestDelete,
                                        modifier = Modifier.size(30.dp),
                                    ) {
                                        WatchIcon(
                                            WatchIcons.Delete02,
                                            contentDescription = "Delete message",
                                            size = 15.dp,
                                            tint = WatchTokens.colorError,
                                        )
                                    }
                                }
                            }
                        } else {
                            Box(Modifier.size(1.dp))
                        }

                        if (isOwn) {
                            Text(
                                text = if (isRead) "Read" else "Sent",
                                fontSize = 11.sp,
                                fontWeight = FontWeight.Medium,
                                color = if (isRead) WatchTokens.colorSuccess else WatchColors.textMuted,
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun AttachmentRow(
    attachment: MessageAttachment,
    attachmentUrl: String?,
    onPreviewImage: () -> Unit,
    onDownload: () -> Unit,
) {
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(WatchTokens.radiusMedium))
            .background(WatchTokens.colorBackground)
            .border(1.dp, WatchTokens.colorBorder, RoundedCornerShape(WatchTokens.radiusMedium))
            .padding(8.dp),
        verticalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        if (attachment.isImage && !attachmentUrl.isNullOrBlank()) {
            AsyncImage(
                model = attachmentUrl,
                contentDescription = attachment.fileName,
                modifier = Modifier
                    .fillMaxWidth()
                    .heightIn(max = 180.dp)
                    .clip(RoundedCornerShape(WatchTokens.radiusSmall))
                    .clickable(onClick = onPreviewImage),
                contentScale = ContentScale.Crop,
            )
        }
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            WatchIcon(WatchIcons.Paperclip, contentDescription = null, size = 15.dp, tint = WatchColors.textSecondary)
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = attachment.fileName,
                    style = MaterialTheme.typography.bodySmall,
                    color = WatchTokens.colorTextPrimary,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
                Text(
                    text = formatAttachmentSize(attachment.sizeBytes),
                    fontSize = 11.sp,
                    color = WatchColors.textMuted,
                )
            }
            IconButton(onClick = onDownload, modifier = Modifier.size(30.dp)) {
                WatchIcon(
                    WatchIcons.ArrowDown01,
                    contentDescription = "Download ${attachment.fileName}",
                    size = 16.dp,
                    tint = WatchTokens.colorTextPrimary,
                )
            }
        }
    }
}

internal fun formatAttachmentSize(bytes: Long): String {
    return when {
        bytes < 1024L -> "$bytes B"
        bytes < 1024L * 1024L -> String.format(Locale.US, "%.1f KB", bytes / 1024.0)
        else -> String.format(Locale.US, "%.2f MB", bytes / (1024.0 * 1024.0))
    }
}

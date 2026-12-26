package com.watch.app.feature.social

import com.watch.app.core.design.WatchColors

import android.content.Context
import android.net.Uri
import android.provider.OpenableColumns
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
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
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import com.watch.app.core.contracts.DirectMessage
import com.watch.app.core.contracts.MessageAttachment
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
import com.watch.app.feature.chat.rememberMessageDraftEditor
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.ByteArrayOutputStream

@Composable
internal fun DmComposerBar(
    peerDisplayName: String,
    draft: String,
    replyTarget: DirectMessage?,
    pendingAttachments: List<MessageAttachment>,
    attachmentBaseUrl: String?,
    uploadingAttachment: Boolean,
    sending: Boolean,
    onDraftChange: (String) -> Unit,
    onCancelReply: () -> Unit,
    onPickAttachments: () -> Unit,
    onRemoveAttachment: (MessageAttachment) -> Unit,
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

            if (pendingAttachments.isNotEmpty()) {
                Row(
                    modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    pendingAttachments.forEach { att ->
                        Surface(
                            shape = RoundedCornerShape(WatchTokens.radiusMedium),
                            color = WatchTokens.colorElevated,
                            border = BorderStroke(1.dp, WatchTokens.colorBorder),
                        ) {
                            Row(
                                modifier = Modifier.padding(horizontal = 8.dp, vertical = 6.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(6.dp),
                            ) {
                                if (att.isImage && attachmentBaseUrl != null) {
                                    AsyncImage(
                                        model = "$attachmentBaseUrl/${att.id}",
                                        contentDescription = att.fileName,
                                        modifier = Modifier.size(28.dp).clip(RoundedCornerShape(4.dp)),
                                        contentScale = ContentScale.Crop,
                                    )
                                }
                                Text(
                                    text = "${att.fileName} (${formatAttachmentSize(att.sizeBytes)})",
                                    fontSize = 12.sp,
                                    maxLines = 1,
                                )
                                IconButton(
                                    onClick = { onRemoveAttachment(att) },
                                    modifier = Modifier.size(22.dp),
                                ) {
                                    WatchIcon(WatchIcons.Cancel01, contentDescription = "Remove attachment", size = 14.dp)
                                }
                            }
                        }
                    }
                }
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.Bottom,
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                IconButton(
                    onClick = onPickAttachments,
                    enabled = !uploadingAttachment && pendingAttachments.size < MAX_DM_ATTACHMENTS,
                ) {
                    if (uploadingAttachment) {
                        CircularProgressIndicator(modifier = Modifier.size(18.dp), strokeWidth = 2.dp)
                    } else {
                        WatchIcon(WatchIcons.Paperclip, contentDescription = "Attach files (max 5 × 4 MiB)")
                    }
                }
                IconButton(onClick = { showEmojiPicker = true }) {
                    Text("☺", fontSize = 18.sp)
                }
                MessageDraftField(
                    editor = draftEditor,
                    onChange = onDraftChange,
                    label = "Message $peerDisplayName",
                    maxLines = 4,
                    modifier = Modifier.weight(1f),
                )
                val canSend = (draft.trim().isNotEmpty() || pendingAttachments.isNotEmpty()) &&
                    !sending && !uploadingAttachment
                WatchPrimaryButton(
                    text = "Send",
                    leadingIcon = WatchIcons.Sent,
                    busy = sending,
                    enabled = canSend,
                    onClick = onSend,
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

internal suspend fun readUriAttachmentBytes(context: Context, uri: Uri): Pair<String, ByteArray?> =
    withContext(Dispatchers.IO) {
        val resolver = context.contentResolver
        var fileName = "attachment"
        var declaredSize: Long? = null
        resolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE), null, null, null)?.use { c ->
            if (c.moveToFirst()) {
                val nameIdx = c.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                val sizeIdx = c.getColumnIndex(OpenableColumns.SIZE)
                if (nameIdx >= 0) fileName = c.getString(nameIdx)?.takeIf { it.isNotBlank() } ?: fileName
                if (sizeIdx >= 0 && !c.isNull(sizeIdx)) declaredSize = c.getLong(sizeIdx)
            }
        }
        val sizeLimit = declaredSize
        if (sizeLimit != null && sizeLimit > MAX_DM_ATTACHMENT_BYTES) {
            return@withContext fileName to null
        }
        val bytes = resolver.openInputStream(uri)?.use { input ->
            val out = ByteArrayOutputStream()
            val buf = ByteArray(16_384)
            var total = 0
            while (true) {
                val read = input.read(buf)
                if (read < 0) break
                total += read
                if (total > MAX_DM_ATTACHMENT_BYTES) return@withContext fileName to null
                out.write(buf, 0, read)
            }
            out.toByteArray()
        }
        fileName to (bytes?.takeIf { it.isNotEmpty() })
    }

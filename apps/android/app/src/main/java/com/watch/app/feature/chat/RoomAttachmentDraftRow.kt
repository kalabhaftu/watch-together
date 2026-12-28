package com.watch.app.feature.chat

import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.watch.app.core.design.WatchIcon
import com.watch.app.core.design.WatchIcons
import com.watch.app.core.design.WatchTokens

@Composable
internal fun RoomAttachmentDraftRow(
    drafts: List<RoomAttachmentDraft>,
    enabled: Boolean,
    onRemove: (String) -> Unit,
    onRetry: (String) -> Unit,
) {
    if (drafts.isEmpty()) return
    Row(
        modifier = Modifier.horizontalScroll(rememberScrollState()),
        horizontalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        drafts.forEach { draft ->
            Surface(shape = RoundedCornerShape(10.dp), color = WatchTokens.colorElevated) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.widthIn(min = 72.dp, max = 160.dp)) {
                        Text(draft.name, maxLines = 1, overflow = TextOverflow.Ellipsis, style = MaterialTheme.typography.bodySmall)
                        val status = when {
                            draft.uploading -> "Uploading…"
                            draft.error != null -> "Upload failed"
                            draft.uploaded != null -> "Ready"
                            draft.size != null && draft.size >= 1024 -> "${draft.size / 1024} KiB"
                            draft.size != null -> "${draft.size} B"
                            else -> "Ready to send"
                        }
                        Text(status, style = MaterialTheme.typography.labelSmall, color = WatchTokens.colorTextSecondary)
                    }
                    if (draft.error != null) {
                        IconButton(onClick = { onRetry(draft.id) }, enabled = enabled) {
                            WatchIcon(WatchIcons.Refresh01, "Retry attachment upload", size = 16.dp)
                        }
                    }
                    IconButton(onClick = { onRemove(draft.id) }, enabled = enabled && !draft.uploading) {
                        WatchIcon(WatchIcons.Cancel01, "Remove attachment", size = 16.dp)
                    }
                }
            }
        }
    }
}

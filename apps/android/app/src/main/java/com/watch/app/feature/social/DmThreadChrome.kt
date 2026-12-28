package com.watch.app.feature.social

import com.watch.app.core.design.WatchColors

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.runtime.getValue
import androidx.compose.runtime.setValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import coil.compose.AsyncImage
import com.watch.app.core.contracts.DirectMessagePeer
import com.watch.app.core.contracts.MessageAttachment
import com.watch.app.core.design.WatchAvatar
import com.watch.app.core.design.WatchDangerButton
import com.watch.app.core.design.WatchIcon
import com.watch.app.core.design.WatchIcons
import com.watch.app.core.design.WatchPrimaryButton
import com.watch.app.core.design.WatchTextField
import com.watch.app.core.design.WatchTokens

@Composable
internal fun DmThreadHeader(
    peer: DirectMessagePeer,
    photoUrl: String?,
    showBackButton: Boolean,
    onBack: () -> Unit,
    onToggleSearch: () -> Unit,
    onRequestBlock: () -> Unit,
    onStartCall: (String) -> Unit,
) {
    Surface(color = WatchTokens.colorSurface) {
        Column {
            Row(
                modifier = Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 10.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                if (showBackButton) {
                    IconButton(onClick = onBack) {
                        WatchIcon(WatchIcons.ArrowLeft01, contentDescription = "Back to messages")
                    }
                }
                WatchAvatar(
                    displayName = peer.displayName,
                    photoUrl = photoUrl,
                    size = 38.dp,
                )
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = peer.displayName,
                        style = MaterialTheme.typography.titleMedium,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                    Text(
                        text = if (peer.isDeleted) "@${peer.username} · Deleted · Read-only" else "@${peer.username}",
                        style = MaterialTheme.typography.bodySmall,
                        color = WatchColors.textMuted,
                    )
                }
                IconButton(onClick = onToggleSearch) {
                    WatchIcon(WatchIcons.Search01, contentDescription = "Search conversation")
                }
                if (!peer.isDeleted) {
                    var callMenu by remember { mutableStateOf(false) }
                    androidx.compose.foundation.layout.Box {
                        IconButton(onClick = { callMenu = true }) {
                            WatchIcon(WatchIcons.ComputerVideo, contentDescription = "Call contact")
                        }
                        DropdownMenu(expanded = callMenu, onDismissRequest = { callMenu = false }) {
                            DropdownMenuItem(text = { Text("Audio call") }, onClick = { callMenu = false; onStartCall("audio") })
                            DropdownMenuItem(text = { Text("Video call") }, onClick = { callMenu = false; onStartCall("video") })
                        }
                    }
                    IconButton(onClick = onRequestBlock) {
                        WatchIcon(
                            WatchIcons.Unavailable,
                            contentDescription = "Block user",
                            tint = WatchTokens.colorError,
                        )
                    }
                }
            }
            HorizontalDivider(color = WatchTokens.colorBorder)
        }
    }
}

@Composable
internal fun DmSearchBar(
    query: String,
    searching: Boolean,
    onQueryChange: (String) -> Unit,
    onSearch: () -> Unit,
    onClear: () -> Unit,
) {
    Row(
        modifier = Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        WatchTextField(
            value = query,
            onValueChange = onQueryChange,
            label = "Search messages",
            modifier = Modifier.weight(1f),
            keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
            keyboardActions = KeyboardActions(onSearch = { onSearch() }),
        )
        WatchPrimaryButton(
            text = "Find",
            busy = searching,
            enabled = query.trim().isNotEmpty(),
            onClick = onSearch,
        )
        if (query.isNotEmpty()) {
            IconButton(onClick = onClear) {
                WatchIcon(WatchIcons.Cancel01, contentDescription = "Clear search")
            }
        }
    }
}

@Composable
internal fun DmDeleteMessageDialog(
    onConfirm: () -> Unit,
    onDismiss: () -> Unit,
) {
    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = WatchTokens.colorSurface,
        title = { Text("Delete message?") },
        text = { Text("This deletes the message for both participants.") },
        confirmButton = { WatchDangerButton(text = "Delete", onClick = onConfirm) },
        dismissButton = {
            TextButton(onClick = onDismiss) {
                Text("Cancel", color = WatchColors.textSecondary)
            }
        },
    )
}

@Composable
internal fun DmBlockPeerDialog(
    peer: DirectMessagePeer,
    onConfirm: () -> Unit,
    onDismiss: () -> Unit,
) {
    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = WatchTokens.colorSurface,
        title = { Text("Block ${peer.displayName}?") },
        text = { Text("Blocking @${peer.username} ends your friendship and closes this direct message thread.") },
        confirmButton = { WatchDangerButton(text = "Block", onClick = onConfirm) },
        dismissButton = {
            TextButton(onClick = onDismiss) {
                Text("Cancel", color = WatchColors.textSecondary)
            }
        },
    )
}

@Composable
internal fun DmImagePreviewDialog(
    attachment: MessageAttachment,
    attachmentBaseUrl: String?,
    onDownload: () -> Unit,
    onDismiss: () -> Unit,
) {
    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = WatchTokens.colorSurface,
        title = { Text(attachment.fileName, maxLines = 1, overflow = TextOverflow.Ellipsis) },
        text = {
            attachmentBaseUrl?.let { base ->
                AsyncImage(
                    model = "$base/${attachment.id}",
                    contentDescription = attachment.fileName,
                    modifier = Modifier.fillMaxWidth().heightIn(max = 360.dp).clip(RoundedCornerShape(8.dp)),
                    contentScale = ContentScale.Fit,
                )
            }
        },
        confirmButton = { WatchPrimaryButton(text = "Download", onClick = onDownload) },
        dismissButton = {
            TextButton(onClick = onDismiss) {
                Text("Close", color = WatchColors.textSecondary)
            }
        },
    )
}

package com.watch.app.feature.social

import com.watch.app.core.design.WatchColors

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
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
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.watch.app.core.contracts.BlockedAccount
import com.watch.app.core.contracts.Friend
import com.watch.app.core.contracts.FriendRequest
import com.watch.app.core.contracts.PublicFriendProfile
import com.watch.app.core.design.WatchAvatar
import com.watch.app.core.design.WatchIcon
import com.watch.app.core.design.WatchDangerButton
import com.watch.app.core.design.WatchIcons
import com.watch.app.core.design.WatchPrimaryButton
import com.watch.app.core.design.WatchSecondaryButton
import com.watch.app.core.design.WatchSurfaceCard
import com.watch.app.core.design.WatchTextField
import com.watch.app.core.design.WatchTokens

@Composable
internal fun FriendSearchCard(
    query: String,
    searching: Boolean,
    hasSearched: Boolean,
    hasError: Boolean,
    results: List<PublicFriendProfile>,
    photoBaseUrl: String?,
    busyIds: Set<String>,
    onQueryChange: (String) -> Unit,
    onSearch: () -> Unit,
    onSendRequest: (PublicFriendProfile) -> Unit,
) {
    WatchSurfaceCard {
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Text("Find by exact username", style = MaterialTheme.typography.titleMedium)
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                WatchTextField(
                    value = query,
                    onValueChange = onQueryChange,
                    label = "Username",
                    placeholder = "e.g. alex_99",
                    modifier = Modifier.weight(1f),
                    keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
                    keyboardActions = KeyboardActions(onSearch = { onSearch() }),
                )
                WatchPrimaryButton(
                    text = "Search",
                    busy = searching,
                    enabled = query.isNotBlank(),
                    onClick = onSearch,
                )
            }
            Text(
                text = "Enter an exact 3–24 character username to send a friend request.",
                style = MaterialTheme.typography.bodySmall,
                color = WatchColors.textMuted,
            )
            if (hasSearched && !searching && results.isEmpty() && !hasError) {
                Text(
                    text = "No matching account found (or already connected or blocked).",
                    style = MaterialTheme.typography.bodySmall,
                    color = WatchColors.textSecondary,
                )
            }
            results.forEach { user ->
                Row(
                    modifier = Modifier.fillMaxWidth().padding(top = 4.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    WatchAvatar(
                        displayName = user.displayName,
                        photoUrl = photoBaseUrl?.let { "$it/${user.id}" },
                        size = 36.dp,
                    )
                    Column(modifier = Modifier.weight(1f)) {
                        Text(user.displayName, fontWeight = FontWeight.Medium, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        Text("@${user.username}", style = MaterialTheme.typography.bodySmall, color = WatchColors.textMuted)
                    }
                    WatchPrimaryButton(
                        text = "Add",
                        leadingIcon = WatchIcons.UserAdd01,
                        busy = user.id in busyIds,
                        onClick = { onSendRequest(user) },
                    )
                }
            }
        }
    }
}

@Composable
internal fun FriendRowCard(
    friend: Friend,
    photoUrl: String?,
    busy: Boolean,
    onMessage: () -> Unit,
    onRemove: () -> Unit,
    onBlock: () -> Unit,
) {
    val isOnline = friend.presence.status.equals("online", ignoreCase = true)
    WatchSurfaceCard(elevated = true) {
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                Box(modifier = Modifier.size(42.dp)) {
                    WatchAvatar(
                        displayName = friend.displayName,
                        photoUrl = photoUrl,
                        size = 42.dp,
                    )
                    Box(
                        modifier = Modifier
                            .align(Alignment.BottomEnd)
                            .size(12.dp)
                            .clip(CircleShape)
                            .background(if (isOnline) WatchTokens.colorSuccess else WatchColors.textMuted)
                            .border(2.dp, WatchTokens.colorElevated, CircleShape),
                    )
                }
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = friend.displayName,
                        style = MaterialTheme.typography.titleMedium,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                    Text(
                        text = "@${friend.username} · ${if (isOnline) "Online" else "Offline"}",
                        style = MaterialTheme.typography.bodySmall,
                        color = if (isOnline) WatchTokens.colorSuccess else WatchColors.textMuted,
                    )
                    val customStatus = friend.statusText?.trim().orEmpty()
                    if (customStatus.isNotEmpty()) {
                        Text(
                            text = customStatus,
                            style = MaterialTheme.typography.bodySmall,
                            color = WatchColors.textSecondary,
                            maxLines = 2,
                            overflow = TextOverflow.Ellipsis,
                        )
                    }
                }
            }
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                WatchPrimaryButton(
                    text = "Message",
                    leadingIcon = WatchIcons.Message01,
                    enabled = !busy,
                    onClick = onMessage,
                    modifier = Modifier.weight(1f),
                )
                WatchSecondaryButton(text = "Remove", enabled = !busy, onClick = onRemove)
                WatchDangerButton(text = "Block", enabled = !busy, onClick = onBlock)
            }
        }
    }
}

@Composable
internal fun RequestRowCard(
    request: FriendRequest,
    photoUrl: String?,
    incoming: Boolean,
    busy: Boolean,
    onAccept: () -> Unit,
    onRemove: () -> Unit,
    onBlock: () -> Unit,
) {
    var menu by remember { mutableStateOf(false) }
    WatchSurfaceCard {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            WatchAvatar(
                displayName = request.user.displayName,
                photoUrl = photoUrl,
                size = 40.dp,
            )
            Column(modifier = Modifier.weight(1f)) {
                Text(request.user.displayName, fontWeight = FontWeight.Medium, maxLines = 1, overflow = TextOverflow.Ellipsis)
                Text("@${request.user.username}", style = MaterialTheme.typography.bodySmall, color = WatchColors.textMuted)
            }
            if (incoming) {
                WatchPrimaryButton(text = "Accept", busy = busy, onClick = onAccept)
            } else {
                WatchSecondaryButton(text = "Cancel", busy = busy, onClick = onRemove)
            }
            Box {
                IconButton(onClick = { menu = true }, enabled = !busy) {
                    WatchIcon(WatchIcons.MoreHorizontal, contentDescription = "Request actions")
                }
                DropdownMenu(expanded = menu, onDismissRequest = { menu = false }) {
                    if (incoming) {
                        DropdownMenuItem(text = { Text("Decline request") }, onClick = {
                            menu = false
                            onRemove()
                        })
                    }
                    DropdownMenuItem(text = { Text("Block @${request.user.username}") }, onClick = {
                        menu = false
                        onBlock()
                    })
                }
            }
        }
    }
}

@Composable
internal fun BlockedRowCard(
    blocked: BlockedAccount,
    photoUrl: String?,
    busy: Boolean,
    onUnblock: () -> Unit,
) {
    WatchSurfaceCard {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            WatchAvatar(
                displayName = blocked.displayName,
                photoUrl = photoUrl,
                size = 40.dp,
            )
            Column(modifier = Modifier.weight(1f)) {
                Text(blocked.displayName, fontWeight = FontWeight.Medium, maxLines = 1, overflow = TextOverflow.Ellipsis)
                Text("@${blocked.username}", style = MaterialTheme.typography.bodySmall, color = WatchColors.textMuted)
            }
            WatchSecondaryButton(text = "Unblock", busy = busy, onClick = onUnblock)
        }
    }
}

@Composable
internal fun ConfirmFriendActionDialog(
    title: String,
    body: String,
    confirmLabel: String,
    onConfirm: () -> Unit,
    onDismiss: () -> Unit,
) {
    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = WatchTokens.colorSurface,
        title = { Text(title) },
        text = { Text(body) },
        confirmButton = { WatchDangerButton(text = confirmLabel, onClick = onConfirm) },
        dismissButton = {
            TextButton(onClick = onDismiss) {
                Text("Cancel", color = WatchColors.textSecondary)
            }
        },
    )
}

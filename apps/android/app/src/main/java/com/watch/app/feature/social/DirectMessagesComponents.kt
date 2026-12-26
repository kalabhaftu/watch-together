package com.watch.app.feature.social

import com.watch.app.core.design.WatchColors

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.watch.app.core.contracts.DirectMessageSummary
import com.watch.app.core.contracts.Friend
import com.watch.app.core.design.WatchAvatar
import com.watch.app.core.design.WatchBanner
import com.watch.app.core.design.WatchEmptyState
import com.watch.app.core.design.WatchIcon
import com.watch.app.core.design.WatchIcons
import com.watch.app.core.design.WatchPrimaryButton
import com.watch.app.core.design.WatchSurfaceCard
import com.watch.app.core.design.WatchTextField
import com.watch.app.core.design.WatchTokens

@Composable
internal fun ConversationListPane(
    modifier: Modifier,
    conversations: List<DirectMessageSummary>,
    selectedId: String?,
    currentUserId: String,
    photoBaseUrl: String?,
    loading: Boolean,
    bannerMessage: String?,
    bannerIsError: Boolean,
    onRefresh: () -> Unit,
    onNewDm: () -> Unit,
    onSelect: (DirectMessageSummary) -> Unit,
) {
    Column(
        modifier = modifier
            .background(WatchTokens.colorBackground)
            .padding(horizontal = 16.dp, vertical = 12.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text("Messages", style = MaterialTheme.typography.headlineLarge)
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                IconButton(onClick = onRefresh) {
                    WatchIcon(WatchIcons.Refresh01, contentDescription = "Refresh messages")
                }
                WatchPrimaryButton(
                    text = "New",
                    leadingIcon = WatchIcons.MessageAdd01,
                    onClick = onNewDm,
                )
            }
        }

        if (bannerMessage != null) {
            WatchBanner(message = bannerMessage, isError = bannerIsError)
        }

        if (loading && conversations.isEmpty()) {
            Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                CircularProgressIndicator(color = WatchTokens.colorTextPrimary)
            }
        } else if (conversations.isEmpty()) {
            WatchEmptyState(
                title = "No direct messages",
                description = "Start a private conversation with one of your Watch friends.",
                icon = WatchIcons.Message01,
                actionLabel = "Start a conversation",
                onAction = onNewDm,
            )
        } else {
            LazyColumn(
                modifier = Modifier.fillMaxSize(),
                contentPadding = PaddingValues(bottom = 16.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                items(conversations, key = { it.id }) { conv ->
                    ConversationSummaryCard(
                        conversation = conv,
                        selected = conv.id == selectedId,
                        currentUserId = currentUserId,
                        photoUrl = if (conv.peer.isDeleted) null else photoBaseUrl?.let { "$it/${conv.peer.id}" },
                        onClick = { onSelect(conv) },
                    )
                }
            }
        }
    }
}

@Composable
private fun ConversationSummaryCard(
    conversation: DirectMessageSummary,
    selected: Boolean,
    currentUserId: String,
    photoUrl: String?,
    onClick: () -> Unit,
) {
    val peer = conversation.peer
    val preview = conversation.lastMessage
    val previewText = when {
        preview == null -> "No messages yet"
        preview.deletedAt != null -> "Message deleted"
        preview.content.isBlank() && preview.attachmentCount > 0 ->
            "${preview.attachmentCount} attachment${if (preview.attachmentCount == 1) "" else "s"}"
        else -> {
            val prefix = if (preview.senderId.equals(currentUserId, ignoreCase = true)) "You: " else ""
            val suffix = if (preview.attachmentCount > 0) " · ${preview.attachmentCount} file(s)" else ""
            "$prefix${preview.content}$suffix"
        }
    }

    WatchSurfaceCard(
        elevated = selected || conversation.unreadCount > 0,
        borderColor = if (selected) WatchTokens.colorTextPrimary else WatchTokens.colorBorder,
        modifier = Modifier.clickable(onClick = onClick),
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            WatchAvatar(
                displayName = peer.displayName,
                photoUrl = photoUrl,
                size = 42.dp,
            )
            Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    Text(
                        text = peer.displayName,
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = if (conversation.unreadCount > 0) FontWeight.SemiBold else FontWeight.Medium,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.weight(1f, fill = false),
                    )
                    if (peer.isDeleted) {
                        Surface(
                            shape = RoundedCornerShape(WatchTokens.radiusSmall),
                            color = WatchTokens.colorBackground,
                        ) {
                            Text(
                                text = "Deleted · Read-only",
                                fontSize = 11.sp,
                                color = WatchColors.textMuted,
                                modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp),
                            )
                        }
                    }
                }
                Text(
                    text = previewText,
                    style = MaterialTheme.typography.bodySmall,
                    color = if (conversation.unreadCount > 0) WatchTokens.colorTextPrimary else WatchColors.textSecondary,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }
            Column(
                horizontalAlignment = Alignment.End,
                verticalArrangement = Arrangement.spacedBy(4.dp),
            ) {
                if (preview != null) {
                    Text(
                        text = preview.createdAt.take(16).replace('T', ' '),
                        fontSize = 11.sp,
                        color = WatchColors.textMuted,
                    )
                }
                if (conversation.unreadCount > 0) {
                    Surface(shape = CircleShape, color = WatchTokens.colorAction) {
                        Text(
                            text = if (conversation.unreadCount > 99) "99+" else conversation.unreadCount.toString(),
                            color = WatchTokens.colorActionText,
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Bold,
                            modifier = Modifier.padding(horizontal = 7.dp, vertical = 2.dp),
                        )
                    }
                }
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun StartDmSheet(
    friends: List<Friend>,
    loading: Boolean,
    openingFriendId: String?,
    photoBaseUrl: String?,
    onSelectFriend: (Friend) -> Unit,
    onDismiss: () -> Unit,
) {
    var filter by remember { mutableStateOf("") }
    val filtered = remember(friends, filter) {
        val q = filter.trim().lowercase()
        if (q.isEmpty()) friends
        else friends.filter {
            it.displayName.lowercase().contains(q) || it.username.lowercase().contains(q)
        }
    }

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
        containerColor = WatchTokens.colorSurface,
        contentColor = WatchTokens.colorTextPrimary,
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .heightIn(max = 520.dp)
                .padding(horizontal = 16.dp)
                .padding(bottom = 20.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Text("Start direct message", style = MaterialTheme.typography.headlineMedium)
            WatchTextField(
                value = filter,
                onValueChange = { filter = it },
                label = "Filter friends",
                placeholder = "Name or @username",
            )
            HorizontalDivider(color = WatchTokens.colorBorder)
            if (loading) {
                Box(Modifier.fillMaxWidth().padding(24.dp), contentAlignment = Alignment.Center) {
                    CircularProgressIndicator(color = WatchTokens.colorTextPrimary)
                }
            } else if (filtered.isEmpty()) {
                Text(
                    text = if (friends.isEmpty()) "Add friends first to start a direct message." else "No matching friends.",
                    color = WatchColors.textSecondary,
                    modifier = Modifier.padding(vertical = 12.dp),
                )
            } else {
                LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    items(filtered, key = { it.id }) { friend ->
                        WatchSurfaceCard(
                            modifier = Modifier.clickable(enabled = openingFriendId == null) {
                                onSelectFriend(friend)
                            },
                        ) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(12.dp),
                            ) {
                                WatchAvatar(
                                    displayName = friend.displayName,
                                    photoUrl = photoBaseUrl?.let { "$it/${friend.id}" },
                                    size = 38.dp,
                                )
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(friend.displayName, fontWeight = FontWeight.Medium)
                                    Text("@${friend.username}", style = MaterialTheme.typography.bodySmall, color = WatchColors.textMuted)
                                }
                                if (openingFriendId == friend.id) {
                                    CircularProgressIndicator(modifier = Modifier.padding(4.dp), strokeWidth = 2.dp)
                                } else {
                                    WatchIcon(WatchIcons.ArrowRight01, contentDescription = null, size = 18.dp, tint = WatchColors.textMuted)
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

package com.watch.app.feature.notifications

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.watch.app.core.design.WatchColors
import com.watch.app.core.design.WatchIcon
import com.watch.app.core.design.WatchIcons
import com.watch.app.core.design.WatchSecondaryButton
import com.watch.app.core.design.WatchSurfaceCard
import com.watch.app.core.design.WatchTokens

private data class InboxCategory(val key: String, val label: String, val icon: ImageVector)

private val categories = listOf(
    InboxCategory("security", "Account security", WatchIcons.SecurityCheck),
    InboxCategory("media_processing_complete", "Completed videos", WatchIcons.FolderVideo),
    InboxCategory("missed_call", "Missed calls", WatchIcons.ComputerVideo),
    InboxCategory("friend_request", "Friend requests", WatchIcons.UserAdd01),
    InboxCategory("direct_message", "Direct messages", WatchIcons.Message01),
    InboxCategory("room_mention", "Room mentions", WatchIcons.Notification02),
    InboxCategory("room_invitation", "Room invitations", WatchIcons.MeetingRoom),
    InboxCategory("screening_reminder", "Screening reminders", WatchIcons.TimeQuarter),
)

private fun categoryKey(kind: String) = when (kind) {
    "account_password_changed", "account_email_changed" -> "security"
    else -> kind
}

private fun openLabel(kind: String) = when (kind) {
    "friend_request" -> "Open friends"
    "direct_message", "missed_call" -> "Open messages"
    "room_mention" -> "Open room"
    "room_invitation" -> "Review invitations"
    "screening_reminder" -> "View screenings"
    "media_processing_complete" -> "Open video"
    "account_password_changed", "account_email_changed" -> "Review account"
    else -> "Open"
}

@Composable
internal fun NotificationInbox(
    notifications: List<ApiNotificationItem>, busy: Boolean, hasOlder: Boolean,
    onOpen: (ApiNotificationItem) -> Unit, onMarkRead: (ApiNotificationItem) -> Unit, onLoadOlder: () -> Unit,
) {
    val grouped = notifications.groupBy { (it.readAt == null) to categoryKey(it.kind) }
    val known = categories.map { it.key }.toSet()
    val orderedCategories = categories + grouped.keys.map { it.second }.distinct().filter { it !in known }
        .map { InboxCategory(it, "Other notifications", WatchIcons.Notification02) }
    LazyColumn(
        modifier = Modifier.fillMaxSize(), contentPadding = PaddingValues(bottom = 16.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        for (unread in listOf(true, false)) {
            for (category in orderedCategories) {
                val entries = grouped[unread to category.key].orEmpty()
                if (entries.isEmpty()) continue
                item(key = "heading:$unread:${category.key}") {
                    Text(
                        "${if (unread) "Unread" else "Read"} · ${category.label} (${entries.size})",
                        modifier = Modifier.padding(top = 8.dp), style = MaterialTheme.typography.titleSmall,
                        color = WatchColors.textSecondary,
                    )
                }
                items(entries, key = { it.id }) { item ->
                    NotificationInboxCard(item, category.icon, busy, { onOpen(item) }, { onMarkRead(item) })
                }
            }
        }
        if (hasOlder) item {
            WatchSecondaryButton("Load older notifications", onLoadOlder, busy = busy, modifier = Modifier.fillMaxWidth())
        }
    }
}

@Composable
private fun NotificationInboxCard(
    item: ApiNotificationItem, icon: ImageVector, busy: Boolean, onOpen: () -> Unit, onMarkRead: () -> Unit,
) {
    val unread = item.readAt == null
    val (title, body) = WatchNotificationManager.formatNotificationCopy(item)
    WatchSurfaceCard(
        elevated = unread,
        borderColor = if (unread) WatchTokens.colorAction.copy(alpha = 0.45f) else WatchTokens.colorBorder,
    ) {
        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Row(
                Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                WatchIcon(icon, null, size = 20.dp,
                    tint = if (unread) WatchTokens.colorTextPrimary else WatchColors.textMuted)
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                    Text(title, style = MaterialTheme.typography.titleSmall,
                        fontWeight = if (unread) FontWeight.SemiBold else FontWeight.Medium)
                    Text(body, style = MaterialTheme.typography.bodyMedium, color = WatchColors.textSecondary)
                    Text(item.updatedAt.take(16).replace('T', ' '), style = MaterialTheme.typography.labelSmall,
                        color = WatchColors.textMuted)
                }
            }
            Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                TextButton(onClick = onOpen) { Text(openLabel(item.kind)) }
                if (unread) TextButton(onClick = onMarkRead, enabled = !busy) { Text("Mark read") }
                else Text("Read", style = MaterialTheme.typography.labelSmall, color = WatchColors.textMuted)
            }
        }
    }
}

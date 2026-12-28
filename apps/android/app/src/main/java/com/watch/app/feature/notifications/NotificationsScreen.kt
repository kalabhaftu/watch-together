package com.watch.app.feature.notifications

import com.watch.app.core.design.WatchColors
import com.watch.app.feature.notifications.push.PushWork

import android.Manifest
import android.os.Build
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.watch.app.core.design.WatchBanner
import com.watch.app.core.design.WatchEmptyState
import com.watch.app.core.design.WatchIcon
import com.watch.app.core.design.WatchIcons
import com.watch.app.core.design.WatchPrimaryButton
import com.watch.app.core.design.WatchSecondaryButton
import com.watch.app.core.design.WatchSurfaceCard
import com.watch.app.core.design.WatchTokens
import com.watch.app.core.network.ApiException
import com.watch.app.feature.shell.LocalWatchTabDataCache
import com.watch.app.feature.shell.TabDataKey
import com.watch.app.feature.chat.NotificationSoundToggle
import kotlinx.coroutines.launch

private data class NotificationsSnapshot(
    val items: List<ApiNotificationItem>,
    val page: Int,
    val totalPages: Int,
    val unreadCount: Int,
    val preferences: ApiNotificationPreferences?,
)
private val notificationsCacheKey = TabDataKey<NotificationsSnapshot>()

@Composable
fun NotificationsScreen(
    accountId: String,
    repository: NotificationsRepository,
    onOpenNotification: ((ApiNotificationItem) -> Unit)? = null,
    onUnreadCountChanged: ((Int) -> Unit)? = null,
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val notificationManager = remember(context) { WatchNotificationManager(context) }

    val cache = LocalWatchTabDataCache.current
    val cached = remember(cache) { cache.read(notificationsCacheKey) }
    var hasSnapshot by remember { mutableStateOf(cached != null) }
    var loading by remember { mutableStateOf(cached == null) }
    var busy by remember { mutableStateOf(false) }
    var items by remember { mutableStateOf(cached?.items.orEmpty()) }
    var currentPage by remember { mutableIntStateOf(cached?.page ?: 1) }
    var totalPages by remember { mutableIntStateOf(cached?.totalPages ?: 0) }
    var unreadCount by remember { mutableIntStateOf(cached?.unreadCount ?: 0) }
    var preferences by remember { mutableStateOf(cached?.preferences) }
    var showPreferences by remember { mutableStateOf(false) }
    var hasOsPermission by remember { mutableStateOf(notificationManager.hasPostNotificationPermission()) }
    var banner by remember { mutableStateOf<String?>(null) }
    var bannerError by remember { mutableStateOf(false) }

    val permissionLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestPermission(),
    ) { granted ->
        hasOsPermission = granted
        if (granted) {
            NotificationPollWorker.schedule(context, accountId)
            PushWork.enqueueRegistration(context, accountId)
        }
    }

    fun saveSnapshot() {
        if (hasSnapshot) cache.write(
            notificationsCacheKey, NotificationsSnapshot(items, currentPage, totalPages, unreadCount, preferences),
        )
    }

    fun load(page: Int = 1, append: Boolean = false) {
        scope.launch {
            if (!append) loading = !hasSnapshot
            try {
                val res = repository.listNotifications(page = page, includeScreenings = true)
                items = if (append) (items + res.items).distinctBy { it.id } else res.items
                currentPage = res.page
                totalPages = res.totalPages
                unreadCount = res.unreadCount
                onUnreadCountChanged?.invoke(res.unreadCount)
                hasSnapshot = true
                saveSnapshot()
            } catch (e: ApiException) {
                if (e.status == 401 || e.status == 403) {
                    cache.remove(notificationsCacheKey)
                    items = emptyList()
                    unreadCount = 0
                    preferences = null
                    hasSnapshot = false
                }
                banner = e.message
                bannerError = true
            } finally {
                loading = false
            }
        }
    }

    LaunchedEffect(Unit) {
        load(page = 1)
        if (hasOsPermission) {
            NotificationPollWorker.schedule(context, accountId)
            PushWork.enqueueRegistration(context, accountId)
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(horizontal = 16.dp, vertical = 12.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Column {
                Text("Notifications", style = MaterialTheme.typography.headlineLarge)
                if (unreadCount > 0) {
                    Text(
                        "$unreadCount unread",
                        style = MaterialTheme.typography.bodySmall,
                        color = WatchColors.textSecondary,
                    )
                }
            }
            Row(horizontalArrangement = Arrangement.spacedBy(4.dp), verticalAlignment = Alignment.CenterVertically) {
                if (!showPreferences) IconButton(onClick = { load(page = 1) }, enabled = !loading) {
                    WatchIcon(WatchIcons.Refresh01, "Refresh notifications")
                }
                if (!showPreferences && unreadCount > 0) {
                    WatchSecondaryButton(
                        text = "Mark all read",
                        busy = busy,
                        onClick = {
                            scope.launch {
                                busy = true
                                try {
                                    repository.markAllRead(includeScreenings = true)
                                    items = items.map { it.copy(readAt = it.readAt ?: "now", unreadCount = 0) }
                                    unreadCount = 0
                                    saveSnapshot()
                                    onUnreadCountChanged?.invoke(0)
                                } catch (e: ApiException) {
                                    banner = e.message
                                    bannerError = true
                                } finally {
                                    busy = false
                                }
                            }
                        },
                    )
                }
            }
        }

        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            listOf(false to "Inbox", true to "Preferences").forEach { (isPreferences, label) ->
                FilterChip(
                    selected = showPreferences == isPreferences,
                    onClick = { showPreferences = isPreferences },
                    label = { Text(label) },
                    colors = FilterChipDefaults.filterChipColors(
                        selectedContainerColor = WatchTokens.colorAction,
                        selectedLabelColor = WatchTokens.colorActionText,
                    ),
                )
            }
        }

        if (!hasOsPermission && Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            WatchSurfaceCard {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text("Device alerts disabled", style = MaterialTheme.typography.titleSmall)
                        Text(
                            "Allow notifications so Watch can alert you in the background.",
                            style = MaterialTheme.typography.bodySmall,
                            color = WatchColors.textSecondary,
                        )
                    }
                    WatchPrimaryButton(
                        text = "Allow",
                        onClick = { permissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS) },
                    )
                }
            }
        }

        if (showPreferences) {
            NotificationPreferencesSection(repository) { updated ->
                preferences = updated
                saveSnapshot()
            }
            return@Column
        }

        if (banner != null) {
            WatchBanner(message = banner!!, isError = bannerError)
        }

        if (loading) {
            Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                CircularProgressIndicator(color = WatchTokens.colorTextPrimary)
            }
        } else if (items.isEmpty()) {
            WatchEmptyState(
                title = "All caught up",
                description = "Friend requests, direct messages, room mentions, invites, and screening reminders appear here.",
                icon = WatchIcons.Notification02,
            )
        } else {
            LazyColumn(
                modifier = Modifier.fillMaxSize(),
                contentPadding = PaddingValues(bottom = 16.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                items(items, key = { it.id }) { item ->
                    val unread = item.readAt == null
                    val (title, body) = WatchNotificationManager.formatNotificationCopy(item)
                    val icon = when (item.kind) {
                        "friend_request" -> WatchIcons.UserAdd01
                        "direct_message" -> WatchIcons.Message01
                        "missed_call" -> WatchIcons.ComputerVideo
                        "room_invitation" -> WatchIcons.MeetingRoom
                        "screening_reminder" -> WatchIcons.TimeQuarter
                        "media_processing_complete" -> WatchIcons.FolderVideo
                        "account_password_changed", "account_email_changed" -> WatchIcons.SecurityCheck
                        else -> WatchIcons.Notification02
                    }
                    WatchSurfaceCard(
                        elevated = unread,
                        borderColor = if (unread) WatchTokens.colorAction.copy(alpha = 0.45f) else WatchTokens.colorBorder,
                        modifier = Modifier.clickable {
                            if (unread) {
                                scope.launch {
                                    runCatching { repository.markRead(item.id) }.onSuccess { updated ->
                                        items = items.map { if (it.id == updated.id) updated else it }
                                        unreadCount = (unreadCount - item.unreadCount).coerceAtLeast(0)
                                        saveSnapshot()
                                        onUnreadCountChanged?.invoke(unreadCount)
                                    }
                                }
                            }
                            onOpenNotification?.invoke(item)
                        },
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(12.dp),
                        ) {
                            WatchIcon(
                                icon = icon,
                                contentDescription = null,
                                size = 20.dp,
                                tint = if (unread) WatchTokens.colorTextPrimary else WatchColors.textMuted,
                            )
                            Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                                ) {
                                    Text(
                                        text = title,
                                        style = MaterialTheme.typography.titleSmall,
                                        fontWeight = if (unread) FontWeight.SemiBold else FontWeight.Medium,
                                    )
                                    if (unread) {
                                        Surface(shape = CircleShape, color = WatchTokens.colorAction) {
                                            Box(Modifier.size(7.dp))
                                        }
                                    }
                                }
                                Text(body, style = MaterialTheme.typography.bodyMedium, color = WatchColors.textSecondary)
                                Text(
                                    item.updatedAt.take(16).replace('T', ' '),
                                    style = MaterialTheme.typography.labelSmall,
                                    color = WatchColors.textMuted,
                                )
                            }
                            if (unread) {
                                TextButton(
                                    onClick = {
                                        scope.launch {
                                            try {
                                                val updated = repository.markRead(item.id)
                                                items = items.map { if (it.id == updated.id) updated else it }
                                                unreadCount = (unreadCount - item.unreadCount).coerceAtLeast(0)
                                                saveSnapshot()
                                                onUnreadCountChanged?.invoke(unreadCount)
                                            } catch (e: ApiException) {
                                                banner = e.message
                                                bannerError = true
                                            }
                                        }
                                    },
                                ) {
                                    Text("Read", color = WatchTokens.colorTextPrimary)
                                }
                            }
                        }
                    }
                }

                if (currentPage < totalPages) {
                    item {
                        WatchSecondaryButton(
                            text = "Load older notifications",
                            onClick = { load(page = currentPage + 1, append = true) },
                            modifier = Modifier.fillMaxWidth(),
                        )
                    }
                }
            }
        }
    }
}

@Composable
internal fun NotificationPreferencesCard(
    preferences: ApiNotificationPreferences,
    busy: Boolean,
    onUpdate: (ApiNotificationPreferencesPatch) -> Unit,
) {
    WatchSurfaceCard(elevated = true) {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text("Notification categories", style = MaterialTheme.typography.titleMedium)
            PreferenceToggleRow(
                label = "Friend requests",
                checked = preferences.friendRequests,
                enabled = !busy,
                onCheckedChange = { onUpdate(ApiNotificationPreferencesPatch(friendRequests = it)) },
            )
            PreferenceToggleRow(
                label = "Direct messages",
                checked = preferences.directMessages,
                enabled = !busy,
                onCheckedChange = { onUpdate(ApiNotificationPreferencesPatch(directMessages = it)) },
            )
            PreferenceToggleRow(
                label = "Room mentions",
                checked = preferences.roomMentions,
                enabled = !busy,
                onCheckedChange = { onUpdate(ApiNotificationPreferencesPatch(roomMentions = it)) },
            )
            PreferenceToggleRow(
                label = "Room invitations",
                checked = preferences.roomInvitations,
                enabled = !busy,
                onCheckedChange = { onUpdate(ApiNotificationPreferencesPatch(roomInvitations = it)) },
            )
            PreferenceToggleRow(
                label = "Video processing",
                checked = preferences.mediaProcessing,
                enabled = !busy,
                onCheckedChange = { onUpdate(ApiNotificationPreferencesPatch(mediaProcessing = it)) },
            )
            PreferenceToggleRow(
                label = "Account security",
                checked = preferences.accountSecurity,
                enabled = !busy,
                onCheckedChange = { onUpdate(ApiNotificationPreferencesPatch(accountSecurity = it)) },
            )
        }
    }
}

@Composable
internal fun PreferenceToggleRow(
    label: String,
    checked: Boolean,
    enabled: Boolean,
    onCheckedChange: (Boolean) -> Unit,
) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceBetween,
    ) {
        Text(label, style = MaterialTheme.typography.bodyMedium)
        Switch(checked = checked, onCheckedChange = onCheckedChange, enabled = enabled)
    }
}

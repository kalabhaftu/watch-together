package com.watch.app.feature.notifications

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Snackbar
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.SnackbarResult
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import com.watch.app.core.design.WatchTokens
import com.watch.app.feature.chat.WatchNotificationSound
import com.watch.app.feature.shell.WatchRoute
import com.watch.app.feature.social.DirectMessagesRepository
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.flow.receiveAsFlow
import kotlinx.coroutines.launch

@Composable
internal fun ForegroundNotificationHost(
    accountId: String,
    route: WatchRoute,
    viewingConversationId: String?,
    notifications: NotificationsRepository,
    messages: DirectMessagesRepository,
    onUnreadCount: (Int) -> Unit,
    onOpen: (ApiNotificationItem) -> Unit,
    onSessionExpired: () -> Unit,
) {
    val owner = LocalLifecycleOwner.current
    val context = LocalContext.current.applicationContext
    val scope = rememberCoroutineScope()
    val monitor = remember(accountId, notifications, messages) { ForegroundNotificationMonitor(notifications, messages) }
    val alerts = remember(monitor) { Channel<ApiNotificationItem>(Channel.CONFLATED) }
    val host = remember(monitor) { SnackbarHostState() }
    val currentRoute by rememberUpdatedState(route)
    val currentConversation by rememberUpdatedState(viewingConversationId)
    val updateCount by rememberUpdatedState(onUnreadCount)
    val open by rememberUpdatedState(onOpen)
    val expired by rememberUpdatedState(onSessionExpired)

    LaunchedEffect(owner, monitor) {
        owner.lifecycle.repeatOnLifecycle(Lifecycle.State.STARTED) {
            monitor.observe(
                onUnreadCount = updateCount,
                onAlert = { item ->
                    val viewing = when (val screen = currentRoute) {
                        WatchRoute.Notifications -> true
                        WatchRoute.Friends -> item.kind == "friend_request"
                        is WatchRoute.Messages -> item.kind == "direct_message" &&
                            currentConversation?.equals(item.resourceId, ignoreCase = true) == true
                        is WatchRoute.RoomDetail -> item.kind == "room_mention" && screen.roomId.equals(item.resourceId, true)
                        else -> false
                    }
                    if (!viewing) alerts.trySend(item)
                },
                onSessionExpired = expired,
            )
        }
    }
    LaunchedEffect(alerts) {
        alerts.receiveAsFlow().collectLatest { item ->
            val (title, body) = WatchNotificationManager.formatNotificationCopy(item)
            WatchNotificationSound.play(context)
            if (host.showSnackbar("$title - $body", actionLabel = "Open") == SnackbarResult.ActionPerformed) {
                scope.launch { runCatching { monitor.markRead(item) } }
                open(item)
            }
        }
    }
    Box(Modifier.fillMaxSize()) {
        SnackbarHost(
            hostState = host,
            modifier = Modifier.align(Alignment.TopCenter).padding(horizontal = 12.dp, vertical = 8.dp),
        ) { data ->
            Snackbar(
                snackbarData = data,
                containerColor = WatchTokens.colorElevated,
                contentColor = WatchTokens.colorTextPrimary,
                actionColor = WatchTokens.colorAccent,
            )
        }
    }
}

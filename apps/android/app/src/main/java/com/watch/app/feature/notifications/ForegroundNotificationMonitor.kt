package com.watch.app.feature.notifications

import com.watch.app.core.network.ApiException
import com.watch.app.core.network.SseConnectionState
import com.watch.app.feature.social.DirectMessagesRepository
import com.watch.app.feature.social.DmAccountEvent
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.isActive
import kotlinx.coroutines.withTimeoutOrNull

/** Account-scoped foreground alerts. The event stream wakes the feed for message changes. */
internal class ForegroundNotificationMonitor(
    private val notifications: NotificationsRepository,
    private val messages: DirectMessagesRepository,
) {
    private var versions: Map<String, String>? = null

    suspend fun observe(
        onUnreadCount: (Int) -> Unit,
        onAlert: (ApiNotificationItem) -> Unit,
        onSessionExpired: () -> Unit,
    ) = coroutineScope {
        val wake = Channel<Unit>(Channel.CONFLATED)
        val events = messages.subscribeAccountEvents(
            scope = this,
            onState = { if (it == SseConnectionState.CONNECTED) wake.trySend(Unit) },
            onEvent = { if (it is DmAccountEvent.MessagesChanged || it is DmAccountEvent.CallChanged) wake.trySend(Unit) },
        )
        try {
            while (isActive) {
                try {
                    val page = notifications.listNotifications(includeScreenings = true)
                    onUnreadCount(page.unreadCount)
                    val previous = versions
                    val current = page.items.associate { it.id to "${it.updatedAt}|${it.unreadCount}|${it.readAt}" }
                    versions = current
                    if (previous != null) {
                        page.items.filter { it.readAt == null && previous[it.id] != current[it.id] }
                            .take(3).forEach(onAlert)
                    }
                } catch (e: CancellationException) {
                    throw e
                } catch (e: ApiException) {
                    if (e.status == 401) {
                        onSessionExpired()
                        break
                    }
                } catch (_: Exception) {
                    // Retry on the next wake or poll after a malformed response.
                }
                // Friend, room and screening notifications have no account event stream.
                withTimeoutOrNull(45_000L) { wake.receive() }
            }
        } finally {
            events.cancel()
            wake.close()
        }
    }

    suspend fun markRead(item: ApiNotificationItem) {
        notifications.markRead(item.id)
    }
}

package com.watch.app.feature.notifications

import android.content.Context
import android.content.Intent
import android.net.Uri
import com.watch.app.MainActivity
import com.watch.app.feature.shell.WatchRoute

internal data class NotificationDestination(val accountId: String, val notificationId: String, val route: WatchRoute)

/** Keeps notification routing consistent between the feed and Android's notification tray. */
internal object NotificationNavigation {
    private const val ACTION = "com.watch.app.OPEN_NOTIFICATION"
    private const val ACCOUNT = "notification_account"
    private const val KIND = "notification_kind"
    private const val RESOURCE = "notification_resource"
    private val idPattern = Regex("[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}")

    fun route(kind: String, resourceId: String): WatchRoute? = when (kind) {
        "friend_request" -> WatchRoute.Friends
        "direct_message" -> resourceId.takeIf(idPattern::matches)?.let { WatchRoute.Messages(conversationId = it) }
        "missed_call" -> WatchRoute.Messages()
        "room_invitation" -> WatchRoute.Rooms()
        "room_mention" -> resourceId.takeIf(idPattern::matches)?.let { WatchRoute.RoomDetail(it) }
        "screening_reminder" -> resourceId.takeIf(idPattern::matches)?.let { WatchRoute.Screenings(it) }
        "media_processing_complete" -> resourceId.takeIf(idPattern::matches)?.let { WatchRoute.MediaProcessing(it) }
        "account_password_changed", "account_email_changed" -> resourceId.takeIf(idPattern::matches)?.let { WatchRoute.Account }
        else -> null
    }

    fun intent(context: Context, accountId: String, item: ApiNotificationItem): Intent? {
        if (!idPattern.matches(accountId) || !idPattern.matches(item.id) || route(item.kind, item.resourceId) == null) return null
        if (item.kind in setOf("account_password_changed", "account_email_changed") &&
            !item.resourceId.equals(accountId, ignoreCase = true)) return null
        return Intent(context, MainActivity::class.java).apply {
            action = ACTION
            data = Uri.Builder().scheme("watch-notification").authority("open")
                .appendPath(accountId).appendPath(item.id).build()
            flags = Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP
            putExtra(ACCOUNT, accountId)
            putExtra(KIND, item.kind)
            putExtra(RESOURCE, item.resourceId)
        }
    }

    fun parse(intent: Intent?): NotificationDestination? {
        if (intent?.action != ACTION) return null
        val account = intent.getStringExtra(ACCOUNT)?.takeIf(idPattern::matches) ?: return null
        val kind = intent.getStringExtra(KIND) ?: return null
        val resource = intent.getStringExtra(RESOURCE) ?: return null
        if (kind in setOf("account_password_changed", "account_email_changed") &&
            !resource.equals(account, ignoreCase = true)) return null
        val uri = intent.data ?: return null
        if (uri.scheme != "watch-notification" || uri.authority != "open" || uri.pathSegments.size != 2 ||
            !uri.pathSegments[0].equals(account, ignoreCase = true)) return null
        val notificationId = uri.pathSegments[1].takeIf(idPattern::matches) ?: return null
        return NotificationDestination(account, notificationId, route(kind, resource) ?: return null)
    }
}

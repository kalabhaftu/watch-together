package com.watch.app.feature.notifications

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import com.watch.app.R
import com.watch.app.feature.chat.NotificationSoundPreference
import kotlinx.coroutines.flow.first
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json

private val Context.notificationStateStore by preferencesDataStore(name = "watch_notification_poll_state")

class WatchNotificationManager(private val context: Context) {

    private val seenKey = stringPreferencesKey("seen_notification_versions_json")
    private val json = Json { ignoreUnknownKeys = true }

    fun ensureChannel() {
        val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
        val existing = manager.getNotificationChannel(CHANNEL_ID)
        if (existing != null) return
        val channel = NotificationChannel(
            CHANNEL_ID,
            "Watch activity",
            NotificationManager.IMPORTANCE_DEFAULT,
        ).apply {
            description = "Friend requests, direct messages, room mentions, invites, and screening reminders."
        }
        manager.createNotificationChannel(channel)
    }

    fun hasPostNotificationPermission(): Boolean {
        if (!NotificationManagerCompat.from(context).areNotificationsEnabled()) return false
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return true
        return ContextCompat.checkSelfPermission(
            context,
            Manifest.permission.POST_NOTIFICATIONS,
        ) == PackageManager.PERMISSION_GRANTED
    }

    suspend fun notifyNewItems(accountId: String, items: List<ApiNotificationItem>) {
        ensureChannel()
        val unread = items.filter { it.readAt == null }
        if (unread.isEmpty()) return

        val prefs = context.notificationStateStore.data.first()
        val seen = prefs[seenKey]
            ?.let { runCatching { json.decodeFromString<Map<String, String>>(it) }.getOrNull() }
            ?.toMutableMap()
            ?: mutableMapOf()

        val fresh = unread.filter { item ->
            val version = "${item.updatedAt}|${item.unreadCount}"
            seen["$accountId:${item.id}"] != version
        }

        if (fresh.isEmpty()) return

        for (item in unread) {
            seen["$accountId:${item.id}"] = "${item.updatedAt}|${item.unreadCount}"
        }
        val trimmed = if (seen.size > 100) {
            seen.entries.toList().takeLast(100).associate { it.key to it.value }
        } else {
            seen
        }
        context.notificationStateStore.edit { store ->
            store[seenKey] = json.encodeToString(trimmed)
        }

        if (!hasPostNotificationPermission()) return

        val manager = NotificationManagerCompat.from(context)
        for (item in fresh.take(5)) {
            val (title, body) = formatNotificationCopy(item)
            val intent = NotificationNavigation.intent(context, accountId, item)
            val pendingIntent = intent?.let {
                PendingIntent.getActivity(context, 0, it, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
            }
            val builder = NotificationCompat.Builder(context, CHANNEL_ID)
                .setSmallIcon(R.drawable.ic_watch_mark)
                .setContentTitle(title)
                .setContentText(body)
                .setPriority(NotificationCompat.PRIORITY_DEFAULT)
                .setSilent(!NotificationSoundPreference.isEnabled(context))
                .setAutoCancel(true)
            if (pendingIntent != null) {
                builder.setContentIntent(pendingIntent)
            }
            try {
                manager.notify(CHANNEL_ID, item.id.hashCode(), builder.build())
            } catch (_: SecurityException) {
                // Permission may have been revoked between check and notify.
            }
        }
    }

    fun clearTrayNotifications() {
        val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
        manager.activeNotifications.filter { it.notification.channelId == CHANNEL_ID }.forEach {
            manager.cancel(it.tag, it.id)
        }
    }

    suspend fun clearPollState() {
        context.notificationStateStore.edit { it.remove(seenKey) }
    }

    companion object {
        const val CHANNEL_ID = "watch_activity"

        fun formatNotificationCopy(item: ApiNotificationItem): Pair<String, String> {
            val actorName = item.actor?.displayName?.takeIf { it.isNotBlank() }
                ?: item.actor?.username?.let { "@$it" }
                ?: "Someone"
            val roomLabel = item.resourceName?.takeIf { it.isNotBlank() } ?: "a room"
            return when (item.kind) {
                "friend_request" -> "Friend request" to "$actorName sent you a friend request."
                "direct_message" -> "Direct message from $actorName" to if (item.unreadCount > 1) {
                    "${item.unreadCount} unread messages"
                } else {
                    "Sent you a message"
                }
                "missed_call" -> "Missed call" to "$actorName called you."
                "room_mention" -> "Mentioned in $roomLabel" to "$actorName mentioned you."
                "room_invitation" -> "Room invitation" to "$actorName invited you to $roomLabel."
                "screening_reminder" -> "Screening starting soon" to "$roomLabel screening reminder."
                "media_processing_complete" -> "Media processing complete" to
                    (item.resourceName?.takeIf { it.isNotBlank() }?.let { "$it is ready in your media library." }
                        ?: "Your video is ready in your media library.")
                "account_password_changed" -> "Account security" to "Your password was changed. Review your account settings."
                "account_email_changed" -> "Account security" to "Your email address was changed. Review your account settings."
                else -> "Watch notification" to "$actorName · $roomLabel"
            }
        }
    }
}

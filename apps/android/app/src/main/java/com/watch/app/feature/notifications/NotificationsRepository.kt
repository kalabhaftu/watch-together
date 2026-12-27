package com.watch.app.feature.notifications

import com.watch.app.core.network.WatchHttpClient
import kotlinx.serialization.Serializable

@Serializable
data class ApiNotificationActor(
    val id: String,
    val username: String,
    val displayName: String,
)

@Serializable
data class ApiNotificationItem(
    val id: String,
    val kind: String,
    val actor: ApiNotificationActor? = null,
    val resourceId: String,
    val resourceName: String? = null,
    val unreadCount: Int = 1,
    val createdAt: String,
    val updatedAt: String,
    val readAt: String? = null,
)

@Serializable
data class ApiNotificationsPage(
    val page: Int = 1,
    val totalPages: Int = 0,
    val unreadCount: Int = 0,
    val items: List<ApiNotificationItem> = emptyList(),
)

@Serializable
private data class ApiNotificationReadResponse(
    val notification: ApiNotificationItem,
)

@Serializable
private data class ApiMarkAllReadResponse(
    val updatedCount: Int = 0,
)

@Serializable
data class ApiNotificationPreferences(
    val friendRequests: Boolean = true,
    val directMessages: Boolean = true,
    val roomMentions: Boolean = true,
    val roomInvitations: Boolean = true,
)

@Serializable
private data class ApiNotificationPreferencesResponse(
    val preferences: ApiNotificationPreferences,
)

@Serializable
data class ApiNotificationPreferencesPatch(
    val friendRequests: Boolean? = null,
    val directMessages: Boolean? = null,
    val roomMentions: Boolean? = null,
    val roomInvitations: Boolean? = null,
)

class NotificationsRepository(private val http: WatchHttpClient) {

    suspend fun listNotifications(
        page: Int = 1,
        includeScreenings: Boolean = true,
    ): ApiNotificationsPage {
        val boundedPage = page.coerceIn(1, 100)
        val suffix = (if (includeScreenings) "&includeScreenings=1" else "") + "&includeCalls=1"
        return http.get("/notifications?page=$boundedPage$suffix")
    }

    suspend fun markRead(notificationId: String): ApiNotificationItem =
        http.postEmpty<ApiNotificationReadResponse>("/notifications/${notificationId.lowercase()}/read").notification

    suspend fun markAllRead(includeScreenings: Boolean = true): Int {
        val suffix = if (includeScreenings) "?includeScreenings=1&includeCalls=1" else "?includeCalls=1"
        return http.postEmpty<ApiMarkAllReadResponse>("/notifications/read-all$suffix").updatedCount
    }

    suspend fun getPreferences(): ApiNotificationPreferences =
        http.get<ApiNotificationPreferencesResponse>("/notifications/preferences").preferences

    suspend fun updatePreferences(patch: ApiNotificationPreferencesPatch): ApiNotificationPreferences =
        http.patchJson<ApiNotificationPreferencesPatch, ApiNotificationPreferencesResponse>(
            "/notifications/preferences",
            patch,
        ).preferences
}

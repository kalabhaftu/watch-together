package com.watch.app.core.contracts

import kotlinx.serialization.Serializable

@Serializable
data class AppNotification(
    val id: String,
    val kind: String,
    val title: String = "",
    val body: String = "",
    val referenceId: String? = null,
    val count: Int = 1,
    val readAt: String? = null,
    val createdAt: String,
    val updatedAt: String? = null,
)

@Serializable
data class NotificationsResponse(
    val notifications: List<AppNotification>,
    val unreadCount: Int = 0,
    val nextPage: Int? = null,
)

@Serializable
data class NotificationPreferences(
    val friendRequests: Boolean = true,
    val directMessages: Boolean = true,
    val roomMentions: Boolean = true,
    val roomInvitations: Boolean = true,
    val screenings: Boolean = true,
)

@Serializable
data class NotificationPreferencesResponse(
    val preferences: NotificationPreferences,
)

@Serializable
data class NotificationPreferencesPatch(
    val friendRequests: Boolean? = null,
    val directMessages: Boolean? = null,
    val roomMentions: Boolean? = null,
    val roomInvitations: Boolean? = null,
    val screenings: Boolean? = null,
)

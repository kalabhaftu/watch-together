package com.watch.app.feature.shell

import androidx.navigation3.runtime.NavKey
import kotlinx.serialization.Serializable

sealed interface WatchRoute : NavKey {
    @Serializable data object Landing : WatchRoute
    @Serializable data object Login : WatchRoute
    @Serializable data object Register : WatchRoute
    @Serializable data class VerifyEmail(val token: String? = null) : WatchRoute
    @Serializable data class ResetPassword(val token: String? = null) : WatchRoute
    @Serializable data class JoinInvite(val token: String? = null) : WatchRoute
    @Serializable data class ConfirmEmailChange(val token: String? = null) : WatchRoute

    @Serializable data object Home : WatchRoute
    @Serializable data object Discover : WatchRoute
    @Serializable data class Rooms(
        val openCreate: Boolean = false,
        val prefillTitle: String? = null,
        val prefillUrl: String? = null,
        val scheduleInitially: Boolean = false,
    ) : WatchRoute
    @Serializable data class RoomDetail(val roomId: String) : WatchRoute
    @Serializable data class RoomSlug(val slug: String, val linkOrigin: String) : WatchRoute
    @Serializable data class GuestRoom(val roomId: String) : WatchRoute
    @Serializable data class QueueSuggestions(val roomId: String? = null) : WatchRoute
    @Serializable data class Screenings(val roomId: String? = null) : WatchRoute

    @Serializable data object Friends : WatchRoute
    @Serializable data class Messages(val initialUserId: String? = null, val conversationId: String? = null) : WatchRoute
    @Serializable data object Notifications : WatchRoute

    @Serializable data object MediaLibrary : WatchRoute
    @Serializable data class MediaProcessing(val assetId: String) : WatchRoute
    @Serializable data object Watchlist : WatchRoute
    @Serializable data class PrivateMedia(val assetId: String, val title: String, val positionMs: Long = 0L) : WatchRoute
    @Serializable data object WatchHistory : WatchRoute
    @Serializable data object Account : WatchRoute

    @Serializable data object Help : WatchRoute
    @Serializable data object Connection : WatchRoute
    @Serializable data object Terms : WatchRoute
    @Serializable data object Privacy : WatchRoute
}

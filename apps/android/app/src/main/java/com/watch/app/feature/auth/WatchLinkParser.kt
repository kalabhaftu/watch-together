package com.watch.app.feature.auth

import android.content.Intent
import com.watch.app.feature.shell.WatchRoute
import com.watch.app.feature.rooms.parseRoomSlugPath
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull

/** Accepts Watch links shared by the user or delivered to the activity. */
object WatchLinkParser {
    private val sharedUrl = Regex("https?://[^\\s<>]+", RegexOption.IGNORE_CASE)
    private val roomId = Regex("^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$")

    fun parse(intent: Intent?): WatchRoute? {
        val raw = intent?.dataString ?: if (intent?.action == Intent.ACTION_SEND) {
            val shared = intent.getCharSequenceExtra(Intent.EXTRA_TEXT)?.take(4096)?.toString() ?: return null
            sharedUrl.find(shared)?.value?.trimEnd(')', ']', '.', ',')
        } else null
        val url = raw?.toHttpUrlOrNull() ?: return null
        if (url.username.isNotEmpty() || url.password.isNotEmpty()) return null
        val slug = parseRoomSlugPath(url.encodedPath)
        if (slug != null) {
            val origin = url.newBuilder().encodedPath("/").query(null).fragment(null).build().toString().trimEnd('/')
            return WatchRoute.RoomSlug(slug, origin)
        }
        val token = AuthViewModel.extractTokenFromUrl(raw)
        return when (url.encodedPath.trimEnd('/')) {
            "/verify", "/verify-email" -> WatchRoute.VerifyEmail(token)
            "/reset-password" -> WatchRoute.ResetPassword(token)
            "/change-email" -> WatchRoute.ConfirmEmailChange(token)
            "/join" -> WatchRoute.JoinInvite(token)
            else -> {
                val segments = url.pathSegments
                val id = segments.getOrNull(1)?.takeIf { roomId.matches(it) } ?: return null
                when (segments.firstOrNull()) {
                    "rooms" -> WatchRoute.RoomDetail(id)
                    "guest-room" -> WatchRoute.GuestRoom(id)
                    else -> null
                }
            }
        }
    }
}

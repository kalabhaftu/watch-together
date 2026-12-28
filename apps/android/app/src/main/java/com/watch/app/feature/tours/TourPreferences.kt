package com.watch.app.feature.tours

import android.content.Context

enum class TourKind { HOME, ROOM, GUEST_ROOM }

/** Device-local onboarding state, scoped to the signed-in account. */
class TourPreferences(context: Context) {
    private val preferences = context.applicationContext.getSharedPreferences("watch_product_tours_v1", Context.MODE_PRIVATE)

    private fun key(accountId: String, kind: TourKind) = "${accountId.lowercase()}:${kind.name.lowercase()}"

    fun hasSeen(accountId: String, kind: TourKind): Boolean = preferences.getBoolean("seen:${key(accountId, kind)}", false)

    fun markSeen(accountId: String, kind: TourKind) {
        preferences.edit().putBoolean("seen:${key(accountId, kind)}", true).apply()
    }

    fun requestReplay(accountId: String, kind: TourKind) {
        preferences.edit().putBoolean("replay:${key(accountId, kind)}", true).apply()
    }

    fun consumeReplay(accountId: String, kind: TourKind): Boolean {
        val key = "replay:${key(accountId, kind)}"
        val requested = preferences.getBoolean(key, false)
        if (requested) preferences.edit().remove(key).apply()
        return requested
    }

    fun rememberRoom(accountId: String, roomId: String) {
        if (ROOM_ID.matches(roomId)) preferences.edit().putString("last-room:${accountId.lowercase()}", roomId).apply()
    }

    fun lastRoom(accountId: String): String? = preferences.getString("last-room:${accountId.lowercase()}", null)
        ?.takeIf(ROOM_ID::matches)

    private companion object {
        val ROOM_ID = Regex("[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}")
    }
}

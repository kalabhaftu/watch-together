package com.watch.app.feature.chat

import android.content.Context
import com.watch.app.core.contracts.RoomMessage

/** Call on the main thread with the generation captured before each history request. */
class RoomChatSound(context: Context, val roomId: String, private val currentUserId: String) {
    private val appContext = context.applicationContext
    private var connected = false
    private var visible = true
    private var baseline: Long? = null
    @Volatile var generation: Long = 0
        private set

    @Synchronized
    fun onConnectionChanged(connected: Boolean): Long {
        if (this.connected != connected) {
            this.connected = connected
            generation++
            baseline = null
        }
        return generation
    }

    @Synchronized
    fun onVisibilityChanged(visible: Boolean): Long {
        if (this.visible != visible) {
            this.visible = visible
            generation++
            baseline = null
        }
        return generation
    }

    /** Reset before fetching history after the opt-in changes. */
    @Synchronized
    fun onPreferenceChanged(): Long {
        generation++
        baseline = null
        return generation
    }

    @Synchronized
    fun onLatest(messages: List<RoomMessage>, generation: Long) {
        if (!connected || generation != this.generation) return
        val latest = messages.filter { it.roomId.equals(roomId, ignoreCase = true) }
        val highest = latest.maxOfOrNull { it.sequence } ?: 0L
        val previous = baseline
        baseline = maxOf(previous ?: 0L, highest)
        if (previous == null || highest <= previous || visible || !NotificationSoundPreference.isEnabled(appContext)) return
        val hasNewMessage = latest.any {
            it.sequence > previous && it.deletedAt == null && !it.sender.userId.equals(currentUserId, ignoreCase = true)
        }
        if (hasNewMessage) WatchNotificationSound.play(appContext)
    }

    @Synchronized
    fun release() {
        connected = false
        generation++
        baseline = null
    }
}

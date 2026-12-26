package com.watch.app.feature.chat

import android.content.Context
import android.content.SharedPreferences
import android.media.AudioManager
import android.media.ToneGenerator
import com.watch.app.core.contracts.RoomMessage

/** Device-local opt-in. No room, account, or message data is stored. */
object RoomChatSoundPreference {
    internal fun preferences(context: Context): SharedPreferences =
        context.applicationContext.getSharedPreferences("room_chat_sound", Context.MODE_PRIVATE)

    fun isEnabled(context: Context): Boolean =
        preferences(context).getBoolean("enabled", false)

    fun setEnabled(context: Context, enabled: Boolean) {
        preferences(context).edit().putBoolean("enabled", enabled).apply()
    }
}

/** Call on the main thread with the generation captured before each history request. */
class RoomChatSound(context: Context, val roomId: String, private val currentUserId: String) {
    private val appContext = context.applicationContext
    private var connected = false
    private var visible = true
    private var baseline: Long? = null
    private var tone: ToneGenerator? = null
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
        if (visible) tone?.stopTone()
        return generation
    }

    /** Reset before fetching history after the opt-in changes. */
    @Synchronized
    fun onPreferenceChanged(): Long {
        generation++
        baseline = null
        tone?.stopTone()
        return generation
    }

    @Synchronized
    fun onLatest(messages: List<RoomMessage>, generation: Long) {
        if (!connected || generation != this.generation) return
        val latest = messages.filter { it.roomId.equals(roomId, ignoreCase = true) }
        val highest = latest.maxOfOrNull { it.sequence } ?: 0L
        val previous = baseline
        baseline = maxOf(previous ?: 0L, highest)
        if (previous == null || highest <= previous || visible || !RoomChatSoundPreference.isEnabled(appContext)) return
        val hasNewMessage = latest.any {
            it.sequence > previous && it.deletedAt == null && !it.sender.userId.equals(currentUserId, ignoreCase = true)
        }
        if (hasNewMessage) playTone()
    }

    private fun playTone() {
        try {
            val generator = tone ?: ToneGenerator(AudioManager.STREAM_NOTIFICATION, 65).also { tone = it }
            generator.startTone(ToneGenerator.TONE_PROP_BEEP, 140)
        } catch (_: RuntimeException) {
            // Audio output can be unavailable on the device.
        }
    }

    @Synchronized
    fun release() {
        connected = false
        generation++
        baseline = null
        tone?.release()
        tone = null
    }
}

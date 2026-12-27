package com.watch.app.feature.chat

import android.content.Context
import android.content.SharedPreferences
import android.media.AudioManager
import android.media.ToneGenerator
import android.os.Handler
import android.os.Looper
import android.os.SystemClock

/** Device-local opt-in shared by room chat, direct messages and notifications. */
object NotificationSoundPreference {
    internal fun preferences(context: Context): SharedPreferences =
        context.applicationContext.getSharedPreferences("room_chat_sound", Context.MODE_PRIVATE)

    fun isEnabled(context: Context): Boolean = preferences(context).getBoolean("enabled", false)

    fun setEnabled(context: Context, enabled: Boolean) {
        preferences(context).edit().putBoolean("enabled", enabled).apply()
    }
}

/** Avoid duplicate tones when the same event reaches multiple live subscriptions. */
object WatchNotificationSound {
    private var lastPlayedAt = -800L

    @Synchronized
    fun play(context: Context) {
        if (!NotificationSoundPreference.isEnabled(context)) return
        val now = SystemClock.elapsedRealtime()
        if (now - lastPlayedAt < 800L) return
        try {
            val tone = ToneGenerator(AudioManager.STREAM_NOTIFICATION, 65)
            if (!tone.startTone(ToneGenerator.TONE_PROP_BEEP, 140)) {
                tone.release()
                return
            }
            lastPlayedAt = now
            Handler(Looper.getMainLooper()).postDelayed({ tone.release() }, 220L)
        } catch (_: RuntimeException) {
            // Audio output may be unavailable on this device.
        }
    }
}

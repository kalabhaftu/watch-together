package com.watch.app.feature.player

import android.content.Context
import androidx.core.content.edit
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

/** Device-local preference, kept separately for each room. */
internal class PlaybackDuckingPreference(context: Context, private val roomId: String) {
    private val preferences = context.applicationContext.getSharedPreferences("watch_playback_ducking", Context.MODE_PRIVATE)
    fun enabled(): Boolean = preferences.getBoolean(roomId, false)
    fun setEnabled(enabled: Boolean) { preferences.edit { putBoolean(roomId, enabled) } }
}

/** Holds attenuation briefly after speech stops to avoid abrupt volume changes. */
internal class PlaybackDucking(
    private val scope: CoroutineScope,
    private var enabled: Boolean,
    private val onDuckingChanged: (Boolean) -> Unit,
) {
    private var speaking = false
    private var ducking = false
    private var release: Job? = null

    fun setEnabled(value: Boolean) {
        enabled = value
        update()
    }

    fun setSpeaking(value: Boolean) {
        speaking = value
        update()
    }

    private fun update() {
        release?.cancel()
        release = null
        when {
            !enabled -> setDucking(false)
            speaking -> setDucking(true)
            ducking -> release = scope.launch {
                delay(500L)
                setDucking(false)
            }
        }
    }

    private fun setDucking(value: Boolean) {
        if (ducking == value) return
        ducking = value
        onDuckingChanged(value)
    }

    fun close() { release?.cancel() }
}

internal fun PlayerUiState.outputVolume(): Float {
    val base = if (muted) 0f else localVolume
    return (base * if (voiceDuckingEnabled && remoteSpeakingActive) 0.25f else 1f).coerceIn(0f, 1f)
}

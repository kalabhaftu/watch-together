package com.watch.app.feature.player

import android.os.Handler
import android.os.Looper
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow

/** Opt-in audio switching using the device's reported downstream link speed. */
internal class PlaybackAutomaticAudioFallback(
    private val selectAudio: () -> Boolean,
    private val restoreVideo: () -> Unit,
) {
    private val handler = Handler(Looper.getMainLooper())
    private val mutableEnabled = MutableStateFlow(false)
    val enabled = mutableEnabled.asStateFlow()
    private val mutableAllowed = MutableStateFlow(true)
    val allowed = mutableAllowed.asStateFlow()
    private var active = false
    private var available = false
    private var accountAudioOnly = false
    private var quality = "account"
    private var bandwidthKbps: Int? = null
    private var pending: Transition? = null
    private enum class Transition { AUDIO, VIDEO }

    private val switch = Runnable {
        val transition = pending
        pending = null
        if (transition != desiredTransition()) return@Runnable
        when (transition) {
            Transition.AUDIO -> {
                active = true
                if (!selectAudio()) failed()
            }
            Transition.VIDEO -> {
                active = false
                restoreVideo()
            }
            null -> Unit
        }
    }

    fun update(available: Boolean, accountAudioOnly: Boolean, quality: String) {
        this.available = available
        this.accountAudioOnly = accountAudioOnly
        mutableAllowed.value = !accountAudioOnly
        this.quality = quality
        if (active && accountAudioOnly) {
            failed()
            restoreVideo()
            return
        }
        if (active && quality != "audio-only") {
            failed()
            return
        }
        schedule()
    }

    fun updateBandwidth(kbps: Int?) {
        bandwidthKbps = kbps?.takeIf { it > 0 }
        schedule()
    }

    fun setEnabled(enabled: Boolean) {
        if (enabled && accountAudioOnly) return
        mutableEnabled.value = enabled
        if (!enabled && active) {
            active = false
            restoreVideo()
        } else if (enabled && quality != "account" && !active) {
            restoreVideo()
        }
        schedule()
    }

    fun cancelForManualSelection() = failed()

    fun failed() {
        mutableEnabled.value = false
        active = false
        handler.removeCallbacks(switch)
        pending = null
    }

    fun resetSource(): Boolean {
        val wasActive = active
        active = false
        available = false
        quality = "account"
        handler.removeCallbacks(switch)
        pending = null
        return wasActive
    }

    private fun desiredTransition(): Transition? {
        if (!enabled.value || !available || accountAudioOnly) return null
        val speed = bandwidthKbps ?: return null
        return when {
            !active && quality == "account" && speed <= 500 -> Transition.AUDIO
            active && quality == "audio-only" && speed > 500 -> Transition.VIDEO
            else -> null
        }
    }

    private fun schedule() {
        val next = desiredTransition()
        if (next == pending) return
        handler.removeCallbacks(switch)
        pending = next
        if (next != null) handler.postDelayed(switch, if (next == Transition.AUDIO) 15_000L else 30_000L)
    }
}

package com.watch.app.feature.player

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.os.Handler
import android.os.Looper

/** Audio focus for a subscribed host stream, independent of call routing. */
internal class PlaybackStreamAudioFocus(context: Context, private val onVolumeChanged: (Float) -> Unit) {
    private val audio = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
    private var request: AudioFocusRequest? = null
    private var generation = 0

    fun acquire(): Boolean {
        release()
        val current = ++generation
        val focus = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
            .setAudioAttributes(AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_MEDIA)
                .setContentType(AudioAttributes.CONTENT_TYPE_MOVIE).build())
            .setOnAudioFocusChangeListener({ change ->
                if (generation == current) when (change) {
                    AudioManager.AUDIOFOCUS_GAIN -> onVolumeChanged(1f)
                    AudioManager.AUDIOFOCUS_LOSS_TRANSIENT_CAN_DUCK -> onVolumeChanged(.2f)
                    AudioManager.AUDIOFOCUS_LOSS, AudioManager.AUDIOFOCUS_LOSS_TRANSIENT -> onVolumeChanged(0f)
                }
            }, Handler(Looper.getMainLooper()))
            .build()
        if (audio.requestAudioFocus(focus) != AudioManager.AUDIOFOCUS_REQUEST_GRANTED) return false
        request = focus
        onVolumeChanged(1f)
        return true
    }

    fun release() {
        generation++
        request?.let { audio.abandonAudioFocusRequest(it) }
        request = null
    }
}

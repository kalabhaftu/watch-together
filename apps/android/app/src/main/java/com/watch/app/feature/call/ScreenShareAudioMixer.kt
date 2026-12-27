package com.watch.app.feature.call

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import androidx.annotation.RequiresApi
import androidx.core.content.ContextCompat
import io.livekit.android.audio.ScreenAudioCapturer
import io.livekit.android.room.Room
import io.livekit.android.room.track.LocalAudioTrack
import io.livekit.android.room.track.Track

/**
 * LiveKit mixes permitted device playback into the active microphone track.
 * Detach before muting the microphone or stopping the screen share.
 */
internal class ScreenShareAudioMixer(private val context: Context) {
    private var audioTrack: LocalAudioTrack? = null
    private var capturer: ScreenAudioCapturer? = null

    @RequiresApi(Build.VERSION_CODES.Q)
    fun attach(room: Room): Boolean {
        stop()
        if (ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            return false
        }
        val participant = room.localParticipant
        if (!participant.isMicrophoneEnabled) return false
        val screen = participant.getTrackPublication(Track.Source.SCREEN_SHARE)?.track ?: return false
        val microphone = participant.getTrackPublication(Track.Source.MICROPHONE)?.track as? LocalAudioTrack ?: return false
        val capture = ScreenAudioCapturer.createFromScreenShareTrack(screen) ?: return false
        try {
            capture.gain = 0.1f
            microphone.setAudioBufferCallback(capture)
            audioTrack = microphone
            capturer = capture
            return true
        } catch (error: Exception) {
            capture.releaseAudioResources()
            throw error
        }
    }

    fun stop() {
        val track = audioTrack
        val capture = capturer
        audioTrack = null
        capturer = null
        runCatching { track?.setAudioBufferCallback(null) }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            runCatching { capture?.releaseAudioResources() }
        }
    }
}

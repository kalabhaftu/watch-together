package com.watch.app.feature.player

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import androidx.core.content.ContextCompat
import io.livekit.android.room.Room
import io.livekit.android.room.participant.AudioTrackPublishOptions
import io.livekit.android.room.track.LocalAudioTrack
import io.livekit.android.room.track.LocalAudioTrackOptions
import io.livekit.android.room.track.Track

/** Owns the explicitly permitted LiveKit audio clock for a file stream. */
internal class LocalFileAudioPublisher(private val context: Context) {
    private var room: Room? = null
    private var track: LocalAudioTrack? = null

    suspend fun publish(room: Room, buffer: FileStreamAudioBuffer) {
        check(ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
            "Microphone permission is required by the LiveKit audio clock."
        }
        val audio = room.localParticipant.createAudioTrack(
            name = "Watch file audio",
            options = LocalAudioTrackOptions(
                noiseSuppression = false, echoCancellation = false, autoGainControl = false,
                highPassFilter = false, typingNoiseDetection = false,
            ),
        )
        this.room = room
        track = audio
        // Install the replacement before starting or publishing. Never transmit microphone samples.
        audio.setAudioBufferCallback(buffer)
        audio.start()
        val published = room.localParticipant.publishAudioTrack(
            audio, AudioTrackPublishOptions(name = "Watch file audio", source = Track.Source.SCREEN_SHARE_AUDIO, dtx = false),
        )
        check(published) { "File audio could not be published." }
    }

    fun stop() {
        val current = track ?: return
        val participant = room?.localParticipant
        track = null
        room = null
        // Keep the replacement installed through disposal, even if unpublishing fails.
        runCatching { participant?.unpublishTrack(current) }
        runCatching { current.stop() }
        runCatching { current.dispose() }
    }
}

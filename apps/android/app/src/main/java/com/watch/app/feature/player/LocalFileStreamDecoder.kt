package com.watch.app.feature.player

import android.content.Context
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.view.Surface
import androidx.annotation.OptIn
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.common.TrackSelectionParameters
import androidx.media3.common.Tracks
import androidx.media3.common.util.UnstableApi
import androidx.media3.exoplayer.DefaultRenderersFactory
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.audio.AudioCapabilities
import androidx.media3.exoplayer.audio.AudioSink
import androidx.media3.exoplayer.audio.DefaultAudioSink
import androidx.media3.exoplayer.audio.TeeAudioProcessor
import com.watch.app.core.contracts.PlaybackSnapshot
import com.watch.app.feature.call.ScreenShareQualityProfile
import io.livekit.android.room.track.video.VideoFrameCapturer
import livekit.org.webrtc.SurfaceTextureHelper
import livekit.org.webrtc.VideoFrame

/** Decodes only the explicitly selected file. */
@OptIn(UnstableApi::class)
internal class LocalFileStreamDecoder(
    context: Context,
    uri: Uri,
    private val capturer: VideoFrameCapturer,
    private val profile: ScreenShareQualityProfile,
    private val audio: FileStreamAudioBuffer?,
    trackSelection: TrackSelectionParameters,
    private val onError: (String) -> Unit,
) {
    private val main = Handler(Looper.getMainLooper())
    private val helper = SurfaceTextureHelper.create("WatchFileStream", null)
        ?: error("Could not initialize video capture on this device.")
    private val surface: Surface
    private val player: ExoPlayer
    @Volatile private var closed = false
    private var lastFrameNs = 0L

    init {
        helper.setTextureSize(profile.width, profile.height)
        surface = Surface(helper.surfaceTexture)
        val appContext = context.applicationContext
        val renderers = if (audio == null) DefaultRenderersFactory(appContext) else
            object : DefaultRenderersFactory(appContext) {
                @Suppress("DEPRECATION")
                override fun buildAudioSink(context: Context, enableFloatOutput: Boolean, enableAudioTrackPlaybackParams: Boolean): AudioSink =
                    DefaultAudioSink.Builder(context)
                        .setAudioCapabilities(AudioCapabilities.DEFAULT_AUDIO_CAPABILITIES)
                        .setAudioProcessors(arrayOf(TeeAudioProcessor(audio)))
                        .build()
            }
        player = ExoPlayer.Builder(appContext, renderers).build()
        player.volume = 0f
        player.trackSelectionParameters = trackSelection.buildUpon()
            .setTrackTypeDisabled(C.TRACK_TYPE_AUDIO, audio == null).build()
        player.addListener(object : Player.Listener {
            override fun onTracksChanged(tracks: Tracks) {
                if (tracks.groups.any { group ->
                        (0 until group.length).any { group.getTrackFormat(it).drmInitData != null }
                    }) fail("Protected media cannot be streamed.")
                if (audio != null && tracks.groups.isNotEmpty() && tracks.groups.none { it.type == C.TRACK_TYPE_AUDIO && it.isSelected }) {
                    fail("This file has no supported audio track to share.")
                }
            }
            override fun onPlayerError(error: PlaybackException) = fail("This video could not be decoded for streaming.")
        })
        player.setVideoSurface(surface)
        player.setMediaItem(MediaItem.fromUri(uri))
        helper.startListening { frame ->
            val now = System.nanoTime()
            if (!closed && now - lastFrameNs >= 1_000_000_000L / profile.fps) {
                lastFrameNs = now
                val buffer = runCatching { frame.buffer.toI420() }.getOrNull()
                if (buffer != null) {
                    val copy = VideoFrame(buffer, frame.rotation, now)
                    try { if (!closed) runCatching { capturer.pushVideoFrame(copy) } } finally { copy.release() }
                }
            }
        }
        player.prepare()
    }

    fun sync(snapshot: PlaybackSnapshot, serverOffsetMs: Long) {
        if (closed) return
        var target = PlaybackSyncClock.expectedPositionMs(snapshot, serverOffsetMs)
        val duration = player.duration
        if (snapshot.loop && duration > 0) target %= duration
        if (duration > 0) target = target.coerceAtMost((duration - 50).coerceAtLeast(0))
        val seek = kotlin.math.abs(player.currentPosition - target) > 500
        audio?.setPlayback(snapshot.isPlaying, snapshot.playbackRate, seek)
        if (seek) player.seekTo(target)
        player.setPlaybackSpeed(snapshot.playbackRate.toFloat().coerceIn(0.25f, 2f))
        player.repeatMode = if (snapshot.loop) Player.REPEAT_MODE_ONE else Player.REPEAT_MODE_OFF
        player.playWhenReady = snapshot.isPlaying
    }

    fun updateTrackSelection(parameters: TrackSelectionParameters) {
        if (!closed) {
            player.trackSelectionParameters = parameters.buildUpon()
                .setTrackTypeDisabled(C.TRACK_TYPE_AUDIO, audio == null).build()
        }
    }

    private fun fail(message: String) {
        main.post { if (!closed) onError(message) }
    }

    fun close() {
        if (closed) return
        closed = true
        audio?.setPlayback(false, 1.0, true)
        player.clearVideoSurface(surface)
        player.release()
        helper.stopListening()
        surface.release()
        helper.dispose()
    }
}

package com.watch.app.feature.call

import android.content.Context
import android.content.Intent
import android.os.Build
import io.livekit.android.room.Room
import io.livekit.android.room.track.LocalScreencastVideoTrack
import io.livekit.android.room.track.LocalVideoTrackOptions
import io.livekit.android.room.track.Track
import io.livekit.android.room.track.VideoCaptureParameter
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import livekit.org.webrtc.VideoSink

internal data class ScreenPreviewState(
    val tile: CallVideoTile? = null,
    val starting: Boolean = false,
    val ready: Boolean = false,
)

internal data class PreparedScreenShare(val track: LocalScreencastVideoTrack, val includeAudio: Boolean)

/** Owns local projection capture until the user confirms and transfers the track. */
internal class ScreenSharePreviewController(
    private val context: Context,
    private val scope: CoroutineScope,
    private val currentRoom: () -> Room?,
    private val quality: () -> ScreenShareQualityProfile,
    private val onState: (ScreenPreviewState) -> Unit,
    private val onError: (String) -> Unit,
    private val onPublishedTrackStopped: (Track) -> Unit,
) {
    private var generation = 0L
    private var starting = false
    private var ready = false
    private var track: LocalScreencastVideoTrack? = null
    private var sink: VideoSink? = null
    private var timeout: Job? = null
    private var audio = false

    fun prepare(permission: Intent, includeAudio: Boolean) {
        val room = currentRoom() ?: return
        if (starting || track != null) return
        val operation = ++generation
        starting = true
        audio = includeAudio
        onState(ScreenPreviewState(starting = true))
        scope.launch {
            try {
                val shareAudio = includeAudio && Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q &&
                    room.localParticipant.isMicrophoneEnabled
                ScreenShareService.start(context, shareAudio)
                if (generation != operation || currentRoom() !== room) {
                    if (generation == operation) cancel()
                    return@launch
                }
                val profile = quality()
                val created = room.localParticipant.createScreencastTrack(
                    "Watch screen", permission,
                    LocalVideoTrackOptions(captureParams = VideoCaptureParameter(profile.width, profile.height, profile.fps)),
                    null,
                ) { stopped ->
                    scope.launch {
                        if (track === stopped) cancel() else onPublishedTrackStopped(stopped)
                    }
                }
                track = created
                starting = false
                val listener = VideoSink {
                    scope.launch {
                        if (track === created && !ready) {
                            ready = true
                            clearListener(created)
                            publishState()
                        }
                    }
                }
                sink = listener
                created.addRenderer(listener)
                publishState()
                created.startCapture()
                if (!ready) timeout = scope.launch {
                    delay(10_000)
                    if (track === created && !ready) {
                        cancel()
                        onError("The screen preview did not receive video.")
                    }
                }
            } catch (e: kotlinx.coroutines.TimeoutCancellationException) {
                if (generation == operation) {
                    cancel()
                    onError("Screen capture could not start in the foreground.")
                }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                if (generation == operation) {
                    cancel()
                    onError(e.message ?: "Screen preview could not start.")
                }
            }
        }
    }

    fun take(): PreparedScreenShare? {
        val current = track?.takeIf { ready } ?: return null
        generation++
        track = null
        clearListener(current)
        starting = false
        ready = false
        onState(ScreenPreviewState())
        return PreparedScreenShare(current, audio)
    }

    fun cancel() {
        if (!starting && track == null) return
        generation++
        val current = track
        track = null
        clearListener(current)
        starting = false
        ready = false
        runCatching { current?.stop() }
        ScreenShareService.stop(context)
        onState(ScreenPreviewState())
    }

    private fun clearListener(current: LocalScreencastVideoTrack?) {
        timeout?.cancel()
        timeout = null
        sink?.let { listener -> runCatching { current?.removeRenderer(listener) } }
        sink = null
    }

    private fun publishState() {
        val tile = track?.let { CallVideoTile("screen-preview", "local", "Screen preview", true, true, it, false) }
        onState(ScreenPreviewState(tile, starting, ready))
    }
}

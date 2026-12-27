package com.watch.app.feature.player

import android.content.Context
import android.net.Uri
import androidx.media3.common.TrackSelectionParameters
import com.watch.app.BuildConfig
import com.watch.app.core.contracts.PlaybackSnapshot
import com.watch.app.core.network.WatchHttpClient
import com.watch.app.feature.call.ScreenShareQualityMode
import com.watch.app.feature.call.screenShareQualityProfile
import io.livekit.android.ConnectOptions
import io.livekit.android.events.RoomEvent
import io.livekit.android.events.collect
import io.livekit.android.room.Room
import io.livekit.android.room.participant.VideoTrackPublishOptions
import io.livekit.android.room.track.LocalVideoTrack
import io.livekit.android.room.track.Track
import io.livekit.android.room.track.VideoEncoding
import io.livekit.android.room.track.video.VideoFrameCapturer
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.serialization.Serializable
import java.util.UUID

@Serializable
private data class PublishStreamRequest(val role: String = "publisher", val sourceFingerprint: String)

@Serializable
private data class PublishStreamSession(
    val serverUrl: String, val roomName: String, val token: String, val expiresAt: String,
    val role: String, val sourceFingerprint: String, val streamSessionId: String,
)

@Serializable
private data class StopPublishRequest(val sourceFingerprint: String, val streamSessionId: String)

data class LocalFilePublisherState(
    val connecting: Boolean = false,
    val publishing: Boolean = false,
    val error: String? = null,
    val qualityMode: ScreenShareQualityMode = ScreenShareQualityMode.AUTOMATIC,
)

/** Main-thread lifecycle for an explicitly selected, fingerprint-matched local file. */
class LocalFileStreamPublisher(
    context: Context,
    private val roomId: String,
    private val http: WatchHttpClient,
) {
    private val appContext = context.applicationContext
    // Keep cleanup alive after the room screen is disposed, including a token request in flight.
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private val mutableState = MutableStateFlow(LocalFilePublisherState())
    val state = mutableState.asStateFlow()
    private var generation = 0L
    private var session: PublishStreamSession? = null
    private var room: Room? = null
    private var track: LocalVideoTrack? = null
    private var decoder: LocalFileStreamDecoder? = null
    private var audioPublisher: LocalFileAudioPublisher? = null
    private var events: Job? = null
    private var fingerprint: String? = null
    private var previousSessionId: String? = null
    private var observedSession = false
    private var latestSnapshot: PlaybackSnapshot? = null
    private var latestOffset = 0L

    fun setQualityMode(mode: ScreenShareQualityMode) {
        if (!mutableState.value.connecting && !mutableState.value.publishing) {
            mutableState.value = mutableState.value.copy(qualityMode = mode)
        }
    }

    fun updateTrackSelection(parameters: TrackSelectionParameters) {
        decoder?.updateTrackSelection(parameters)
    }

    fun start(uri: Uri, matchedFingerprint: String, snapshot: PlaybackSnapshot, serverOffsetMs: Long,
        shareAudio: Boolean, trackSelection: TrackSelectionParameters) {
        if (mutableState.value.connecting || mutableState.value.publishing) return
        if (uri.scheme != "content" || snapshot.source.kind != "local-file" ||
            snapshot.source.fingerprint?.digestHex != matchedFingerprint ||
            !matchedFingerprint.matches(Regex("[0-9a-f]{64}"))) {
            mutableState.value = LocalFilePublisherState(error = "Select a matching local video before streaming.")
            return
        }
        val operation = ++generation
        fingerprint = matchedFingerprint
        previousSessionId = snapshot.streamSessionId
        observedSession = false
        latestSnapshot = snapshot
        latestOffset = serverOffsetMs
        val mode = mutableState.value.qualityMode
        val profile = screenShareQualityProfile(appContext, mode)
        mutableState.value = LocalFilePublisherState(connecting = true, qualityMode = mode)
        scope.launch {
            try {
                val response = http.postJson<PublishStreamRequest, PublishStreamSession>(
                    "/rooms/$roomId/playback-stream-token", PublishStreamRequest(sourceFingerprint = matchedFingerprint),
                )
                validate(response, matchedFingerprint)
                if (operation != generation) {
                    stopRemote(response)
                    return@launch
                }
                session = response
                val connectedRoom = createPlaybackLiveKit(appContext)
                room = connectedRoom
                connectedRoom.connect(response.serverUrl, response.token, ConnectOptions())
                if (operation != generation) return@launch
                val capturer = VideoFrameCapturer()
                val video = connectedRoom.localParticipant.createVideoTrack("Watch local video", capturer)
                track = video
                video.startCapture()
                val published = connectedRoom.localParticipant.publishVideoTrack(
                    video, VideoTrackPublishOptions(
                        name = profile.streamTrackName(),
                        source = Track.Source.SCREEN_SHARE,
                        videoEncoding = VideoEncoding(profile.bitrate, profile.fps),
                        simulcast = true,
                        simulcastLayers = playbackStreamLayers(profile.height),
                    ),
                )
                check(published) { "The host stream could not be published." }
                if (operation != generation) return@launch
                val audio = if (shareAudio) FileStreamAudioBuffer() else null
                if (audio != null) {
                    val publisher = LocalFileAudioPublisher(appContext)
                    audioPublisher = publisher
                    publisher.publish(connectedRoom, audio)
                    if (operation != generation) return@launch
                }
                val fileDecoder = LocalFileStreamDecoder(appContext, uri, capturer, profile, audio, trackSelection, onError = { stop(it) })
                decoder = fileDecoder
                latestSnapshot?.let { fileDecoder.sync(it, latestOffset) }
                events = scope.launch {
                    connectedRoom.events.collect { event ->
                        if (event is RoomEvent.Disconnected && room === connectedRoom) {
                            stop("The host stream disconnected.")
                        }
                    }
                }
                mutableState.value = LocalFilePublisherState(publishing = true, qualityMode = mode)
            } catch (e: Exception) {
                if (operation == generation) stop(e.message ?: "Could not start the host stream.")
            }
        }
    }

    /** Call for each authoritative room snapshot and when the local file is unloaded. */
    fun update(snapshot: PlaybackSnapshot?, serverOffsetMs: Long) {
        latestSnapshot = snapshot
        latestOffset = serverOffsetMs
        if (fingerprint == null) return
        if (snapshot?.source?.kind != "local-file" || snapshot.source.fingerprint?.digestHex != fingerprint) {
            stop()
            return
        }
        val id = session?.streamSessionId
        if (id != null && snapshot.streamSessionId == id) observedSession = true
        else if (id != null && (observedSession || snapshot.streamSessionId != previousSessionId)) {
            stop("The room's host stream changed.")
            return
        }
        decoder?.sync(snapshot, serverOffsetMs)
    }

    fun stop(error: String? = null) {
        generation++
        fingerprint = null
        events?.cancel()
        events = null
        decoder?.close()
        decoder = null
        audioPublisher?.stop()
        audioPublisher = null
        val currentRoom = room
        room = null
        val currentTrack = track
        track = null
        if (currentRoom != null) {
            if (currentTrack != null) {
                runCatching { currentRoom.localParticipant.unpublishTrack(currentTrack) }
                runCatching { currentTrack.stop() }
            }
            runCatching { currentRoom.disconnect() }
            runCatching { currentRoom.release() }
        }
        val currentSession = session
        session = null
        mutableState.value = LocalFilePublisherState(error = error, qualityMode = mutableState.value.qualityMode)
        if (currentSession != null) scope.launch { stopRemote(currentSession) }
    }

    private fun validate(value: PublishStreamSession, expectedFingerprint: String) {
        val url = Uri.parse(value.serverUrl)
        val local = url.host in setOf("localhost", "127.0.0.1", "::1", "10.0.2.2")
        require(runCatching { UUID.fromString(value.streamSessionId).toString() == value.streamSessionId.lowercase() }.getOrDefault(false))
        require(url.host != null && url.userInfo == null && url.query == null && url.fragment == null &&
            (url.scheme == "wss" || (BuildConfig.DEBUG && local && url.scheme == "ws")))
        require(value.role == "publisher" && value.sourceFingerprint == expectedFingerprint)
        require(value.roomName == "watch-playback:${roomId.lowercase()}:${value.streamSessionId}")
        require(value.token.length <= 8192 && value.token.matches(Regex("[A-Za-z0-9_-]+\\.[A-Za-z0-9_-]+\\.[A-Za-z0-9_-]+")))
    }

    private suspend fun stopRemote(value: PublishStreamSession) {
        repeat(3) { attempt ->
            val stopped = runCatching {
                http.postJson<StopPublishRequest, Unit>(
                    "/rooms/$roomId/playback-stream/stop", StopPublishRequest(value.sourceFingerprint, value.streamSessionId),
                )
            }.isSuccess
            if (stopped) return
            if (attempt < 2) delay(1_000L shl attempt)
        }
    }
}

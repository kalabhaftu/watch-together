package com.watch.app.feature.player

import android.net.Uri
import com.watch.app.BuildConfig
import com.watch.app.core.contracts.PlaybackSnapshot
import com.watch.app.core.network.WatchHttpClient
import com.watch.app.feature.call.CallVideoTile
import io.livekit.android.ConnectOptions
import io.livekit.android.events.RoomEvent
import io.livekit.android.events.collect
import io.livekit.android.room.Room
import io.livekit.android.room.track.Track
import io.livekit.android.room.track.RemoteAudioTrack
import io.livekit.android.room.track.RemoteTrackPublication
import io.livekit.android.room.track.VideoTrack
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.serialization.Serializable
import java.util.UUID

@Serializable
private data class PlaybackStreamRequest(val role: String, val sourceFingerprint: String, val streamSessionId: String)

@Serializable
private data class PlaybackStreamSession(
    val serverUrl: String, val roomName: String, val token: String, val expiresAt: String,
    val role: String, val sourceFingerprint: String, val streamSessionId: String,
)

data class PlaybackStreamUiState(
    val connecting: Boolean = false,
    val room: Room? = null,
    val video: CallVideoTile? = null,
    val audioInterrupted: Boolean = false,
    val maxVideoHeight: Int? = null,
    val videoHeight: Int? = null,
    val error: String? = null,
)

/** Subscribes only to the currently advertised, room-scoped host stream after an explicit request. */
class RoomPlaybackStreamSubscriber(
    private val context: android.content.Context,
    private val roomId: String,
    private val http: WatchHttpClient,
    private val scope: CoroutineScope,
) {
    private val mutableState = MutableStateFlow(PlaybackStreamUiState())
    val state = mutableState.asStateFlow()
    private var sourceKey: String? = null
    private var connection: Room? = null
    private var connectionJob: Job? = null
    private var generation = 0L
    private var eventsJob: Job? = null
    private var audioVolume = 1f
    private var playbackActive = false
    private val audioFocus = PlaybackStreamAudioFocus(context.applicationContext) { volume ->
        audioVolume = volume
        mutableState.value = mutableState.value.copy(audioInterrupted = playbackActive && volume == 0f)
        connection?.let(::applyAudioVolume)
    }

    fun updateSnapshot(snapshot: PlaybackSnapshot?) {
        val next = if (snapshot?.source?.kind == "local-file" && snapshot.streamSessionId != null) {
            "${snapshot.source.fingerprint?.digestHex}:${snapshot.streamSessionId}"
        } else null
        if (next != sourceKey) {
            disconnect()
            sourceKey = next
        }
    }

    fun connect(snapshot: PlaybackSnapshot, playImmediately: Boolean = true) {
        val fingerprint = snapshot.source.fingerprint?.digestHex ?: return
        val sessionId = snapshot.streamSessionId ?: return
        val key = "$fingerprint:$sessionId"
        if (key != sourceKey || connectionJob != null || connection != null) return
        val operation = ++generation
        playbackActive = playImmediately
        mutableState.value = PlaybackStreamUiState(connecting = true)
        connectionJob = scope.launch {
            try {
                val session = http.postJson<PlaybackStreamRequest, PlaybackStreamSession>(
                    "/rooms/$roomId/playback-stream-token", PlaybackStreamRequest("subscriber", fingerprint, sessionId),
                )
                validateSession(session, fingerprint, sessionId)
                if (sourceKey != key || generation != operation) return@launch
                if (playbackActive) check(audioFocus.acquire()) { "Android could not grant stream audio focus. Try again in the foreground." }
                val room = createPlaybackLiveKit(context.applicationContext)
                connection = room
                eventsJob = scope.launch {
                    room.events.collect { event ->
                        if (connection !== room) return@collect
                        if (event is RoomEvent.Disconnected) {
                            disconnect()
                            mutableState.value = PlaybackStreamUiState(error = "The host stream disconnected.")
                        } else updateVideo(room)
                    }
                }
                room.connect(session.serverUrl, session.token, ConnectOptions(autoSubscribe = false))
                if (connection === room && sourceKey == key) {
                    mutableState.value = PlaybackStreamUiState(room = room, audioInterrupted = playbackActive && audioVolume == 0f)
                    updateVideo(room)
                }
            } catch (e: kotlinx.coroutines.CancellationException) {
                throw e
            } catch (e: Exception) {
                if (generation == operation) {
                    disconnectRoom()
                    mutableState.value = PlaybackStreamUiState(error = e.message ?: "Could not connect to the host stream.")
                }
            } finally {
                if (generation == operation) connectionJob = null
            }
        }
    }

    /** Keep a connected stream silent while a matching local file is playing. */
    fun setPlaybackActive(active: Boolean): Boolean {
        if (active && (connection == null || mutableState.value.video == null)) return false
        if (active == playbackActive) return true
        playbackActive = active
        if (active && !audioFocus.acquire()) {
            playbackActive = false
            mutableState.value = mutableState.value.copy(error = "Android could not grant stream audio focus. Try again in the foreground.")
            connection?.let(::applyAudioVolume)
            return false
        }
        if (!active) audioFocus.release()
        mutableState.value = mutableState.value.copy(audioInterrupted = false, error = null)
        connection?.let { room ->
            syncSubscriptions(room)
            applyAudioVolume(room)
        }
        return true
    }

    private fun validateSession(session: PlaybackStreamSession, fingerprint: String, sessionId: String) {
        val url = Uri.parse(session.serverUrl)
        val local = url.host in setOf("localhost", "127.0.0.1", "::1", "10.0.2.2")
        require(runCatching { UUID.fromString(sessionId).toString() == sessionId.lowercase() }.getOrDefault(false))
        require(fingerprint.matches(Regex("[0-9a-f]{64}")))
        require(url.host != null && url.userInfo == null && url.query == null && url.fragment == null &&
            (url.scheme == "wss" || (BuildConfig.DEBUG && local && url.scheme == "ws")))
        require(session.role == "subscriber" && session.sourceFingerprint == fingerprint && session.streamSessionId == sessionId)
        require(session.roomName == "watch-playback:${roomId.lowercase()}:$sessionId")
        require(session.token.length <= 8192 && session.token.matches(Regex("[A-Za-z0-9_-]+\\.[A-Za-z0-9_-]+\\.[A-Za-z0-9_-]+")))
    }

    private fun updateVideo(room: Room) {
        syncSubscriptions(room)
        applyAudioVolume(room)
        val publicationAndTile = room.remoteParticipants.values.asSequence().flatMap { participant ->
            participant.videoTrackPublications.asSequence().mapNotNull { (publication, track) ->
                val video = track as? VideoTrack ?: return@mapNotNull null
                if (publication.muted || publication.source != Track.Source.SCREEN_SHARE) return@mapNotNull null
                val identity = participant.identity?.value ?: participant.sid.value
                val remote = publication as? RemoteTrackPublication ?: return@mapNotNull null
                remote to CallVideoTile(publication.sid, identity, "Host stream", false, true, video, false)
            }
        }.firstOrNull()
        val publication = publicationAndTile?.first
        val tile = publicationAndTile?.second
        val previous = mutableState.value
        val sameTrack = tile != null && tile.key == previous.video?.key
        val height = if (sameTrack) previous.videoHeight else null
        if (publication != null && !sameTrack) {
            publication.setVideoQuality(playbackStreamVideoQuality(null, playbackStreamHeight(publication.name)))
        }
        mutableState.value = previous.copy(room = room, video = tile,
            maxVideoHeight = publication?.let { playbackStreamHeight(it.name) }, videoHeight = height)
    }

    private fun syncSubscriptions(room: Room) {
        room.remoteParticipants.values.forEach { participant ->
            participant.trackPublications.values.filterIsInstance<RemoteTrackPublication>().forEach { publication ->
                val wanted = when (publication.source) {
                    Track.Source.SCREEN_SHARE -> true
                    Track.Source.SCREEN_SHARE_AUDIO -> playbackActive
                    else -> false
                }
                if (publication.isDesired != wanted) publication.setSubscribed(wanted)
            }
        }
    }

    fun setVideoHeight(height: Int?) {
        val room = connection ?: return
        val maxHeight = mutableState.value.maxVideoHeight ?: return
        if (height != null && height !in playbackStreamQualities(maxHeight)) return
        val key = mutableState.value.video?.key ?: return
        val publication = room.remoteParticipants.values.asSequence()
            .flatMap { it.videoTrackPublications.asSequence().map { pair -> pair.first } }
            .filterIsInstance<RemoteTrackPublication>().firstOrNull { it.sid == key } ?: return
        publication.setVideoQuality(playbackStreamVideoQuality(height, maxHeight))
        mutableState.value = mutableState.value.copy(videoHeight = height)
    }

    private fun applyAudioVolume(room: Room) {
        room.remoteParticipants.values.forEach { participant ->
            participant.audioTrackPublications.forEach { (_, track) ->
                (track as? RemoteAudioTrack)?.setVolume(if (playbackActive) audioVolume.toDouble() else 0.0)
            }
        }
    }

    private fun disconnectRoom() {
        audioFocus.release()
        eventsJob?.cancel()
        eventsJob = null
        val room = connection
        connection = null
        if (room != null) {
            runCatching { room.disconnect() }
            runCatching { room.release() }
        }
    }

    fun disconnect() {
        generation++
        playbackActive = false
        connectionJob?.cancel()
        connectionJob = null
        disconnectRoom()
        mutableState.value = PlaybackStreamUiState()
    }
}

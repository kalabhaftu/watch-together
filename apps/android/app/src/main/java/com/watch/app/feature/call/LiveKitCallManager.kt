package com.watch.app.feature.call

import android.Manifest
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import com.watch.app.core.contracts.RoomCallState
import com.watch.app.core.contracts.RoomLiveKitSession
import com.watch.app.core.network.ApiException
import com.watch.app.core.network.WatchHttpClient
import io.livekit.android.ConnectOptions
import io.livekit.android.AudioOptions
import io.livekit.android.LiveKit
import io.livekit.android.LiveKitOverrides
import io.livekit.android.RoomOptions
import io.livekit.android.audio.NoAudioHandler
import io.livekit.android.events.RoomEvent
import io.livekit.android.events.collect
import io.livekit.android.room.Room
import io.livekit.android.room.participant.ConnectionQuality
import io.livekit.android.room.participant.Participant
import io.livekit.android.room.track.CameraPosition
import io.livekit.android.room.track.LocalVideoTrack
import io.livekit.android.room.track.LocalAudioTrack
import io.livekit.android.room.track.LocalScreencastVideoTrack
import io.livekit.android.room.track.LocalVideoTrackOptions
import io.livekit.android.room.track.RemoteAudioTrack
import io.livekit.android.room.track.Track
import io.livekit.android.room.track.VideoCaptureParameter
import io.livekit.android.room.track.VideoTrack
import io.livekit.android.room.participant.VideoTrackPublishOptions
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock

enum class CallConnectionStatus {
    IDLE,
    CONNECTING,
    CONNECTED,
    RECONNECTING,
    ERROR,
}

data class CallVideoTile(
    val key: String,
    val identity: String,
    val displayName: String,
    val isLocal: Boolean,
    val isScreenShare: Boolean,
    val track: VideoTrack,
    val mirror: Boolean,
)

data class CallParticipantUi(
    val identity: String,
    val displayName: String,
    val isLocal: Boolean,
    val micEnabled: Boolean,
    val cameraEnabled: Boolean,
    val screenShareEnabled: Boolean,
    val speaking: Boolean,
    val connectionQuality: ConnectionQuality,
    val localVolume: Float,
)

data class CallUiState(
    val status: CallConnectionStatus = CallConnectionStatus.IDLE,
    val roomCallState: RoomCallState? = null,
    val micEnabled: Boolean = false,
    val microphoneLevel: Float = 1f,
    val cameraEnabled: Boolean = false,
    val screenShareEnabled: Boolean = false,
    val screenPreview: CallVideoTile? = null,
    val screenPreviewStarting: Boolean = false,
    val screenPreviewReady: Boolean = false,
    val screenShareAudioEnabled: Boolean = false,
    val screenShareAudioLevel: Float = 1f,
    val cameraPosition: CameraPosition = CameraPosition.FRONT,
    val cameraDeviceId: String? = null,
    val cameraQuality: CameraQualityMode = CameraQualityMode.AUTOMATIC,
    val cameraCaptureProfile: CameraCaptureProfile = CameraCaptureProfile.MEDIUM,
    val cameraQualityUsesAccount: Boolean = true,
    val screenShareQuality: ScreenShareQualityMode = ScreenShareQualityMode.AUTOMATIC,
    val pushToTalkEnabled: Boolean = false,
    val pushToTalkActive: Boolean = false,
    val audioOutput: CallAudioOutput = CallAudioOutput.AUTO,
    val audioFocus: CallAudioFocus = CallAudioFocus.GAINED,
    val autoJoinWhenHostCalls: Boolean = false,
    val autoShutOffPoorCamera: Boolean = false,
    val prioritizeVoice: Boolean = false,
    val incomingCamerasPaused: Boolean = false,
    val participants: List<CallParticipantUi> = emptyList(),
    val videoTiles: List<CallVideoTile> = emptyList(),
    val remoteSpeakingActive: Boolean = false,
    val notice: String? = null,
    val error: String? = null,
)

class LiveKitCallManager(
    context: Context,
    private val roomId: String,
    private val http: WatchHttpClient,
    private val scope: CoroutineScope,
    private val sessionProvider: (suspend () -> RoomLiveKitSession)? = null,
) {
    private val appContext = context.applicationContext
    private val audioRouter = CallAudioRouter(appContext, ::onAudioFocusChanged)
    private val microphoneLock = Mutex()
    private val microphoneInput = MicrophoneLevelInput()
    private val screenAudio = ScreenShareAudioMixer(appContext, microphoneInput)
    private var liveKitRoom: Room? = null
    private var sharedScreenTrack: LocalScreencastVideoTrack? = null
    private var screenShareGeneration = 0L
    private val screenPreview by lazy {
        ScreenSharePreviewController(
            context = appContext,
            scope = scope,
            currentRoom = { liveKitRoom },
            quality = { screenShareQualityProfile(appContext, _state.value.screenShareQuality) },
            onState = { preview ->
                _state.value = _state.value.copy(
                    screenPreview = preview.tile, screenPreviewStarting = preview.starting,
                    screenPreviewReady = preview.ready,
                )
            },
            onError = { message -> _state.value = _state.value.copy(error = message) },
            onPublishedTrackStopped = { stopped -> if (sharedScreenTrack === stopped) stopScreenShare() },
        )
    }
    private var joinJob: Job? = null
    private var connectionGeneration = 0L
    private var eventsJob: Job? = null
    private var pollJob: Job? = null
    private var poorNetworkJob: Job? = null
    private var lastLocalQuality: ConnectionQuality? = null
    private var screenQualityOverridden = false
    private var cameraNetwork: CameraNetworkEstimate? = null
    private var cameraQualityJob: Job? = null
    private val cameraNetworkMonitor = CameraNetworkMonitor(appContext) { estimate ->
        cameraNetwork = estimate
        updateCameraCaptureProfile()
        updateVoicePriority(estimate)
    }
    private var manuallyLeft = false

    private val participantVolumes = mutableMapOf<String, Float>()
    private val activeSpeakerIdentities = mutableSetOf<String>()

    private val _state = MutableStateFlow(CallUiState())
    val state: StateFlow<CallUiState> = _state.asStateFlow()
    private val voicePriority = RemoteCameraVoicePriority(scope, { liveKitRoom }) { paused ->
        _state.value = _state.value.copy(incomingCamerasPaused = paused)
        rebuildParticipantSnapshot()
    }

    val currentRoom: Room? get() = liveKitRoom

    private fun updateVoicePriority(estimate: CameraNetworkEstimate?) {
        voicePriority.update(_state.value.prioritizeVoice, estimate)
    }

    fun setPrioritizeVoice(enabled: Boolean) {
        _state.value = _state.value.copy(prioritizeVoice = enabled)
        updateVoicePriority(cameraNetwork)
    }

    fun startMonitoringCallState() {
        if (pollJob != null) return
        pollJob = scope.launch {
            while (isActive) {
                refreshCallState()
                delay(6_000L)
            }
        }
    }

    suspend fun refreshCallState() {
        val fetched = runCatching { http.get<RoomCallState>("/rooms/$roomId/call-state") }.getOrNull()
        if (fetched != null) {
            val prev = _state.value
            _state.value = prev.copy(roomCallState = fetched)
            if (prev.autoJoinWhenHostCalls &&
                !manuallyLeft &&
                prev.status == CallConnectionStatus.IDLE &&
                fetched.available &&
                fetched.hostPresent &&
                fetched.participants.isNotEmpty()
            ) {
                joinCall(joinMuted = true)
            }
        }
    }

    fun joinCall(joinMuted: Boolean = true) {
        if (_state.value.status in setOf(
                CallConnectionStatus.CONNECTING, CallConnectionStatus.CONNECTED, CallConnectionStatus.RECONNECTING,
            )
        ) return
        manuallyLeft = false
        val generation = ++connectionGeneration
        _state.value = _state.value.copy(
            status = CallConnectionStatus.CONNECTING,
            error = null,
            notice = null,
        )
        joinJob = scope.launch {
            try {
                val session = sessionProvider?.invoke() ?: http.postJson<Map<String, String>, RoomLiveKitSession>(
                    "/rooms/$roomId/livekit-token",
                    emptyMap(),
                )
                if (generation != connectionGeneration) return@launch
                val room = LiveKit.create(
                    appContext = appContext,
                    options = RoomOptions(
                        adaptiveStream = true,
                        dynacast = true,
                    ),
                    // Watch owns focus and communication-device routing for calls.
                    overrides = LiveKitOverrides(audioOptions = AudioOptions(audioHandler = NoAudioHandler())),
                )
                liveKitRoom = room
                audioRouter.acquireCallAudio(_state.value.audioOutput)
                observeRoomEvents(room)

                room.connect(session.serverUrl, session.token, ConnectOptions())
                if (generation != connectionGeneration || liveKitRoom !== room) return@launch
                cameraNetworkMonitor.start()
                room.localParticipant.videoTrackCaptureDefaults = cameraOptions()
                val enableMic = !joinMuted && !_state.value.pushToTalkEnabled
                val microphoneError = try {
                    setLocalMicrophone(room, enableMic)
                    null
                } catch (e: CancellationException) {
                    throw e
                } catch (e: Exception) {
                    e.message ?: "Microphone could not be enabled."
                }

                _state.value = _state.value.copy(
                    status = CallConnectionStatus.CONNECTED,
                    micEnabled = room.localParticipant.isMicrophoneEnabled,
                    cameraEnabled = room.localParticipant.isCameraEnabled,
                    screenShareEnabled = room.localParticipant.isScreenShareEnabled,
                    error = microphoneError,
                )
                rebuildParticipantSnapshot()
            } catch (e: CancellationException) {
                throw e
            } catch (e: ApiException) {
                if (generation != connectionGeneration) return@launch
                cleanupRoom()
                _state.value = _state.value.copy(
                    status = CallConnectionStatus.ERROR,
                    error = e.message,
                )
            } catch (e: Exception) {
                if (generation != connectionGeneration) return@launch
                cleanupRoom()
                _state.value = _state.value.copy(
                    status = CallConnectionStatus.ERROR,
                    error = e.message ?: "Unable to connect to room call.",
                )
            }
        }
    }

    fun leaveCall() {
        manuallyLeft = true
        connectionGeneration++
        joinJob?.cancel()
        joinJob = null
        cleanupRoom()
        _state.value = _state.value.copy(
            status = CallConnectionStatus.IDLE,
            micEnabled = false,
            cameraEnabled = false,
            screenShareEnabled = false,
            screenShareAudioEnabled = false,
            pushToTalkActive = false,
            participants = emptyList(),
            videoTiles = emptyList(),
            remoteSpeakingActive = false,
            notice = null,
        )
    }

    fun toggleMic() {
        val room = liveKitRoom ?: return
        if (_state.value.pushToTalkEnabled || _state.value.audioFocus == CallAudioFocus.LOST) return
        scope.launch {
            val next = !_state.value.micEnabled
            runCatching { setLocalMicrophone(room, next) }
                .onSuccess {
                    _state.value = _state.value.copy(micEnabled = room.localParticipant.isMicrophoneEnabled)
                    rebuildParticipantSnapshot()
                }
                .onFailure { err ->
                    _state.value = _state.value.copy(error = err.message ?: "Microphone toggle failed.")
                }
        }
    }

    fun setPushToTalkEnabled(enabled: Boolean) {
        val room = liveKitRoom
        _state.value = _state.value.copy(pushToTalkEnabled = enabled, pushToTalkActive = false)
        if (enabled && room != null) {
            scope.launch {
                runCatching { setLocalMicrophone(room, false) }
                _state.value = _state.value.copy(micEnabled = false)
                rebuildParticipantSnapshot()
            }
        }
    }

    fun setPushToTalkPressed(pressed: Boolean) {
        val room = liveKitRoom ?: return
        if (!_state.value.pushToTalkEnabled) return
        val active = pressed && _state.value.audioFocus != CallAudioFocus.LOST
        _state.value = _state.value.copy(pushToTalkActive = active)
        scope.launch {
            runCatching { setLocalMicrophone(room, active) }
            _state.value = _state.value.copy(micEnabled = room.localParticipant.isMicrophoneEnabled)
            rebuildParticipantSnapshot()
        }
    }

    private suspend fun setLocalMicrophone(room: Room, enabled: Boolean): Unit = microphoneLock.withLock {
        if (liveKitRoom !== room) return@withLock
        val effective = enabled && _state.value.audioFocus != CallAudioFocus.LOST
        check(!effective || appContext.checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
            "Microphone permission is required to speak in the call."
        }
        if (!effective && _state.value.screenShareAudioEnabled) {
            stopScreenAudio()
            _state.value = _state.value.copy(notice = "Device audio sharing stopped when the microphone was muted.")
        }
        if (!effective) microphoneInput.bind(null)
        room.localParticipant.setMicrophoneEnabled(effective)
        bindMicrophoneInput(room)
        Unit
    }

    private fun bindMicrophoneInput(room: Room) {
        val participant = room.localParticipant
        val track = if (participant.isMicrophoneEnabled) {
            participant.getTrackPublication(Track.Source.MICROPHONE)?.track as? LocalAudioTrack
        } else null
        microphoneInput.bind(track)
    }

    fun setMicrophoneLevel(level: Float) {
        if (!level.isFinite()) return
        val value = level.coerceIn(0f, 1f)
        microphoneInput.setLevel(value)
        _state.value = _state.value.copy(microphoneLevel = value)
    }

    private fun onAudioFocusChanged(focus: CallAudioFocus) {
        val room = liveKitRoom ?: return
        val previous = _state.value.audioFocus
        val notice = when (focus) {
            CallAudioFocus.LOST -> "Call audio paused while another app uses audio. Your microphone will stay muted."
            CallAudioFocus.DUCKED -> "Call audio volume was lowered by Android."
            CallAudioFocus.GAINED -> if (previous != CallAudioFocus.GAINED) "Call audio resumed. Check your microphone before speaking." else _state.value.notice
        }
        _state.value = _state.value.copy(audioFocus = focus, notice = notice,
            pushToTalkActive = if (focus == CallAudioFocus.LOST) false else _state.value.pushToTalkActive)
        applyRemoteVolumes()
        if (focus == CallAudioFocus.LOST) scope.launch {
            runCatching { setLocalMicrophone(room, false) }
            if (liveKitRoom === room) rebuildParticipantSnapshot()
        }
    }

    fun toggleCamera() {
        val room = liveKitRoom ?: return
        scope.launch {
            val next = !_state.value.cameraEnabled
            runCatching { room.localParticipant.setCameraEnabled(next) }
                .onSuccess {
                    _state.value = _state.value.copy(
                        cameraEnabled = room.localParticipant.isCameraEnabled,
                        notice = null,
                    )
                    if (next) applyCameraOptionsIfActive()
                    lastLocalQuality?.let(::handleLocalConnectionQuality)
                    rebuildParticipantSnapshot()
                }
                .onFailure { err ->
                    _state.value = _state.value.copy(error = err.message ?: "Camera toggle failed.")
                }
        }
    }

    fun switchCamera() {
        val nextPos = if (_state.value.cameraPosition == CameraPosition.FRONT) {
            CameraPosition.BACK
        } else {
            CameraPosition.FRONT
        }
        setCameraDevice(null, nextPos)
    }

    fun setCameraDevice(deviceId: String?, position: CameraPosition) {
        _state.value = _state.value.copy(cameraDeviceId = deviceId, cameraPosition = position)
        updateCameraDefaults()
        if (_state.value.cameraEnabled) applyCameraOptionsIfActive()
        rebuildParticipantSnapshot()
    }

    fun setAccountQualityMode(mode: String) {
        if (_state.value.cameraQualityUsesAccount) {
            _state.value = _state.value.copy(cameraQuality = cameraQualityForAccount(mode))
            updateCameraCaptureProfile()
        }
        if (!screenQualityOverridden && !_state.value.screenShareEnabled) {
            _state.value = _state.value.copy(screenShareQuality = screenShareQualityForAccount(mode))
        }
    }

    fun setScreenShareQuality(mode: ScreenShareQualityMode) {
        if (_state.value.screenShareEnabled) return
        screenQualityOverridden = true
        _state.value = _state.value.copy(screenShareQuality = mode)
    }

    private fun applyScreenShareQuality(room: Room) {
        val profile = screenShareQualityProfile(appContext, _state.value.screenShareQuality)
        val participant = room.localParticipant
        participant.screenShareTrackCaptureDefaults = participant.screenShareTrackCaptureDefaults.copy(
            captureParams = io.livekit.android.room.track.VideoCaptureParameter(profile.width, profile.height, profile.fps),
        )
        participant.screenShareTrackPublishDefaults = participant.screenShareTrackPublishDefaults.copy(
            videoEncoding = io.livekit.android.room.track.VideoEncoding(profile.bitrate, profile.fps),
        )
    }

    fun setCameraQuality(mode: CameraQualityMode) {
        _state.value = _state.value.copy(cameraQuality = mode, cameraQualityUsesAccount = false)
        updateCameraCaptureProfile()
    }

    private fun updateCameraCaptureProfile() {
        val mode = _state.value.cameraQuality
        val profile = cameraCaptureProfile(mode, cameraNetwork)
        cameraQualityJob?.cancel()
        if (profile == _state.value.cameraCaptureProfile) return
        cameraQualityJob = scope.launch {
            if (mode == CameraQualityMode.AUTOMATIC && _state.value.cameraEnabled) delay(4_000)
            if (_state.value.cameraQuality != mode) return@launch
            _state.value = _state.value.copy(cameraCaptureProfile = profile)
            updateCameraDefaults()
            if (_state.value.cameraEnabled) applyCameraOptionsIfActive()
        }
    }

    private fun cameraOptions(): LocalVideoTrackOptions {
        val state = _state.value
        val profile = state.cameraCaptureProfile
        return LocalVideoTrackOptions(
            deviceId = state.cameraDeviceId,
            position = state.cameraPosition,
            captureParams = VideoCaptureParameter(width = profile.width, height = profile.height, maxFps = profile.fps),
        )
    }

    private fun updateCameraDefaults() {
        liveKitRoom?.localParticipant?.videoTrackCaptureDefaults = cameraOptions()
    }

    private fun applyCameraOptionsIfActive() {
        val localTrack = liveKitRoom?.localParticipant
            ?.getTrackPublication(Track.Source.CAMERA)?.track as? LocalVideoTrack ?: return
        val options = cameraOptions()
        if (localTrack.options == options) return
        runCatching {
            localTrack.restartTrack(options)
        }.onFailure { error ->
            _state.value = _state.value.copy(notice = error.message ?: "Camera quality could not be applied.")
        }
    }

    fun prepareScreenShare(permissionIntent: Intent, includeAudio: Boolean) {
        if (sharedScreenTrack != null) return
        _state.value = _state.value.copy(error = null)
        screenPreview.prepare(permissionIntent, includeAudio && !_state.value.pushToTalkEnabled)
    }

    fun cancelScreenSharePreview() = screenPreview.cancel()

    fun confirmScreenShare() {
        val room = liveKitRoom ?: return
        val prepared = screenPreview.take() ?: return
        val track = prepared.track
        val generation = ++screenShareGeneration
        sharedScreenTrack = track
        scope.launch {
            try {
                applyScreenShareQuality(room)
                val published = room.localParticipant.publishVideoTrack(
                    track, VideoTrackPublishOptions(source = Track.Source.SCREEN_SHARE),
                )
                check(published) { "Screen sharing could not be enabled." }
                if (generation != screenShareGeneration || liveKitRoom !== room) {
                    runCatching { room.localParticipant.unpublishTrack(track) }
                    runCatching { track.stop() }
                    return@launch
                }
                val shareAudio = prepared.includeAudio && Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q &&
                    room.localParticipant.isMicrophoneEnabled && !_state.value.pushToTalkEnabled
                if (shareAudio && Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    microphoneLock.withLock {
                        if (liveKitRoom === room && room.localParticipant.isMicrophoneEnabled &&
                            !_state.value.pushToTalkEnabled
                        ) {
                            val attached = runCatching { screenAudio.attach(room, _state.value.screenShareAudioLevel) }.getOrDefault(false)
                            _state.value = _state.value.copy(
                                screenShareAudioEnabled = attached,
                                notice = if (attached) null else "Device audio could not be shared.",
                            )
                        }
                    }
                } else if (prepared.includeAudio) {
                    _state.value = _state.value.copy(notice = "Device audio requires an active microphone and Android 10 or newer.")
                }
                if (generation != screenShareGeneration || liveKitRoom !== room) return@launch
                _state.value = _state.value.copy(screenShareEnabled = true, error = null)
                rebuildParticipantSnapshot()
            } catch (e: kotlinx.coroutines.CancellationException) {
                throw e
            } catch (e: Exception) {
                if (generation == screenShareGeneration) {
                    stopScreenShare()
                    _state.value = _state.value.copy(error = e.message ?: "Screen sharing failed to start.")
                }
            }
        }
    }

    fun stopScreenShare() {
        screenPreview.cancel()
        val room = liveKitRoom
        val track = sharedScreenTrack ?: return
        screenShareGeneration++
        sharedScreenTrack = null
        stopScreenAudio()
        runCatching { track.stop() }
        ScreenShareService.stop(appContext)
        scope.launch {
            if (room != null) runCatching { room.localParticipant.unpublishTrack(track) }
            _state.value = _state.value.copy(screenShareEnabled = false)
            rebuildParticipantSnapshot()
        }
    }

    private fun stopScreenAudio() {
        screenAudio.stop()
        _state.value = _state.value.copy(screenShareAudioEnabled = false)
    }

    fun setScreenShareAudioLevel(level: Float) {
        if (!level.isFinite()) return
        val value = level.coerceIn(0f, 1f)
        screenAudio.setLevel(value)
        _state.value = _state.value.copy(screenShareAudioLevel = value)
    }

    fun setAudioOutput(output: CallAudioOutput) {
        _state.value = _state.value.copy(audioOutput = output)
        if (_state.value.status == CallConnectionStatus.CONNECTED) {
            audioRouter.applyOutput(output)
        }
    }

    fun setAutoJoinWhenHostCalls(enabled: Boolean) {
        _state.value = _state.value.copy(autoJoinWhenHostCalls = enabled)
    }

    fun setAutoShutOffPoorCamera(enabled: Boolean) {
        _state.value = _state.value.copy(autoShutOffPoorCamera = enabled)
        if (!enabled) {
            poorNetworkJob?.cancel()
            poorNetworkJob = null
        } else {
            lastLocalQuality?.let(::handleLocalConnectionQuality)
        }
    }

    fun setParticipantVolume(identity: String, volume: Float) {
        val clamped = volume.coerceIn(0f, 1f)
        participantVolumes[identity] = clamped
        rebuildParticipantSnapshot()
    }

    private fun applyRemoteVolumes() {
        val multiplier = when (_state.value.audioFocus) {
            CallAudioFocus.GAINED -> 1f
            CallAudioFocus.DUCKED -> 0.2f
            CallAudioFocus.LOST -> 0f
        }
        liveKitRoom?.remoteParticipants?.values?.forEach { remote ->
            val identity = remote.identity?.value ?: remote.sid.value
            val volume = (participantVolumes[identity] ?: 1f) * multiplier
            remote.audioTrackPublications.forEach { (_, track) ->
                (track as? RemoteAudioTrack)?.setVolume(volume.toDouble())
            }
        }
    }

    private fun observeRoomEvents(room: Room) {
        eventsJob?.cancel()
        eventsJob = scope.launch {
            room.events.collect { event ->
                if (liveKitRoom !== room) return@collect
                when (event) {
                    is RoomEvent.Reconnecting -> {
                        _state.value = _state.value.copy(
                            status = CallConnectionStatus.RECONNECTING,
                            notice = "Reconnecting to the call…",
                        )
                    }
                    is RoomEvent.Reconnected -> {
                        _state.value = _state.value.copy(
                            status = CallConnectionStatus.CONNECTED,
                            notice = "Call connection restored.",
                        )
                    }
                    is RoomEvent.ActiveSpeakersChanged -> {
                        activeSpeakerIdentities.clear()
                        val localId = room.localParticipant.identity?.value
                        var remoteSpeaking = false
                        event.speakers.forEach { speaker ->
                            val id = speaker.identity?.value ?: return@forEach
                            activeSpeakerIdentities.add(id)
                            if (id != localId) remoteSpeaking = true
                        }
                        _state.value = _state.value.copy(remoteSpeakingActive = remoteSpeaking)
                    }
                    is RoomEvent.ConnectionQualityChanged -> {
                        if (event.participant == room.localParticipant) {
                            handleLocalConnectionQuality(event.quality)
                        }
                    }
                    is RoomEvent.Disconnected -> {
                        if (!manuallyLeft) {
                            connectionGeneration++
                            joinJob?.cancel()
                            joinJob = null
                            _state.value = _state.value.copy(
                                status = CallConnectionStatus.IDLE,
                                micEnabled = false,
                                cameraEnabled = false,
                                screenShareEnabled = false,
                                remoteSpeakingActive = false,
                                notice = "Call disconnected.",
                            )
                            cleanupRoom()
                        }
                    }
                    else -> Unit
                }
                voicePriority.roomChanged()
                rebuildParticipantSnapshot()
            }
        }
    }

    private fun handleLocalConnectionQuality(quality: ConnectionQuality) {
        lastLocalQuality = quality
        val isPoor = quality == ConnectionQuality.POOR || quality == ConnectionQuality.LOST
        if (!isPoor || !_state.value.autoShutOffPoorCamera || !_state.value.cameraEnabled) {
            poorNetworkJob?.cancel()
            poorNetworkJob = null
            return
        }
        if (poorNetworkJob?.isActive == true) return
        val job = scope.launch {
            delay(15_000L)
            val room = liveKitRoom ?: return@launch
            if (_state.value.autoShutOffPoorCamera && _state.value.cameraEnabled) {
                runCatching { room.localParticipant.setCameraEnabled(false) }
                    .onSuccess {
                        _state.value = _state.value.copy(
                            cameraEnabled = false,
                            notice = "Camera paused after 15 seconds of poor call connection quality.",
                        )
                        rebuildParticipantSnapshot()
                    }
                    .onFailure {
                        _state.value = _state.value.copy(notice = "The camera shutoff could not be confirmed. Check the camera control.")
                    }
            }
        }
        poorNetworkJob = job
        job.invokeOnCompletion { if (poorNetworkJob === job) poorNetworkJob = null }
    }

    private fun rebuildParticipantSnapshot() {
        val room = liveKitRoom ?: return
        bindMicrophoneInput(room)
        if (!room.localParticipant.isMicrophoneEnabled && _state.value.screenShareAudioEnabled) {
            stopScreenAudio()
        }
        applyRemoteVolumes()
        val local = room.localParticipant
        val localIdentity = local.identity?.value ?: "me"
        val list = mutableListOf<CallParticipantUi>()
        val tiles = mutableListOf<CallVideoTile>()

        list.add(local.toUi(identity = localIdentity, isLocal = true))
        collectVideoTiles(local, localIdentity, isLocal = true, out = tiles)

        room.remoteParticipants.values.forEach { remote ->
            val identity = remote.identity?.value ?: remote.sid.value
            val vol = participantVolumes[identity] ?: 1f
            list.add(remote.toUi(identity = identity, isLocal = false, volume = vol))
            collectVideoTiles(remote, identity, isLocal = false, out = tiles)
        }

        _state.value = _state.value.copy(
            micEnabled = local.isMicrophoneEnabled,
            cameraEnabled = local.isCameraEnabled,
            screenShareEnabled = local.isScreenShareEnabled,
            participants = list,
            videoTiles = tiles.sortedByDescending { it.isScreenShare },
        )
    }

    private fun Participant.toUi(
        identity: String,
        isLocal: Boolean,
        volume: Float = 1f,
    ): CallParticipantUi = CallParticipantUi(
        identity = identity,
        displayName = name?.takeIf { it.isNotBlank() } ?: identity,
        isLocal = isLocal,
        micEnabled = isMicrophoneEnabled,
        cameraEnabled = isCameraEnabled,
        screenShareEnabled = isScreenShareEnabled,
        speaking = activeSpeakerIdentities.contains(identity) || isSpeaking,
        connectionQuality = connectionQuality,
        localVolume = volume,
    )

    private fun collectVideoTiles(
        participant: Participant,
        identity: String,
        isLocal: Boolean,
        out: MutableList<CallVideoTile>,
    ) {
        val display = participant.name?.takeIf { it.isNotBlank() } ?: identity
        participant.videoTrackPublications.forEach { (pub, track) ->
            val video = track as? VideoTrack ?: return@forEach
            if (pub.muted) return@forEach
            val isScreen = pub.source == Track.Source.SCREEN_SHARE
            val mirror = isLocal && !isScreen && _state.value.cameraPosition == CameraPosition.FRONT
            out.add(
                CallVideoTile(
                    key = "${identity}_${pub.sid}_${if (isScreen) "screen" else "cam"}",
                    identity = identity,
                    displayName = display,
                    isLocal = isLocal,
                    isScreenShare = isScreen,
                    track = video,
                    mirror = mirror,
                ),
            )
        }
    }

    private fun cleanupRoom() {
        voicePriority.close()
        cameraNetworkMonitor.close()
        cameraQualityJob?.cancel()
        cameraQualityJob = null
        cameraNetwork = null
        screenShareGeneration++
        screenPreview.cancel()
        val shared = sharedScreenTrack
        sharedScreenTrack = null
        runCatching { shared?.stop() }
        stopScreenAudio()
        microphoneInput.bind(null)
        eventsJob?.cancel()
        eventsJob = null
        poorNetworkJob?.cancel()
        poorNetworkJob = null
        lastLocalQuality = null
        ScreenShareService.stop(appContext)
        audioRouter.release()
        _state.value = _state.value.copy(audioFocus = CallAudioFocus.GAINED)
        liveKitRoom?.let { room ->
            runCatching { room.disconnect() }
            runCatching { room.release() }
        }
        liveKitRoom = null
    }

    fun release() {
        connectionGeneration++
        joinJob?.cancel()
        joinJob = null
        scope.cancel()
        pollJob?.cancel()
        pollJob = null
        cleanupRoom()
    }
}

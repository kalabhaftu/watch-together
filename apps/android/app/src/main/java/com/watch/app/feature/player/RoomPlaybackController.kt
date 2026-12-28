package com.watch.app.feature.player

import android.content.Context
import android.net.Uri
import androidx.annotation.OptIn
import androidx.media3.common.AudioAttributes
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.PlaybackException
import androidx.media3.common.PlaybackParameters
import androidx.media3.common.Player
import androidx.media3.common.TrackSelectionParameters
import androidx.media3.common.Tracks
import androidx.media3.common.util.UnstableApi
import androidx.media3.datasource.DefaultDataSource
import androidx.media3.datasource.okhttp.OkHttpDataSource
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory
import androidx.media3.exoplayer.source.ProgressiveMediaSource
import com.watch.app.feature.player.peer.PeerFileMetadata
import com.watch.app.feature.player.peer.PeerFileReader
import com.watch.app.feature.player.peer.PeerMediaDataSource
import com.watch.app.feature.player.peer.RoomPeerPlayback
import com.watch.app.feature.player.torrent.RoomTorrentPlayback
import com.watch.app.feature.player.torrent.TorrentMediaDataSource
import com.watch.app.feature.player.torrent.TorrentRangeReader
import com.watch.app.feature.player.relay.RoomHlsRelayPublisher
import com.watch.app.core.contracts.LocalFileFingerprint
import com.watch.app.core.contracts.AccountSettingsPatch
import com.watch.app.core.contracts.AccountSettingsResponse
import com.watch.app.core.contracts.PlaybackCommandRequest
import com.watch.app.core.contracts.PlaybackResponse
import com.watch.app.core.contracts.PlaybackSnapshot
import com.watch.app.core.contracts.PlaybackSource
import com.watch.app.core.contracts.readLocalFileName
import com.watch.app.core.contracts.readMagnetSource
import com.watch.app.core.contracts.YouTubeEligibilityResponse
import com.watch.app.core.network.WatchHttpClient
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlin.math.abs

data class PlayerUiState(
    val snapshot: PlaybackSnapshot? = null,
    val serverOffsetMs: Long = 0L,
    val resolvedUrl: String? = null,
    val embeddedUrl: String? = null,
    val youTubeVideoId: String? = null,
    val youTubeBuffering: Boolean = false,
    val youTubeEligibility: YouTubeEligibilityResponse? = null,
    val youTubeRates: List<Double>? = null,
    val isLocalFileSource: Boolean = false,
    val matchedLocalFileUri: Uri? = null,
    val matchedLocalFileName: String? = null,
    val matchedLocalFileDigest: String? = null,
    val userLoadedCurrentSource: Boolean = false,
    val locallyUnloaded: Boolean = false,
    val positionMs: Long = 0L,
    val durationMs: Long = 0L,
    val isSeekable: Boolean = false,
    val isLive: Boolean = false,
    val isPlayingLocal: Boolean = false,
    val subtitleCues: List<SubtitleCue> = emptyList(),
    val subtitleFileName: String? = null,
    val sharedSubtitleId: String? = null,
    val subtitlesVisible: Boolean = true,
    val subtitleSize: SubtitleTextSize = SubtitleTextSize.MEDIUM,
    val subtitleAppearance: SubtitleAppearance = SubtitleAppearance.STANDARD,
    val audioTracks: List<AudioTrackOption> = emptyList(),
    val manualAudioSelection: Boolean = false,
    val videoQuality: String = "account",
    val audioOnlyAvailable: Boolean = false,
    val voiceDuckingEnabled: Boolean = false,
    val remoteSpeakingActive: Boolean = false,
    val localVolume: Float = 1f,
    val muted: Boolean = false,
    val nativeInfo: NativePlaybackInfo? = null,
    val error: String? = null,
    val playbackFailed: Boolean = false,
)

@OptIn(UnstableApi::class)
class RoomPlaybackController(
    context: Context,
    private val roomId: String,
    private val http: WatchHttpClient,
    private val scope: CoroutineScope,
    private val accountIdProvider: () -> String?,
) {
    private val appContext = context.applicationContext
    internal val subtitles = RoomSubtitleRepository(http, roomId)
    internal val subtitleSearch = SubtitleSearchRepository(http)
    internal val queueSubtitles = QueueSubtitleManagerRepository(http, roomId) { http.serverConfig.browserOrigin() }
    internal val hostStream = RoomPlaybackStreamSubscriber(appContext, roomId, http, scope)
    internal val hostPublisher = LocalFileStreamPublisher(appContext, roomId, http)
    internal val peerPlayback = RoomPeerPlayback(appContext, roomId, http, scope, ::attachPeerFile, ::peerPlaybackFailed)
    internal val torrentPlayback = RoomTorrentPlayback(appContext, scope, ::attachTorrentFile, ::torrentPlaybackFailed)
    internal val hlsPublisher = RoomHlsRelayPublisher(appContext, roomId, http, scope, ::publishHlsSource)
    private var peerOwnerId: String? = null
    private var peerMediaActive = false
    private var torrentMediaActive = false
    private val history = PlaybackHistoryRecorder(http, scope, accountIdProvider)
    private val localFiles = LinkedHashMap<String, Pair<Uri, String>>()
    private val httpFactory = OkHttpDataSource.Factory(http.mediaOkHttp)
    private val dataSourceFactory = DefaultDataSource.Factory(context.applicationContext, httpFactory)

    val exoPlayer: ExoPlayer = ExoPlayer.Builder(context.applicationContext)
        .setMediaSourceFactory(DefaultMediaSourceFactory(context.applicationContext).setDataSourceFactory(dataSourceFactory))
        .setAudioAttributes(
            AudioAttributes.Builder()
                .setUsage(C.USAGE_MEDIA)
                .setContentType(C.AUDIO_CONTENT_TYPE_MOVIE)
                .build(),
            true,
        )
        .setHandleAudioBecomingNoisy(true)
        .build()
    internal val audioOnly = PlaybackAudioOnly(exoPlayer) { recoverAudioOnly() }
    private val diagnostics = NativePlaybackDiagnostics(exoPlayer)

    private val duckingPreference = PlaybackDuckingPreference(appContext, roomId)
    private val _state = MutableStateFlow(PlayerUiState(voiceDuckingEnabled = duckingPreference.enabled()))
    val state: StateFlow<PlayerUiState> = _state.asStateFlow()
    private val ducking = PlaybackDucking(scope, duckingPreference.enabled()) { active ->
        _state.value = _state.value.copy(remoteSpeakingActive = active)
        applyDuckedVolume()
    }

    private val mediaBinding = RoomMediaSessionBinding.attach(
        exoPlayer,
        onPlay = { scope.launch { runCatching { sendPlayPause(true) } } },
        onPause = { scope.launch { runCatching { sendPlayPause(false) } } },
        onSeek = { position -> scope.launch { runCatching { sendSeek(position) } } },
    )

    private var loadedSourceKey: String? = null
    private var pendingSeekOnReady = false
    private var roomHlsFallbackAttempted = false
    private val clockEstimate = PlaybackClockEstimate()
    private val completion = RoomPlaybackCompletionCoordinator(
        scope = scope,
        completion = RoomPlaybackCompletion(http, roomId),
        snapshot = { _state.value.snapshot },
        accept = ::applySnapshotResponse,
        refresh = { requestPlayback { http.get<PlaybackResponse>("/rooms/$roomId/playback") } },
        pause = { sendPlayPause(false) },
        feedback = { message -> _state.value = _state.value.copy(error = message) },
    )
    private var accountQualityMode = "auto"
    private var networkQualityCap: Int? = null
    internal val automaticAudio = PlaybackAutomaticAudioFallback(
        selectAudio = {
            selectVideoQuality("audio-only", automatic = true)
            audioOnly.state.value.active
        },
        restoreVideo = { selectVideoQuality("account", automatic = true) },
    )
    private val networkQuality = PlaybackNetworkQualityMonitor(appContext, automaticAudio::updateBandwidth) { cap ->
        networkQualityCap = cap
        if (_state.value.videoQuality in setOf("account", "auto")) applyVideoQuality(_state.value.videoQuality)
    }
    private var syncJob: Job? = null
    private var eligibilityJob: Job? = null

    private val listener = object : Player.Listener {
        override fun onTimelineChanged(timeline: androidx.media3.common.Timeline, reason: Int) {
            updateAudioTracks(exoPlayer.currentTracks)
        }

        override fun onPlaybackStateChanged(playbackState: Int) {
            if (playbackState == Player.STATE_READY) audioOnly.onReady()
            if (playbackState == Player.STATE_ENDED && _state.value.userLoadedCurrentSource &&
                _state.value.youTubeVideoId == null && _state.value.embeddedUrl == null) {
                _state.value.snapshot?.let { completion.ended(it.revision, exoPlayer.duration) }
            }
        }

        override fun onTracksChanged(tracks: Tracks) {
            updateAudioTracks(tracks)
        }

        override fun onTrackSelectionParametersChanged(parameters: TrackSelectionParameters) {
            updateAudioTracks(exoPlayer.currentTracks)
        }

        override fun onIsPlayingChanged(isPlaying: Boolean) {
            _state.value = _state.value.copy(isPlayingLocal = isPlaying)
        }

        override fun onPlayerError(error: PlaybackException) {
            if (audioOnly.state.value.active) {
                recoverAudioOnly()
                return
            }
            if (tryRoomHlsOriginal()) return
            if (_state.value.userLoadedCurrentSource) {
                _state.value = _state.value.copy(error = "Unable to play this video. Try again.", playbackFailed = true)
            }
        }
    }

    init {
        exoPlayer.addListener(listener)
        networkQuality.start()
        startSyncLoop()
    }

    suspend fun loadInitialPlayback() {
        runCatching { requestPlayback { http.get<PlaybackResponse>("/rooms/$roomId/playback") } }
            .onSuccess { applySnapshotResponse(it) }
    }

    private suspend fun requestPlayback(request: suspend () -> PlaybackResponse): PlaybackResponse {
        val sentAt = clockEstimate.nowMs()
        val response = request()
        clockEstimate.recordRequest(response.serverTime, sentAt, clockEstimate.nowMs())
        return response
    }

    private suspend inline fun <reified T> requestPlaybackCommand(command: T): PlaybackResponse =
        requestPlayback { http.sendPlaybackCommand("/rooms/$roomId/playback/command", command) }

    fun applySnapshotResponse(response: PlaybackResponse) {
        val offset = clockEstimate.recordEvent(response.serverTime)
        val snap = response.playback
        val current = _state.value.snapshot
        if (current != null && (snap == null || current.revision > snap.revision)) return
        hostStream.updateSnapshot(snap)
        hostPublisher.update(snap, offset)
        peerPlayback.updateSnapshot(snap)
        hlsPublisher.update(snap)
        val prevKey = loadedSourceKey
        val nextKey = snap?.let { sourceKey(it.source) }
        val changed = prevKey != nextKey

        val ytId = if (snap?.source?.kind == "url") extractYouTubeVideoId(snap.source.url) else null
        val isLocal = snap?.source?.kind == "local-file"

        _state.value = _state.value.copy(
            snapshot = snap,
            embeddedUrl = if (changed) null else _state.value.embeddedUrl,
            serverOffsetMs = offset,
            youTubeVideoId = ytId,
            youTubeBuffering = if (changed) false else _state.value.youTubeBuffering,
            isLocalFileSource = isLocal,
            userLoadedCurrentSource = if (changed) false else _state.value.userLoadedCurrentSource,
            locallyUnloaded = if (changed) false else _state.value.locallyUnloaded,
            positionMs = if (changed) 0 else _state.value.positionMs,
            durationMs = if (changed) 0 else _state.value.durationMs,
            nativeInfo = if (changed) null else _state.value.nativeInfo,
            isSeekable = if (changed) false else _state.value.isSeekable,
            isLive = if (changed) false else _state.value.isLive,
            subtitleCues = if (changed) emptyList() else _state.value.subtitleCues,
            subtitleFileName = if (changed) null else _state.value.subtitleFileName,
            sharedSubtitleId = if (changed) null else _state.value.sharedSubtitleId,
            youTubeEligibility = if (changed) null else _state.value.youTubeEligibility,
            youTubeRates = if (changed) null else _state.value.youTubeRates,
            matchedLocalFileUri = if (changed) null else _state.value.matchedLocalFileUri,
            matchedLocalFileName = if (changed) null else _state.value.matchedLocalFileName,
            matchedLocalFileDigest = if (changed) null else _state.value.matchedLocalFileDigest,
            error = if (!changed && _state.value.playbackFailed) _state.value.error else null,
            playbackFailed = !changed && _state.value.playbackFailed,
        )

        if (changed) {
            peerMediaActive = false
            torrentMediaActive = false
            torrentPlayback.stop()
            eligibilityJob?.cancel()
            pendingSeekOnReady = false
            loadedSourceKey = nextKey
            roomHlsFallbackAttempted = false
            audioOnly.reset()
            if (_state.value.videoQuality == "audio-only") {
                _state.value = _state.value.copy(videoQuality = "account")
                applyVideoQuality("account")
            }
            selectPlaybackAudioTrack(exoPlayer, null)
            exoPlayer.stop()
            exoPlayer.clearMediaItems()
            _state.value = _state.value.copy(audioTracks = emptyList(), manualAudioSelection = false, audioOnlyAvailable = false)
            RoomMediaSessionBinding.stop(appContext, mediaBinding)
            if (ytId != null) {
                checkYouTubeEligibility(ytId)
            }
            if (isLocal) {
                val digest = snap.source.fingerprint?.digestHex
                val file = digest?.let(localFiles::get)
                if (digest != null && file != null) attachMatchedLocalFile(file.first, file.second, digest)
            }
        }
        if (_state.value.userLoadedCurrentSource && ytId == null) {
            syncExoToSnapshot(forceSeek = false)
        }
    }

    fun retryYouTubeEligibility() {
        _state.value.youTubeVideoId?.let(::checkYouTubeEligibility)
    }

    private fun checkYouTubeEligibility(videoId: String) {
        eligibilityJob?.cancel()
        _state.value = _state.value.copy(youTubeEligibility = null)
        eligibilityJob = scope.launch {
            val result = try {
                http.get<YouTubeEligibilityResponse>("/rooms/$roomId/playback/youtube/$videoId/eligibility")
            } catch (e: kotlinx.coroutines.CancellationException) {
                throw e
            } catch (_: Exception) {
                YouTubeEligibilityResponse(status = "unavailable", reason = "request-failed")
            }
            if (_state.value.youTubeVideoId == videoId) {
                _state.value = _state.value.copy(youTubeEligibility = result)
            }
        }
    }

    fun updateYouTubeProgress(videoId: String, positionMs: Long, durationMs: Long) {
        scope.launch(Dispatchers.Main.immediate) {
            if (_state.value.youTubeVideoId != videoId || durationMs <= 0 || positionMs < 0) return@launch
            _state.value = _state.value.copy(
                positionMs = positionMs.coerceAtMost(durationMs),
                durationMs = durationMs,
                isSeekable = true,
                userLoadedCurrentSource = true,
            )
            history.record(_state.value.snapshot, positionMs.coerceAtMost(durationMs), durationMs)
        }
    }

    fun updateYouTubeRates(videoId: String, rates: List<Double>) {
        if (_state.value.youTubeVideoId == videoId && rates.isNotEmpty() && _state.value.youTubeRates != rates) {
            _state.value = _state.value.copy(youTubeRates = rates)
        }
    }

    fun updateYouTubeBuffering(videoId: String, buffering: Boolean) {
        if (_state.value.youTubeVideoId == videoId && _state.value.youTubeBuffering != buffering) {
            _state.value = _state.value.copy(
                youTubeBuffering = buffering,
                userLoadedCurrentSource = _state.value.userLoadedCurrentSource || buffering,
            )
        }
    }

    fun loadCurrentSourceOnDevice() {
        val snap = _state.value.snapshot ?: return
        if (snap.source.url?.let(::readMagnetSource) != null) return
        scope.launch {
            val resolved = resolveMediaUrl(snap.source)
            if (_state.value.snapshot?.source != snap.source) return@launch
            _state.value = _state.value.copy(
                resolvedUrl = resolved,
                embeddedUrl = resolved?.takeIf { snap.source.kind == "url" && isKnownRoomEmbed(it) },
                userLoadedCurrentSource = true,
                locallyUnloaded = false,
                error = if (resolved == null && snap.source.kind == "url") "Unsupported source URL." else null,
                playbackFailed = false,
            )
            if (resolved != null && _state.value.youTubeVideoId == null && _state.value.embeddedUrl == null) {
                roomHlsFallbackAttempted = false
                resetAudioOnly()
                RoomMediaSessionBinding.start(appContext, mediaBinding)
                val item = MediaItem.fromUri(resolved)
                exoPlayer.setMediaItem(item)
                exoPlayer.prepare()
                syncExoToSnapshot(forceSeek = true)
            }
        }
    }

    fun useEmbeddedPlayer() {
        val current = _state.value
        val url = current.resolvedUrl ?: return
        if (current.snapshot?.source?.kind != "url" || !canEmbedRoomSource(url)) return
        resetAudioOnly()
        exoPlayer.stop()
        exoPlayer.clearMediaItems()
        RoomMediaSessionBinding.stop(appContext, mediaBinding)
        _state.value = current.copy(embeddedUrl = url, error = null, isPlayingLocal = false, isSeekable = false)
    }

    fun unloadSourceOnDevice() {
        resetAudioOnly()
        hostPublisher.stop()
        hostStream.disconnect()
        peerPlayback.stop()
        peerMediaActive = false
        torrentPlayback.stop()
        torrentMediaActive = false
        hlsPublisher.stop()
        exoPlayer.stop()
        exoPlayer.clearMediaItems()
        RoomMediaSessionBinding.stop(appContext, mediaBinding)
        _state.value = _state.value.copy(userLoadedCurrentSource = false, locallyUnloaded = true, embeddedUrl = null, isPlayingLocal = false, isSeekable = false)
    }

    fun resumeSourceOnDevice() {
        val source = _state.value.snapshot?.source ?: return
        if (source.kind == "local-file") {
            val digest = source.fingerprint?.digestHex
            val file = digest?.let(localFiles::get)
            if (digest != null && file != null) {
                attachMatchedLocalFile(file.first, file.second, digest)
            } else {
                _state.value = _state.value.copy(locallyUnloaded = false)
            }
        } else {
            loadCurrentSourceOnDevice()
        }
    }

    fun attachMatchedLocalFile(uri: Uri, name: String, digestHex: String) {
        val snap = _state.value.snapshot
        if (snap?.source?.kind != "local-file" || snap.source.fingerprint?.digestHex != digestHex) {
            _state.value = _state.value.copy(error = "Selected file does not match the room's video fingerprint.")
            return
        }
        rememberLocalFile(uri, name, digestHex)
        if (peerMediaActive) {
            peerPlayback.stop()
            peerMediaActive = false
        }
        hostStream.setPlaybackActive(false)
        _state.value = _state.value.copy(
            locallyUnloaded = false,
            matchedLocalFileUri = uri,
            matchedLocalFileName = name,
            matchedLocalFileDigest = digestHex,
            userLoadedCurrentSource = true,
            error = null,
        )
        RoomMediaSessionBinding.start(appContext, mediaBinding)
        resetAudioOnly()
        exoPlayer.setMediaItem(MediaItem.fromUri(uri))
        exoPlayer.prepare()
        syncExoToSnapshot(forceSeek = true)
    }

    fun useHostPlayback(): Boolean {
        if (_state.value.snapshot?.source?.kind != "local-file" || !hostStream.setPlaybackActive(true)) return false
        resetAudioOnly()
        exoPlayer.stop()
        exoPlayer.clearMediaItems()
        RoomMediaSessionBinding.stop(appContext, mediaBinding)
        _state.value = _state.value.copy(userLoadedCurrentSource = false, locallyUnloaded = false,
            isPlayingLocal = false, isSeekable = false)
        return true
    }

    fun useMatchingLocalFile(): Boolean {
        val digest = _state.value.snapshot?.source?.fingerprint?.digestHex ?: return false
        val file = localFiles[digest] ?: return false
        attachMatchedLocalFile(file.first, file.second, digest)
        return _state.value.userLoadedCurrentSource
    }

    fun rememberLocalFile(uri: Uri, name: String, digestHex: String) {
        require(uri.scheme == "content" && digestHex.matches(Regex("[0-9a-f]{64}")))
        localFiles[digestHex] = uri to name
        if (localFiles.size > 100) localFiles.remove(localFiles.keys.first())
    }

    suspend fun sendLoadUrlCommand(url: String, title: String): PlaybackResponse {
        val rev = _state.value.snapshot?.revision ?: 0
        val request = PlaybackCommandRequest(
            expectedRevision = rev,
            command = "load",
            source = PlaybackSource(kind = "url", url = com.watch.app.core.contracts.readMagnetSource(url) ?: url),
            title = title.trim().takeIf { it.isNotEmpty() },
        )
        return requestPlaybackCommand(request)
    }

    /** Start a selected source only when this device can use it. */
    suspend fun playChosenMedia(response: PlaybackResponse) {
        applySnapshotResponse(response)
        val selected = response.playback ?: return
        if (_state.value.snapshot?.revision != selected.revision) return
        if (selected.source.kind == "local-file") {
            if (!_state.value.userLoadedCurrentSource) {
                val digest = selected.source.fingerprint?.digestHex ?: return
                val file = localFiles[digest] ?: return
                attachMatchedLocalFile(file.first, file.second, digest)
            }
        } else if (selected.source.kind == "url" && _state.value.youTubeVideoId == null) {
            loadCurrentSourceOnDevice()
        }
        if (!selected.isPlaying) sendPlayPause(true)
    }

    suspend fun sendLocalFingerprintCommand(digestHex: String, title: String, name: String) {
        val rev = _state.value.snapshot?.revision ?: 0
        val request = PlaybackCommandRequest(
            expectedRevision = rev,
            command = "load",
            source = PlaybackSource(kind = "local-file", fingerprint = LocalFileFingerprint(digestHex = digestHex),
                fileName = readLocalFileName(name)),
            title = title,
        )
        val res = requestPlaybackCommand(request)
        applySnapshotResponse(res)
    }

    fun reportFileSelectionError(message: String) {
        _state.value = _state.value.copy(error = message)
    }

    suspend fun loadLocalFileAsOwner(uri: Uri, name: String, digestHex: String, title: String) {
        rememberLocalFile(uri, name, digestHex)
        sendLocalFingerprintCommand(digestHex, title, name)
        if (!_state.value.userLoadedCurrentSource || _state.value.matchedLocalFileDigest != digestHex) {
            attachMatchedLocalFile(uri, name, digestHex)
        }
    }

    fun startHostStream(shareAudio: Boolean = false) {
        val current = _state.value
        val snapshot = current.snapshot ?: return
        val uri = current.matchedLocalFileUri ?: return
        val digest = current.matchedLocalFileDigest ?: return
        if (!current.userLoadedCurrentSource || snapshot.source.kind != "local-file" ||
            snapshot.source.fingerprint?.digestHex != digest) return
        hostStream.disconnect()
        peerPlayback.stop()
        hlsPublisher.stop()
        hostPublisher.start(uri, digest, snapshot, current.serverOffsetMs, shareAudio, exoPlayer.trackSelectionParameters)
    }

    fun setPeerOwnerId(id: String?) { peerOwnerId = id }

    fun joinPeerPlayback() {
        val owner = peerOwnerId ?: return
        hostStream.disconnect()
        peerPlayback.join(owner)
    }

    fun startPeerHosting() {
        val current = _state.value
        val uri = current.matchedLocalFileUri ?: return
        val name = current.matchedLocalFileName ?: return
        if (!current.userLoadedCurrentSource || current.matchedLocalFileDigest != current.snapshot?.source?.fingerprint?.digestHex) return
        hostPublisher.stop()
        hlsPublisher.stop()
        peerPlayback.host(uri, name)
    }

    fun startHlsSharing(transcode: Boolean = false) {
        val current = _state.value
        val uri = current.matchedLocalFileUri ?: return
        val snapshot = current.snapshot ?: return
        if (!current.userLoadedCurrentSource || current.matchedLocalFileDigest != snapshot.source.fingerprint?.digestHex) return
        hostPublisher.stop()
        peerPlayback.stop()
        hlsPublisher.start(uri, snapshot, exoPlayer.currentPosition, transcode)
    }

    private fun publishHlsSource(path: String) {
        scope.launch {
            try {
                val response = sendLoadUrlCommand(path, _state.value.snapshot?.title.orEmpty())
                applySnapshotResponse(response)
                if (response.playback?.isPlaying == false) sendPlayPause(true)
                loadCurrentSourceOnDevice()
            } catch (e: kotlinx.coroutines.CancellationException) {
                throw e
            } catch (e: Exception) {
                hlsPublisher.failed(e.message ?: "The HLS source could not be shared.")
            }
        }
    }

    private fun attachPeerFile(reader: PeerFileReader, metadata: PeerFileMetadata) {
        if (_state.value.snapshot?.source?.kind != "local-file") return
        peerMediaActive = true
        hostStream.disconnect()
        resetAudioOnly()
        val item = MediaItem.Builder().setUri("watch-p2p://file").setMimeType(metadata.mime).build()
        val source = ProgressiveMediaSource.Factory(PeerMediaDataSource.Factory(reader)).createMediaSource(item)
        _state.value = _state.value.copy(userLoadedCurrentSource = true, locallyUnloaded = false,
            matchedLocalFileUri = null, matchedLocalFileName = null, matchedLocalFileDigest = null,
            resolvedUrl = null, error = null, playbackFailed = false)
        RoomMediaSessionBinding.start(appContext, mediaBinding)
        exoPlayer.setMediaSource(source)
        exoPlayer.prepare()
        syncExoToSnapshot(forceSeek = true)
    }

    private fun peerPlaybackFailed(message: String) {
        if (peerMediaActive) {
            peerMediaActive = false
            exoPlayer.stop()
            exoPlayer.clearMediaItems()
            RoomMediaSessionBinding.stop(appContext, mediaBinding)
            _state.value = _state.value.copy(userLoadedCurrentSource = false, isPlayingLocal = false, isSeekable = false, error = message)
        }
    }

    fun startTorrentPlayback() {
        val raw = _state.value.snapshot?.source?.url ?: return
        torrentPlayback.start(raw)
    }

    private fun attachTorrentFile(reader: TorrentRangeReader, mime: String) {
        if (_state.value.snapshot?.source?.url?.let(::readMagnetSource) == null) return
        torrentMediaActive = true
        resetAudioOnly()
        val item = MediaItem.Builder().setUri("watch-torrent://file").setMimeType(mime).build()
        val source = ProgressiveMediaSource.Factory(TorrentMediaDataSource.Factory(reader)).createMediaSource(item)
        _state.value = _state.value.copy(userLoadedCurrentSource = true, locallyUnloaded = false,
            resolvedUrl = null, error = null, playbackFailed = false)
        RoomMediaSessionBinding.start(appContext, mediaBinding)
        exoPlayer.setMediaSource(source)
        exoPlayer.prepare()
        syncExoToSnapshot(forceSeek = true)
    }

    private fun torrentPlaybackFailed(message: String) {
        if (torrentMediaActive) {
            torrentMediaActive = false
            exoPlayer.stop()
            exoPlayer.clearMediaItems()
            RoomMediaSessionBinding.stop(appContext, mediaBinding)
            _state.value = _state.value.copy(userLoadedCurrentSource = false, isPlayingLocal = false,
                isSeekable = false, error = message)
        }
    }

    suspend fun saveYouTubeControlsMode(mode: String) {
        require(mode in setOf("watch", "native", "youtube"))
        http.patchJson<AccountSettingsPatch, AccountSettingsResponse>(
            "/auth/settings", AccountSettingsPatch(youtubeControlsMode = mode),
        )
    }

    fun setPlaybackOwner(owner: Boolean) { completion.owner = owner }

    fun onPlaybackEnded(revision: Int, durationMs: Long) { completion.ended(revision, durationMs) }

    suspend fun sendPlayPause(play: Boolean) {
        val rev = _state.value.snapshot?.revision ?: return
        val res = requestPlaybackCommand(
            PlaybackCommandRequest(expectedRevision = rev, command = if (play) "play" else "pause"),
        )
        applySnapshotResponse(res)
    }

    suspend fun sendSeek(positionMs: Long) {
        val rev = _state.value.snapshot?.revision ?: return
        try {
            val res = requestPlaybackCommand(
                PlaybackCommandRequest(expectedRevision = rev, command = "seek", positionMs = positionMs.coerceAtLeast(0L)),
            )
            applySnapshotResponse(res)
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            _state.value = _state.value.copy(error = e.message ?: "Could not seek in the room.")
        }
    }

    suspend fun sendRate(rate: Double) {
        val rev = _state.value.snapshot?.revision ?: return
        try {
            val res = requestPlaybackCommand(
                PlaybackCommandRequest(expectedRevision = rev, command = "rate", playbackRate = rate),
            )
            applySnapshotResponse(res)
        } catch (e: kotlinx.coroutines.CancellationException) {
            throw e
        } catch (e: Exception) {
            _state.value = _state.value.copy(error = e.message ?: "Could not change playback speed.")
        }
    }

    suspend fun sendLoop(loop: Boolean) {
        val rev = _state.value.snapshot?.revision ?: return
        val res = requestPlaybackCommand(
            PlaybackCommandRequest(expectedRevision = rev, command = "loop", loop = loop),
        )
        applySnapshotResponse(res)
    }

    fun catchUpOnThisDevice() {
        syncExoToSnapshot(forceSeek = true)
    }

    fun setVolume(volume: Float, muted: Boolean) {
        val clamped = volume.coerceIn(0f, 1f)
        _state.value = _state.value.copy(localVolume = clamped, muted = muted)
        applyDuckedVolume()
    }

    fun setVoiceDucking(enabled: Boolean) {
        duckingPreference.setEnabled(enabled)
        _state.value = _state.value.copy(voiceDuckingEnabled = enabled)
        ducking.setEnabled(enabled)
        applyDuckedVolume()
    }

    fun setRemoteSpeakingActive(speaking: Boolean) {
        ducking.setSpeaking(speaking)
    }

    fun setLocalSubtitles(fileName: String, cues: List<SubtitleCue>) {
        _state.value = _state.value.copy(subtitleFileName = fileName, subtitleCues = cues, sharedSubtitleId = null, subtitlesVisible = true, error = null)
    }

    fun setSharedSubtitles(id: String, fileName: String, cues: List<SubtitleCue>) {
        _state.value = _state.value.copy(subtitleFileName = fileName, subtitleCues = cues, sharedSubtitleId = id, subtitlesVisible = true, error = null)
    }

    fun clearMissingSharedSubtitles(ids: Set<String>) {
        val selected = _state.value.sharedSubtitleId ?: return
        if (selected !in ids) _state.value = _state.value.copy(subtitleFileName = null, subtitleCues = emptyList(), sharedSubtitleId = null)
    }

    fun updateSubtitlePreferences(visible: Boolean, size: SubtitleTextSize, appearance: SubtitleAppearance) {
        _state.value = _state.value.copy(subtitlesVisible = visible, subtitleSize = size, subtitleAppearance = appearance)
    }

    fun selectAudioTrack(option: AudioTrackOption?) {
        selectPlaybackAudioTrack(exoPlayer, option)
        hostPublisher.updateTrackSelection(exoPlayer.trackSelectionParameters)
    }

    fun setAccountQualityMode(mode: String) {
        accountQualityMode = mode
        updateAutomaticAudio()
        if (_state.value.videoQuality == "account") {
            applyVideoQuality("account")
            audioOnly.applyAccountPreference(mode == "audio-only")
        }
    }

    fun selectVideoQuality(mode: String, automatic: Boolean = false) {
        if (mode !in setOf("account", "auto", "1080", "720", "480", "360", "240", "144", "audio-only")) return
        if (mode == "audio-only" && !_state.value.audioOnlyAvailable) return
        if (!automatic) automaticAudio.cancelForManualSelection()
        val previous = _state.value.videoQuality
        _state.value = _state.value.copy(videoQuality = mode)
        if (mode == "audio-only") {
            if (!audioOnly.enter()) {
                _state.value = _state.value.copy(videoQuality = "account")
                return
            }
        } else {
            if (audioOnly.state.value.active && (mode != "account" || previous == "audio-only")) audioOnly.exit()
            audioOnly.applyAccountPreference(mode == "account" && accountQualityMode == "audio-only")
        }
        applyVideoQuality(mode)
        updateAutomaticAudio()
    }

    private fun updateAutomaticAudio() {
        val state = _state.value
        automaticAudio.update(state.audioOnlyAvailable, accountQualityMode == "audio-only", state.videoQuality)
    }

    private fun resetAudioOnly() {
        automaticAudio.resetSource()
        audioOnly.reset()
        if (_state.value.videoQuality == "audio-only") {
            _state.value = _state.value.copy(videoQuality = "account", audioOnlyAvailable = false)
        }
    }

    private fun recoverAudioOnly() {
        if (!audioOnly.state.value.active) return
        automaticAudio.failed()
        audioOnly.suppressAccountPreference()
        _state.value = _state.value.copy(videoQuality = "account", error = "Audio-only playback failed. Switching back to video.")
        audioOnly.exit()
        applyVideoQuality("account")
        syncExoToSnapshot(forceSeek = true)
    }

    private fun tryRoomHlsOriginal(): Boolean {
        if (roomHlsFallbackAttempted) return false
        val source = _state.value.resolvedUrl ?: return false
        val current = exoPlayer.currentMediaItem?.localConfiguration?.uri?.toString() ?: return false
        if (current != source) return false
        val original = roomPrivateHlsOriginalUrl(source, roomId) ?: return false
        roomHlsFallbackAttempted = true
        val position = exoPlayer.currentPosition.coerceAtLeast(0)
        val playing = exoPlayer.playWhenReady
        resetAudioOnly()
        exoPlayer.setMediaItem(MediaItem.fromUri(original), position)
        exoPlayer.prepare()
        exoPlayer.playWhenReady = playing
        syncExoToSnapshot(forceSeek = true)
        return true
    }

    private fun applyVideoQuality(mode: String) {
        val maxHeightPx = when (mode) {
            "account" -> automaticPlaybackMaxHeight(accountQualityMode, networkQualityCap)
            "auto" -> automaticPlaybackMaxHeight("auto", networkQualityCap)
            "1080" -> 1080
            "720" -> 720
            "480" -> 480
            "360" -> 360
            "240" -> 240
            "144" -> 144
            else -> null
        }
        applyPlaybackHeightLimit(exoPlayer, maxHeightPx)
    }

    private fun applyDuckedVolume() {
        exoPlayer.volume = _state.value.outputVolume()
    }

    private fun startSyncLoop() {
        syncJob = scope.launch(Dispatchers.Main.immediate) {
            while (isActive) {
                if (hostPublisher.state.value.publishing) {
                    hostPublisher.update(_state.value.snapshot, _state.value.serverOffsetMs)
                }
                updateLocalPlayback()
                delay(500L)
            }
        }
    }

    private fun updateLocalPlayback() {
        val state = _state.value
        if (!state.userLoadedCurrentSource || state.youTubeVideoId != null || state.embeddedUrl != null) {
            return
        }
        val position = exoPlayer.currentPosition.coerceAtLeast(0L)
        val live = exoPlayer.isCurrentMediaItemLive
        val duration = if (live) 0L else exoPlayer.duration.takeIf { it > 0 } ?: 0L
        _state.value = state.copy(
            positionMs = if (live) 0L else position,
            durationMs = duration,
            isLive = live,
            nativeInfo = diagnostics.read(),
            isSeekable = exoPlayer.isCurrentMediaItemSeekable && !live && duration > 0,
        )
        syncExoToSnapshot(forceSeek = false)
        history.record(state.snapshot, position, duration)
    }

    private fun syncExoToSnapshot(forceSeek: Boolean) {
        val snap = _state.value.snapshot ?: return
        if (!_state.value.userLoadedCurrentSource || _state.value.youTubeVideoId != null || _state.value.embeddedUrl != null) return
        if (forceSeek) pendingSeekOnReady = true
        if (exoPlayer.playbackState == Player.STATE_IDLE) return

        exoPlayer.repeatMode = if (snap.loop) Player.REPEAT_MODE_ONE else Player.REPEAT_MODE_OFF

        val live = exoPlayer.isCurrentMediaItemLive
        if (live) {
            // Live windows move independently on each device. Resume at the default live edge.
            if (snap.isPlaying && (pendingSeekOnReady || !exoPlayer.playWhenReady) && !exoPlayer.currentTimeline.isEmpty) {
                exoPlayer.seekToDefaultPosition()
            }
            pendingSeekOnReady = false
            if (snap.isPlaying != exoPlayer.playWhenReady) exoPlayer.playWhenReady = snap.isPlaying
            return
        }

        var target = PlaybackSyncClock.expectedPositionMs(snap, _state.value.serverOffsetMs)
        val dur = exoPlayer.duration
        val canSeek = exoPlayer.isCurrentMediaItemSeekable && dur > 0
        if (!canSeek) {
            // Wait for the timeline before applying an initial VOD seek. Unknown-duration
            // streams must never receive an unbounded room-clock position.
            if (snap.isPlaying != exoPlayer.playWhenReady) exoPlayer.playWhenReady = snap.isPlaying
            return
        }
        if (snap.loop && dur > 0) target %= dur
        if (dur > 0) {
            if (exoPlayer.playbackState == Player.STATE_ENDED && snap.isPlaying && !pendingSeekOnReady &&
                target >= (dur - 1_250L).coerceAtLeast(0L)) return
            target = target.coerceAtMost(if (snap.isPlaying) (dur - 50L).coerceAtLeast(0L) else dur)
        }

        val drift = target - exoPlayer.currentPosition
        when {
            pendingSeekOnReady || abs(drift) > 1_250L -> {
                pendingSeekOnReady = false
                exoPlayer.seekTo(target)
                exoPlayer.playbackParameters = PlaybackParameters(snap.playbackRate.toFloat())
            }
            abs(drift) > 250L -> {
                val adj = if (drift > 0) 1.05f else 0.95f
                exoPlayer.playbackParameters = PlaybackParameters((snap.playbackRate * adj).toFloat())
            }
            else -> {
                exoPlayer.playbackParameters = PlaybackParameters(snap.playbackRate.toFloat())
            }
        }

        if (snap.isPlaying && !exoPlayer.playWhenReady) {
            exoPlayer.playWhenReady = true
            exoPlayer.play()
        } else if (!snap.isPlaying && exoPlayer.playWhenReady) {
            exoPlayer.playWhenReady = false
            exoPlayer.pause()
        }
    }


    private fun updateAudioTracks(@Suppress("UNUSED_PARAMETER") tracks: Tracks) {
        audioOnly.refresh()
        audioOnly.applyAccountPreference(_state.value.videoQuality == "account" && accountQualityMode == "audio-only")
        val audioTracks = playbackAudioTracks(exoPlayer.currentTracks)
        _state.value = _state.value.copy(
            audioTracks = audioTracks,
            manualAudioSelection = hasManualAudioSelection(exoPlayer),
            audioOnlyAvailable = audioOnly.state.value.selectedId != null,
        )
        updateAutomaticAudio()
    }

    private suspend fun resolveMediaUrl(source: PlaybackSource): String? {
        if (source.kind == "local-file") {
            return source.fingerprint?.digestHex?.let(localFiles::get)?.first?.toString()
        }
        val raw = source.url ?: return null
        if (raw.startsWith("/api/room-hls/")) return resolveRoomHlsRelay(raw, roomId, http)
        val path = runCatching { Uri.parse(raw).encodedPath }.getOrNull().orEmpty()
        return when {
            path.startsWith("/api/room-media/") -> http.url(path.removePrefix("/api"))
            path.startsWith("/room-media/") -> http.url(path)
            else -> raw
        }
    }

    private fun sourceKey(source: PlaybackSource): String = when (source.kind) {
        "url" -> "url:${source.url}"
        "local-file" -> "local:${source.fingerprint?.digestHex}"
        else -> "unknown"
    }

    fun release() {
        automaticAudio.failed()
        networkQuality.close()
        audioOnly.reset()
        localFiles.clear()
        ducking.close()
        scope.cancel()
        hostStream.disconnect()
        hostPublisher.stop()
        peerPlayback.stop()
        torrentPlayback.stop()
        hlsPublisher.stop()
        syncJob?.cancel()
        exoPlayer.removeListener(listener)
        diagnostics.close()
        RoomMediaSessionBinding.detach(appContext, mediaBinding)
        exoPlayer.release()
    }

    companion object {
        fun extractYouTubeVideoId(url: String?): String? {
            if (url.isNullOrBlank()) return null
            val uri = runCatching { Uri.parse(url) }.getOrNull() ?: return null
            val host = uri.host?.lowercase() ?: return null
            val id = when {
                host == "youtu.be" -> uri.pathSegments.firstOrNull()
                host in setOf("youtube.com", "www.youtube.com", "m.youtube.com") -> when {
                    uri.path == "/watch" -> uri.getQueryParameter("v")
                    uri.pathSegments.firstOrNull() in setOf("embed", "shorts", "live") -> uri.pathSegments.getOrNull(1)
                    else -> null
                }
                else -> null
            }
            return id?.takeIf { Regex("^[A-Za-z0-9_-]{11}$").matches(it) }
        }
    }
}

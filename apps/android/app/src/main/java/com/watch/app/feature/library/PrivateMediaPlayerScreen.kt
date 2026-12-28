package com.watch.app.feature.library

import android.content.Context
import android.net.Uri
import android.provider.OpenableColumns
import android.view.View
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.annotation.OptIn
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.FilterChip
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.MimeTypes
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.common.Tracks
import androidx.media3.common.TrackSelectionParameters
import androidx.media3.common.util.UnstableApi
import androidx.media3.ui.PlayerView
import com.watch.app.core.contracts.AccountSettingsResponse
import com.watch.app.core.design.WatchBanner
import com.watch.app.core.design.WatchIcon
import com.watch.app.core.design.WatchIcons
import com.watch.app.core.network.WatchHttpClient
import com.watch.app.feature.player.RoomMediaSessionBinding
import com.watch.app.feature.player.BindPipVideoGeometry
import com.watch.app.feature.player.PipHelper
import com.watch.app.feature.player.findPipActivity
import com.watch.app.feature.player.pipSourceBounds
import com.watch.app.feature.player.SubtitleCue
import com.watch.app.feature.player.SubtitleParser
import com.watch.app.feature.player.SubtitleSearchDialog
import com.watch.app.feature.player.SubtitleSearchRepository
import com.watch.app.feature.player.DownloadedSubtitle
import com.watch.app.feature.player.DownloadedSubtitleSave
import com.watch.app.feature.player.AudioTrackOption
import com.watch.app.feature.player.PlaybackAudioTrackControl
import com.watch.app.feature.player.hasManualAudioSelection
import com.watch.app.feature.player.playbackAudioTracks
import com.watch.app.feature.player.selectPlaybackAudioTrack
import com.watch.app.feature.player.PlaybackAudioOnly
import com.watch.app.feature.player.PlaybackAudioOnlyTrackControl
import com.watch.app.feature.player.PlaybackAutomaticAudioFallback
import com.watch.app.feature.player.AutomaticAudioFallbackControl
import com.watch.app.feature.player.PlaybackNetworkQualityMonitor
import com.watch.app.feature.player.applyPlaybackHeightLimit
import com.watch.app.feature.player.automaticPlaybackMaxHeight
import com.watch.app.feature.player.readBoundedSubtitle
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull

private data class LocalPrivateSubtitles(val name: String, val cues: List<SubtitleCue>)

private suspend fun readPrivateSubtitles(context: Context, uri: Uri): LocalPrivateSubtitles = withContext(Dispatchers.IO) {
    val name = context.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { cursor ->
        if (cursor.moveToFirst()) cursor.getString(0) else null
    } ?: uri.lastPathSegment.orEmpty()
    val bytes = context.contentResolver.openInputStream(uri)?.use { readBoundedSubtitle(it) }
        ?: error("Unable to read the subtitle file.")
    val cues = SubtitleParser.parseToCues(name, bytes.toString(Charsets.UTF_8))
    require(cues.isNotEmpty()) { "No subtitle cues were found." }
    LocalPrivateSubtitles(name, cues)
}

@OptIn(UnstableApi::class)
@Composable
fun PrivateMediaPlayerScreen(
    assetId: String,
    title: String,
    initialPositionMs: Long,
    accountId: String,
    http: WatchHttpClient,
    repository: MediaLibraryRepository,
    onBack: () -> Unit,
    onPipEligibleChanged: (Boolean) -> Unit = {},
    onEnterPip: (Int, Int) -> Unit = { _, _ -> },
    isPipMode: Boolean = false,
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val player = remember(assetId, http) { createPrivateMediaPlayer(context, http, assetId) }
    var error by remember(assetId) { mutableStateOf<String?>(null) }
    var videoSize by remember(player) { mutableStateOf(player.videoSize) }
    var playerReady by remember(player) { mutableStateOf(player.playbackState == Player.STATE_READY) }
    val audioOnlyPlayback = remember(player) { PlaybackAudioOnly(player) { playback ->
        error = "Audio-only playback stalled. Switching back to video."
        playback.suppressAccountPreference()
        playback.exit()
    } }
    val audioOnly by audioOnlyPlayback.state.collectAsState()
    val pipActivity = context.findPipActivity()
    val pipEligible = pipActivity != null && PipHelper.isSupported(pipActivity) && playerReady &&
        videoSize.width > 0 && videoSize.height > 0 && !audioOnly.active
    val updatePipEligibility by rememberUpdatedState(onPipEligibleChanged)
    BindPipVideoGeometry(player, pipEligible)
    LaunchedEffect(pipEligible) { updatePipEligibility(pipEligible) }
    DisposableEffect(Unit) { onDispose { updatePipEligibility(false) } }
    val history = remember(assetId, accountId, repository) { PrivatePlaybackHistoryRecorder(repository, accountId, assetId, title) }
    val source = rememberPrivateLibraryPlaybackAvailability(assetId, repository)
    var usingHls by remember(assetId) { mutableStateOf(false) }
    var hasLoadedSource by remember(assetId) { mutableStateOf(false) }
    val renditions = source.renditions
    var quality by remember(assetId) { mutableStateOf<Int?>(null) }
    var qualityOverridden by remember(assetId) { mutableStateOf(false) }
    var accountQualityMode by remember(assetId) { mutableStateOf("auto") }
    var networkQualityCap by remember(assetId) { mutableStateOf<Int?>(null) }
    var audioTracks by remember(assetId) { mutableStateOf<List<AudioTrackOption>>(emptyList()) }
    var manualAudioSelection by remember(assetId) { mutableStateOf(false) }
    var subtitles by remember(assetId) { mutableStateOf<LocalPrivateSubtitles?>(null) }
    var subtitlesEnabled by remember(assetId) { mutableStateOf(true) }
    var showSubtitleSearch by remember(assetId) { mutableStateOf(false) }
    var downloadedSubtitle by remember(assetId) { mutableStateOf<DownloadedSubtitle?>(null) }
    val subtitleSearch = remember(http) { SubtitleSearchRepository(http) }
    var savedTracks by remember(assetId) { mutableStateOf<List<SharedSubtitleTrackItem>>(emptyList()) }
    var savedTrackId by remember(assetId) { mutableStateOf("") }
    var savedLoading by remember(assetId) { mutableStateOf(true) }
    var savedError by remember(assetId) { mutableStateOf<String?>(null) }
    var savedRevision by remember(assetId) { mutableLongStateOf(0L) }
    var position by remember(assetId) { mutableLongStateOf(0L) }
    var reload by remember(assetId) { mutableLongStateOf(0L) }
    val automaticAudio = remember(player, audioOnlyPlayback) {
        PlaybackAutomaticAudioFallback(
            selectAudio = {
                qualityOverridden = true
                quality = null
                audioOnlyPlayback.enter()
            },
            restoreVideo = {
                qualityOverridden = false
                quality = null
                audioOnlyPlayback.exit()
            },
        )
    }
    LaunchedEffect(automaticAudio, audioOnly, qualityOverridden, accountQualityMode) {
        automaticAudio.update(
            available = audioOnly.selectedId != null,
            accountAudioOnly = accountQualityMode == "audio-only",
            quality = if (!qualityOverridden) "account" else if (audioOnly.active) "audio-only" else "manual",
        )
    }

    val picker = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri != null) scope.launch {
            runCatching { readPrivateSubtitles(context, uri) }
                .onSuccess { downloadedSubtitle = null; savedTrackId = ""; subtitles = it; subtitlesEnabled = true; error = null }
                .onFailure { error = it.message ?: "Unable to load subtitles." }
        }
    }

    LaunchedEffect(assetId, repository, savedRevision) {
        savedLoading = true
        savedError = null
        try {
            savedTracks = repository.listSubtitles(assetId)
        } catch (cancelled: CancellationException) {
            throw cancelled
        } catch (_: Exception) {
            savedError = "Saved subtitles could not be loaded."
        } finally {
            savedLoading = false
        }
    }

    LaunchedEffect(assetId, savedTrackId, http) {
        if (savedTrackId.isEmpty()) return@LaunchedEffect
        val track = savedTracks.find { it.id == savedTrackId } ?: return@LaunchedEffect
        try {
            val cues = loadPrivateLibrarySubtitle(http, assetId, track.id)
            subtitles = LocalPrivateSubtitles(track.label, cues)
            subtitlesEnabled = true
            savedError = null
        } catch (cancelled: CancellationException) {
            throw cancelled
        } catch (_: Exception) {
            savedError = "The saved subtitle track could not be loaded."
            savedTrackId = ""
        }
    }

    fun setQuality(height: Int?) {
        automaticAudio.cancelForManualSelection()
        qualityOverridden = true
        quality = height
        if (audioOnlyPlayback.state.value.active) audioOnlyPlayback.exit()
    }

    fun useAccountQuality() {
        automaticAudio.cancelForManualSelection()
        if (!qualityOverridden) return
        qualityOverridden = false
        quality = null
        if (audioOnlyPlayback.state.value.active) audioOnlyPlayback.exit()
    }

    DisposableEffect(context, player) {
        val monitor = PlaybackNetworkQualityMonitor(context, automaticAudio::updateBandwidth) { networkQualityCap = it }
        monitor.start()
        onDispose { monitor.close() }
    }

    LaunchedEffect(player, quality, qualityOverridden, accountQualityMode, networkQualityCap) {
        val mode = if (qualityOverridden) "auto" else accountQualityMode
        applyPlaybackHeightLimit(player, quality ?: automaticPlaybackMaxHeight(mode, networkQualityCap))
        audioOnlyPlayback.applyAccountPreference(!qualityOverridden && accountQualityMode == "audio-only")
    }

    fun loadSource(base: String, hls: Boolean, start: Long, play: Boolean) {
        if (automaticAudio.resetSource()) {
            qualityOverridden = false
            quality = null
        }
        audioOnlyPlayback.reset()
        usingHls = hls
        selectPlaybackAudioTrack(player, null)
        audioTracks = emptyList()
        manualAudioSelection = false
        val item = MediaItem.Builder()
            .setUri(if (hls) "$base/hls/master.m3u8" else "$base/playback")
            .apply { if (hls) setMimeType(MimeTypes.APPLICATION_M3U8) }
            .build()
        player.setMediaItem(item, start.coerceIn(0L, 604_800_000L))
        player.prepare()
        player.playWhenReady = play
        hasLoadedSource = true
    }

    DisposableEffect(player, history) {
        val listener = object : Player.Listener {
            override fun onTimelineChanged(timeline: androidx.media3.common.Timeline, reason: Int) {
                audioOnlyPlayback.refresh()
                audioOnlyPlayback.applyAccountPreference(!qualityOverridden && accountQualityMode == "audio-only")
            }

            override fun onPlaybackStateChanged(playbackState: Int) {
                playerReady = playbackState == Player.STATE_READY
                if (playbackState == Player.STATE_READY) {
                    audioOnlyPlayback.onReady()
                    error = null
                }
            }

            override fun onVideoSizeChanged(size: androidx.media3.common.VideoSize) {
                videoSize = size
            }

            override fun onTracksChanged(tracks: Tracks) {
                audioOnlyPlayback.refresh()
                audioOnlyPlayback.applyAccountPreference(!qualityOverridden && accountQualityMode == "audio-only")
                audioTracks = playbackAudioTracks(player.currentTracks)
                manualAudioSelection = hasManualAudioSelection(player)
            }

            override fun onTrackSelectionParametersChanged(parameters: TrackSelectionParameters) {
                manualAudioSelection = hasManualAudioSelection(player)
            }

            override fun onPlayerError(exception: PlaybackException) {
                if (audioOnlyPlayback.state.value.active) {
                    error = "Audio-only playback failed. Switching back to video."
                    audioOnlyPlayback.suppressAccountPreference()
                    audioOnlyPlayback.exit()
                } else if (usingHls) {
                    error = if (source.originalPlayable) "Adaptive playback failed. Switching to the original video."
                        else "Adaptive playback failed. The original format is unavailable for playback."
                    source.disableHls()
                } else {
                    error = "Unable to play this video. Try again."
                }
            }

            override fun onIsPlayingChanged(isPlaying: Boolean) {
                if (!isPlaying && player.duration > 0 && player.currentPosition > 0) {
                    history.record(player.currentPosition, player.duration, force = true)
                }
            }
        }
        player.addListener(listener)
        val binding = RoomMediaSessionBinding.attach(player, onPlay = { player.play() }, onPause = { player.pause() }, onSeek = { player.seekTo(it) })
        RoomMediaSessionBinding.start(context, binding)
        onDispose {
            player.removeListener(listener)
            automaticAudio.failed()
            audioOnlyPlayback.reset()
            history.record(player.currentPosition, player.duration, force = true, closing = true)
            RoomMediaSessionBinding.detach(context, binding)
            player.release()
        }
    }

    LaunchedEffect(assetId, http) {
        val settings = withTimeoutOrNull(4_000L) { runCatching { http.get<AccountSettingsResponse>("/auth/settings") }.getOrNull() }
        accountQualityMode = settings?.settings?.dataSaverMode ?: "auto"
    }

    val selectedSource = when {
        source.useHls -> 1
        source.originalPlayable -> 2
        else -> 0
    }
    LaunchedEffect(player, selectedSource, reload) {
        if (selectedSource == 0) return@LaunchedEffect
        try {
            val base = http.url("/media-library/${assetId.lowercase()}")
            val start = if (hasLoadedSource) player.currentPosition else initialPositionMs
            val play = if (hasLoadedSource) player.playWhenReady else true
            loadSource(base, selectedSource == 1, start, play)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            error = e.message ?: "Unable to load this video."
        }
    }

    LaunchedEffect(player, history) {
        while (true) {
            position = player.currentPosition.coerceAtLeast(0L)
            if (player.isPlaying) history.record(position, player.duration)
            delay(if (subtitles != null && subtitlesEnabled) 200L else 1_000L)
        }
    }

    val scrollState = rememberScrollState()
    val screenModifier = if (isPipMode) Modifier.fillMaxSize()
        else Modifier.fillMaxSize().verticalScroll(scrollState).padding(16.dp)
    Column(
        screenModifier,
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        if (!isPipMode) {
            TextButton(onClick = onBack) { Text("Back to library") }
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                Text(title, Modifier.weight(1f), style = MaterialTheme.typography.titleLarge)
                if (pipEligible) {
                    IconButton(onClick = {
                        onEnterPip((videoSize.width * videoSize.pixelWidthHeightRatio).toInt().coerceAtLeast(1), videoSize.height)
                    }) {
                        WatchIcon(WatchIcons.PictureInPicture, "Picture-in-Picture", size = 20.dp)
                    }
                }
            }
            Text(when {
            source.useHls -> "Playback quality adapts to your connection."
            source.originalPlayable -> "Playing the original upload."
            source.processing == PrivateProcessingState.ACTIVE -> "Preparing playback versions for this video."
            source.processing == PrivateProcessingState.CHECKING -> "Checking playback availability…"
            else -> "No playable version is available. Check video processing in your library."
            }, style = MaterialTheme.typography.bodySmall)
        }
        val videoModifier = if (isPipMode) Modifier.fillMaxSize() else Modifier.fillMaxWidth().aspectRatio(16f / 9f)
        Box(videoModifier.background(Color.Black).pipSourceBounds(pipEligible && !isPipMode)) {
            AndroidView(
                factory = { ctx -> PlayerView(ctx).apply { this.player = player; useController = true } },
                update = {
                    if (it.player !== player) it.player = player
                    it.useController = !isPipMode
                    if (isPipMode) it.hideController()
                    it.videoSurfaceView?.visibility = if (audioOnly.active) View.INVISIBLE else View.VISIBLE
                },
                modifier = Modifier.fillMaxSize(),
            )
            val cue = if (subtitlesEnabled) SubtitleParser.activeTextAt(subtitles?.cues.orEmpty(), position) else null
            if (!cue.isNullOrBlank()) {
                Text(
                    cue,
                    modifier = Modifier.align(Alignment.BottomCenter).padding(start = 12.dp, end = 12.dp, bottom = 42.dp)
                        .background(Color.Black.copy(alpha = 0.8f)).padding(horizontal = 8.dp, vertical = 3.dp),
                    color = Color.White,
                    textAlign = TextAlign.Center,
                )
            }
        }
        if (!isPipMode) {
        if (error != null) {
            WatchBanner(message = error!!, isError = true)
        }
        if (source.hlsDisabled || error != null || (!source.useHls && !source.originalPlayable && source.processing != PrivateProcessingState.CHECKING)) {
            TextButton(onClick = {
                error = null
                source.retry()
                reload += 1
            }) { Text(if (source.hlsDisabled) "Retry adaptive playback" else "Retry playback") }
        }
        if (usingHls && source.useHls) {
            Text("Playback quality", style = MaterialTheme.typography.titleSmall)
            Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                FilterChip(selected = !qualityOverridden && !audioOnly.active, onClick = { useAccountQuality() }, label = { Text("Account") })
                FilterChip(selected = qualityOverridden && quality == null && !audioOnly.active, onClick = { setQuality(null) }, label = { Text("Auto") })
                renditions.forEach { height ->
                    FilterChip(selected = quality == height && !audioOnly.active, onClick = { setQuality(height) }, label = { Text("${height}p") })
                }
                if (audioOnly.selectedId != null) {
                    FilterChip(selected = audioOnly.active, onClick = {
                        automaticAudio.cancelForManualSelection()
                        qualityOverridden = true
                        audioOnlyPlayback.enter()
                    }, label = { Text("Audio only") })
                }
            }
            if (audioOnly.selectedId != null) AutomaticAudioFallbackControl(automaticAudio)
        }
        if (audioOnly.active) PlaybackAudioOnlyTrackControl(audioOnly, audioOnlyPlayback::select)
        else PlaybackAudioTrackControl(audioTracks, manualAudioSelection) { option -> selectPlaybackAudioTrack(player, option) }
        Text("Subtitles", style = MaterialTheme.typography.titleSmall)
        downloadedSubtitle?.let { selected ->
            DownloadedSubtitleSave(selected, "library") { subtitle ->
                repository.createSubtitle(assetId, subtitle.language, subtitle.language.uppercase(), subtitle.content)
                savedRevision += 1
            }
        }
        PrivateLibrarySubtitlePicker(savedTracks, savedTrackId, savedLoading) { id ->
            if (id != savedTrackId) {
                downloadedSubtitle = null
                subtitles = null
                savedTrackId = id
                savedError = null
            }
        }
        savedError?.let { message ->
            WatchBanner(message = message, isError = true)
            TextButton(onClick = { savedRevision += 1L }) { Text("Retry saved subtitles") }
        }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            TextButton(onClick = { picker.launch(arrayOf("*/*")) }) { Text("Choose .srt or .vtt") }
            TextButton(onClick = { showSubtitleSearch = true }) { Text("Find subtitles") }
            if (subtitles != null) {
                TextButton(onClick = { subtitlesEnabled = !subtitlesEnabled }) { Text(if (subtitlesEnabled) "Turn off" else "Turn on") }
            }
        }
        subtitles?.let { Text(it.name, style = MaterialTheme.typography.bodySmall) }
        }
    }
    if (showSubtitleSearch) {
        SubtitleSearchDialog(
            repository = subtitleSearch,
            initialQuery = title,
            onLoaded = { subtitle ->
                downloadedSubtitle = subtitle
                savedTrackId = ""
                subtitles = LocalPrivateSubtitles(subtitle.name, subtitle.cues)
                subtitlesEnabled = true
                error = null
            },
            onDismiss = { showSubtitleSearch = false },
        )
    }
}

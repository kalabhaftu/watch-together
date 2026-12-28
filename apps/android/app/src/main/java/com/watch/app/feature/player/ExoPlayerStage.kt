package com.watch.app.feature.player

import com.watch.app.core.design.WatchColors

import android.view.ViewGroup
import android.view.View
import android.widget.FrameLayout
import androidx.annotation.OptIn
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.media3.common.util.UnstableApi
import androidx.media3.ui.PlayerView
import com.watch.app.core.design.WatchBanner
import com.watch.app.core.design.WatchIcon
import com.watch.app.core.design.WatchIcons
import com.watch.app.core.design.WatchPrimaryButton
import com.watch.app.core.design.WatchSecondaryButton
import com.watch.app.core.design.WatchTokens
import com.watch.app.core.contracts.readLocalFileName
import com.watch.app.core.contracts.readMagnetSource
import kotlinx.coroutines.launch

@OptIn(UnstableApi::class)
@Composable
fun ExoPlayerStage(
    controller: RoomPlaybackController,
    isOwner: Boolean,
    canControlPlayback: Boolean,
    youTubeControlsMode: String,
    onYouTubeControlsChanged: () -> Unit,
    isPipMode: Boolean,
    onEnterPip: () -> Unit,
    onToggleFullscreen: () -> Unit,
    onChooseLocalFile: (Boolean) -> Unit,
    onSearchYouTube: (String) -> Unit,
    onAddMedia: (() -> Unit)? = null,
    onInvite: (() -> Unit)? = null,
    modifier: Modifier = Modifier,
) {
    val stageVisible = LocalRoomPlayerVisible.current
    val scope = rememberCoroutineScope()
    val state by controller.state.collectAsState()
    var showSettings by remember { mutableStateOf(false) }

    BindPipVideoGeometry(controller.exoPlayer, state.userLoadedCurrentSource && state.youTubeVideoId == null && state.embeddedUrl == null)

    val snap = state.snapshot
    var touchSeekBusy by remember(snap?.source) { mutableStateOf(false) }

    Column(modifier = modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .then(when {
                    isPipMode -> Modifier.fillMaxSize()
                    snap == null || state.locallyUnloaded -> Modifier.heightIn(min = 235.dp)
                    else -> Modifier.aspectRatio(16f / 9f)
                })
                .pipSourceBounds(!isPipMode && state.userLoadedCurrentSource && state.youTubeVideoId == null && state.embeddedUrl == null)
                .clip(RoundedCornerShape(if (isPipMode) 0.dp else 12.dp))
                .background(Color(0xFF050505)),
            contentAlignment = Alignment.Center,
        ) {
            when {
                snap == null || state.locallyUnloaded -> {
                    RoomEmptyPlayer(
                        isOwner = isOwner,
                        locallyUnloaded = state.locallyUnloaded,
                        onResume = controller::resumeSourceOnDevice,
                        onChooseFile = { onChooseLocalFile(false) },
                        onAddMedia = onAddMedia,
                        onInvite = onInvite,
                        onSearchYouTube = onSearchYouTube,
                        onLoadUrl = { url, title ->
                            val response = controller.sendLoadUrlCommand(url, title)
                            controller.playChosenMedia(response)
                        },
                    )
                }
                state.embeddedUrl != null -> {
                    androidx.compose.runtime.key(state.embeddedUrl) {
                        RoomEmbeddedPlayer(state.embeddedUrl!!, Modifier.fillMaxSize())
                    }
                }
                state.youTubeVideoId != null -> {
                    YouTubePlayerStage(
                        videoId = state.youTubeVideoId!!,
                        eligibility = state.youTubeEligibility,
                        onRetryEligibility = controller::retryYouTubeEligibility,
                        snapshot = snap,
                        serverOffsetMs = state.serverOffsetMs,
                        canControlPlayback = canControlPlayback,
                        nativeControls = youTubeControlsMode != "watch",
                        outputVolume = state.outputVolume(),
                        onPlay = { scope.launch { controller.sendPlayPause(true) } },
                        onPause = { scope.launch { controller.sendPlayPause(false) } },
                        onSeek = { pos -> scope.launch { controller.sendSeek(pos) } },
                        onProgress = { position, duration -> controller.updateYouTubeProgress(snap.source.url?.let { RoomPlaybackController.extractYouTubeVideoId(it) }.orEmpty(), position, duration) },
                        onAvailableRates = controller::updateYouTubeRates,
                        onBuffering = controller::updateYouTubeBuffering,
                        onEnded = { duration -> if (isOwner) controller.onPlaybackEnded(snap.revision, duration) },
                    )
                }
                !isOwner && !state.userLoadedCurrentSource && snap.source.kind == "local-file" && snap.streamSessionId != null -> {
                    HostPlaybackStreamStage(controller.hostStream, snap)
                }
                !state.userLoadedCurrentSource && snap.source.url?.let(::readMagnetSource) != null -> {
                    TorrentPlaybackControls(controller)
                }
                !state.userLoadedCurrentSource -> {
                    Column(
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(10.dp),
                        modifier = Modifier.padding(20.dp),
                    ) {
                        WatchIcon(WatchIcons.PlayCircle, null, size = 36.dp, tint = WatchTokens.colorTextPrimary)
                        Text(if (state.isLocalFileSource) snap.source.fileName?.let { com.watch.app.core.contracts.readLocalFileName(it) } ?: snap.title else snap.title,
                            fontWeight = FontWeight.SemiBold, maxLines = 2, overflow = TextOverflow.Ellipsis)
                        if (state.isLocalFileSource) {
                            WatchPrimaryButton(
                                text = "Select matching local file",
                                onClick = { onChooseLocalFile(false) },
                            )
                        } else {
                            WatchPrimaryButton(
                                text = "Load video on this device",
                                onClick = { controller.loadCurrentSourceOnDevice() },
                            )
                        }
                    }
                }
                else -> {
                    AndroidView(
                        factory = { ctx ->
                            PlayerView(ctx).apply {
                                useController = false
                                layoutParams = FrameLayout.LayoutParams(
                                    ViewGroup.LayoutParams.MATCH_PARENT,
                                    ViewGroup.LayoutParams.MATCH_PARENT,
                                )
                                player = controller.exoPlayer
                            }
                        },
                        update = { view ->
                            if (view.player !== controller.exoPlayer) view.player = controller.exoPlayer
                            view.visibility = if (stageVisible) View.VISIBLE else View.INVISIBLE
                            view.videoSurfaceView?.visibility = if (!stageVisible || state.videoQuality == "audio-only") View.INVISIBLE else View.VISIBLE
                        },
                        modifier = Modifier.fillMaxSize(),
                    )

                    if (state.subtitlesVisible) {
                        val activeCue = SubtitleParser.activeTextAt(state.subtitleCues, state.positionMs)
                        if (!activeCue.isNullOrBlank()) {
                            val fontSize = when (state.subtitleSize) {
                                SubtitleTextSize.SMALL -> 13.sp
                                SubtitleTextSize.MEDIUM -> 16.sp
                                SubtitleTextSize.LARGE -> 20.sp
                            }
                            val bg = if (state.subtitleAppearance == SubtitleAppearance.HIGH_CONTRAST) {
                                Color.Black
                            } else {
                                Color.Black.copy(alpha = 0.72f)
                            }
                            Surface(
                                color = bg,
                                shape = RoundedCornerShape(4.dp),
                                modifier = Modifier
                                    .align(Alignment.BottomCenter)
                                    .padding(horizontal = 16.dp, vertical = 14.dp),
                            ) {
                                Text(
                                    text = activeCue,
                                    color = Color.White,
                                    fontSize = fontSize,
                                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
                                )
                            }
                        }
                    }
                }
            }

            if (!isPipMode && snap != null && state.userLoadedCurrentSource && state.youTubeVideoId == null &&
                state.embeddedUrl == null && state.isSeekable && canControlPlayback && state.videoQuality != "audio-only") {
                RoomVideoTouchSeek(
                    sourceKey = snap.source,
                    enabled = !touchSeekBusy,
                    position = { controller.exoPlayer.currentPosition },
                    duration = { controller.exoPlayer.duration },
                    onSeek = { position ->
                        if (!touchSeekBusy) {
                            touchSeekBusy = true
                            scope.launch {
                                try {
                                    controller.sendSeek(position)
                                } finally {
                                    touchSeekBusy = false
                                }
                            }
                        }
                    },
                )
            }

            if (!isPipMode && snap != null && state.embeddedUrl == null) {
                if (state.userLoadedCurrentSource) {
                    Row(
                        modifier = Modifier.align(Alignment.TopEnd).padding(8.dp),
                        horizontalArrangement = Arrangement.spacedBy(4.dp),
                    ) {
                        IconButton(onClick = onEnterPip) {
                            WatchIcon(WatchIcons.PictureInPicture, "Picture-in-Picture", size = 18.dp)
                        }
                        IconButton(onClick = { controller.unloadSourceOnDevice() }) {
                            WatchIcon(WatchIcons.Cancel01, "Unload player", size = 18.dp)
                        }
                        if (state.youTubeVideoId != null) {
                            IconButton(onClick = { showSettings = true }) {
                                WatchIcon(WatchIcons.Settings01, "Player settings", size = 18.dp)
                            }
                        }
                    }
                }
            }
        }

        if (!isPipMode && snap != null) {
            Row(
                modifier = Modifier.fillMaxWidth().padding(horizontal = 4.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
            ) {
                Text(
                    text = if (state.isLocalFileSource) {
                        snap.source.fileName?.let(::readLocalFileName) ?: snap.title
                    } else snap.title,
                    style = MaterialTheme.typography.titleSmall,
                    fontWeight = FontWeight.SemiBold,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f),
                )
                if (state.youTubeVideoId != null) {
                    IconButton(onClick = { showSettings = true }) {
                        WatchIcon(WatchIcons.Settings01, "Player settings", size = 18.dp)
                    }
                }
                if (isOwner && snap.source.kind == "local-file" && state.userLoadedCurrentSource &&
                    state.matchedLocalFileDigest == snap.source.fingerprint?.digestHex) {
                    IconButton(onClick = { showSettings = true }) {
                        WatchIcon(WatchIcons.ScreenShare, "Host stream settings", size = 18.dp)
                    }
                }
                if (state.embeddedUrl == null) {
                    WatchSecondaryButton(text = "Catch up", onClick = { controller.catchUpOnThisDevice() })
                }
            }
        }

        if (!isPipMode && !isOwner && snap?.source?.kind == "local-file" &&
            !state.userLoadedCurrentSource && !state.locallyUnloaded) {
            PeerPlaybackControls(controller, hosting = false)
        }

        val relayState by controller.hlsPublisher.state.collectAsState()
        if (!isPipMode && isOwner && relayState.publishing) {
            HlsRelayControls(controller)
        }

        if (!isPipMode && state.userLoadedCurrentSource && snap?.source?.kind == "url" && state.youTubeVideoId == null) {
            if (state.embeddedUrl != null) {
                Text("Embedded player · Room synchronization is unavailable", style = MaterialTheme.typography.bodySmall,
                    color = WatchColors.textSecondary)
                WatchSecondaryButton("Unload player", { controller.unloadSourceOnDevice() })
            } else if (canEmbedRoomSource(state.resolvedUrl)) {
                WatchSecondaryButton("Try embedded player", { controller.useEmbeddedPlayer() })
            }
        }

        if (!isPipMode && state.error != null) {
            WatchBanner(message = state.error!!, isError = true)
            if (state.playbackFailed) {
                WatchSecondaryButton(text = "Retry playback", onClick = controller::loadCurrentSourceOnDevice)
            }
        }

        if (!isPipMode && !isOwner && snap?.source?.kind == "local-file" && snap.streamSessionId != null && !state.locallyUnloaded) {
            HostStreamSelectionControls(controller, snap, state.userLoadedCurrentSource) { onChooseLocalFile(false) }
        }

        if (!isPipMode && snap != null && state.userLoadedCurrentSource && state.embeddedUrl == null &&
            (state.youTubeVideoId == null || youTubeControlsMode != "youtube")) {
            PlayerControlsBar(
                state = state,
                canControl = canControlPlayback,
                onPlayPause = { scope.launch { controller.sendPlayPause(!snap.isPlaying) } },
                onSeek = { pos -> scope.launch { controller.sendSeek(pos) } },
                onRateChange = { rate -> scope.launch { controller.sendRate(rate) } },
                onToggleMute = {
                    if (state.muted || state.localVolume <= 0f) {
                        controller.setVolume(state.localVolume.takeIf { it > 0f } ?: 1f, false)
                    } else {
                        controller.setVolume(state.localVolume, true)
                    }
                },
                onVolumeChange = { v -> controller.setVolume(v, v <= 0f) },
                onOpenSettings = { showSettings = true },
                onToggleFullscreen = onToggleFullscreen,
            )
            if (canControlPlayback && state.isSeekable && state.youTubeVideoId == null && state.videoQuality != "audio-only") {
                Text(
                    "Double-tap either side to seek 5 seconds, or swipe horizontally to seek.",
                    style = MaterialTheme.typography.bodySmall,
                    color = WatchColors.textSecondary,
                )
            }
        }
    }

    if (showSettings) {
        PlayerSettingsSheet(
            controller = controller,
            canControl = canControlPlayback,
            isOwner = isOwner,
            youTubeControlsMode = youTubeControlsMode,
            onYouTubeControlsChanged = onYouTubeControlsChanged,
            onChooseAnotherLocalFile = { onChooseLocalFile(true) },
            onDismiss = { showSettings = false },
        )
    }
}

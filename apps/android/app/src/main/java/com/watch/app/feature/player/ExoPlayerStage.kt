package com.watch.app.feature.player

import com.watch.app.core.design.WatchColors

import android.net.Uri
import android.view.ViewGroup
import android.widget.FrameLayout
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.annotation.OptIn
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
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
import androidx.compose.ui.platform.LocalContext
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
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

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
    modifier: Modifier = Modifier,
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val state by controller.state.collectAsState()
    var showSettings by remember { mutableStateOf(false) }
    var replacingLocalFile by remember { mutableStateOf(false) }

    val localVideoPicker = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri: Uri? ->
        if (uri == null) {
            replacingLocalFile = false
            return@rememberLauncherForActivityResult
        }
        scope.launch {
            try {
                val fp = withContext(Dispatchers.IO) {
                    LocalFileFingerprinter.compute(context.contentResolver, uri)
                }
                if (isOwner && (replacingLocalFile || state.snapshot?.source?.kind != "local-file")) {
                    controller.loadLocalFileAsOwner(fp.uri, fp.displayName, fp.digestHex)
                } else if (state.snapshot?.source?.kind == "local-file") {
                    controller.attachMatchedLocalFile(fp.uri, fp.displayName, fp.digestHex)
                }
            } catch (e: Exception) {
                controller.reportFileSelectionError(e.message ?: "Could not open this video.")
            } finally {
                replacingLocalFile = false
            }
        }
    }

    val snap = state.snapshot

    Column(modifier = modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .then(if (isPipMode) Modifier.fillMaxSize() else Modifier.aspectRatio(16f / 9f))
                .pipSourceBounds(!isPipMode && state.userLoadedCurrentSource && state.youTubeVideoId == null)
                .clip(RoundedCornerShape(if (isPipMode) 0.dp else 12.dp))
                .background(Color(0xFF050505)),
            contentAlignment = Alignment.Center,
        ) {
            when {
                snap == null -> {
                    Column(
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(8.dp),
                        modifier = Modifier.padding(16.dp),
                    ) {
                        WatchIcon(WatchIcons.WatchMark, null, size = 32.dp, tint = WatchColors.textSecondary)
                        Text("No video loaded", fontWeight = FontWeight.Medium)
                        Text(
                            if (isOwner) "Load a video link, YouTube video, or local file below."
                            else "Waiting for the host to start playback.",
                            style = MaterialTheme.typography.bodySmall,
                            color = WatchColors.textMuted,
                        )
                        if (isOwner) {
                            WatchSecondaryButton(text = "Choose local video", onClick = { localVideoPicker.launch(arrayOf("video/*")) })
                        }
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
                        outputVolume = if (state.muted) 0f else state.localVolume *
                            (if (state.voiceDuckingEnabled && state.remoteSpeakingActive) 0.35f else 1f),
                        onPlay = { scope.launch { controller.sendPlayPause(true) } },
                        onPause = { scope.launch { controller.sendPlayPause(false) } },
                        onSeek = { pos -> scope.launch { controller.sendSeek(pos) } },
                        onProgress = { position, duration -> controller.updateYouTubeProgress(snap.source.url?.let { RoomPlaybackController.extractYouTubeVideoId(it) }.orEmpty(), position, duration) },
                    )
                }
                !state.userLoadedCurrentSource && snap.source.kind == "local-file" && snap.streamSessionId != null -> {
                    HostPlaybackStreamStage(controller.hostStream, snap) {
                        localVideoPicker.launch(arrayOf("video/*"))
                    }
                }
                !state.userLoadedCurrentSource -> {
                    Column(
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(10.dp),
                        modifier = Modifier.padding(20.dp),
                    ) {
                        WatchIcon(WatchIcons.PlayCircle, null, size = 36.dp, tint = WatchTokens.colorTextPrimary)
                        Text(snap.title, fontWeight = FontWeight.SemiBold, maxLines = 2, overflow = TextOverflow.Ellipsis)
                        if (state.isLocalFileSource) {
                            WatchPrimaryButton(
                                text = "Select matching local file",
                                onClick = { localVideoPicker.launch(arrayOf("video/*")) },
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

            if (!isPipMode && snap != null) {
                Surface(
                    shape = RoundedCornerShape(999.dp),
                    color = Color(0xC2080808),
                    border = BorderStroke(1.dp, Color.White.copy(alpha = 0.14f)),
                    modifier = Modifier.align(Alignment.TopStart).padding(10.dp),
                ) {
                    Text(
                        text = state.driftStatus,
                        style = MaterialTheme.typography.labelSmall,
                        color = WatchTokens.colorTextPrimary,
                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
                    )
                }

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
                    text = snap.title,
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
                WatchSecondaryButton(
                    text = "Catch up",
                    onClick = { controller.catchUpOnThisDevice() },
                )
            }
        }

        if (!isPipMode && state.error != null) {
            WatchBanner(message = state.error!!, isError = true)
        }

        if (!isPipMode && isOwner && snap?.source?.kind == "local-file" && state.userLoadedCurrentSource &&
            state.matchedLocalFileDigest == snap.source.fingerprint?.digestHex) {
            LocalFileStreamControls(controller) {
                replacingLocalFile = true
                localVideoPicker.launch(arrayOf("video/*"))
            }
        }

        if (!isPipMode && snap != null && state.userLoadedCurrentSource &&
            (state.youTubeVideoId == null || youTubeControlsMode != "youtube")) {
            PlayerControlsBar(
                state = state,
                canControl = canControlPlayback,
                onPlayPause = { scope.launch { controller.sendPlayPause(!snap.isPlaying) } },
                onSeek = { pos -> scope.launch { controller.sendSeek(pos) } },
                onToggleMute = { controller.setVolume(state.localVolume, !state.muted) },
                onVolumeChange = { v -> controller.setVolume(v, v <= 0f) },
                onOpenSettings = { showSettings = true },
                onToggleFullscreen = onToggleFullscreen,
            )
        }
    }

    if (showSettings) {
        PlayerSettingsSheet(
            controller = controller,
            canControl = canControlPlayback,
            isOwner = isOwner,
            youTubeControlsMode = youTubeControlsMode,
            onYouTubeControlsChanged = onYouTubeControlsChanged,
            onDismiss = { showSettings = false },
        )
    }
}

package com.watch.app.feature.rooms

import com.watch.app.core.design.WatchColors

import android.view.ViewGroup
import android.widget.FrameLayout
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
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableLongStateOf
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
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.media3.common.MediaItem
import androidx.media3.common.PlaybackParameters
import androidx.media3.common.Player
import androidx.media3.common.util.UnstableApi
import androidx.media3.datasource.okhttp.OkHttpDataSource
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory
import androidx.media3.ui.PlayerView
import com.watch.app.core.contracts.GuestRoomViewResponse
import com.watch.app.core.contracts.YouTubeEligibilityResponse
import com.watch.app.core.design.WatchBanner
import com.watch.app.core.design.WatchIcon
import com.watch.app.core.design.WatchIcons
import com.watch.app.core.design.WatchPrimaryButton
import com.watch.app.core.design.WatchSecondaryButton
import com.watch.app.core.design.WatchSurfaceCard
import com.watch.app.core.design.WatchTokens
import com.watch.app.core.network.ApiException
import com.watch.app.core.network.WatchHttpClient
import com.watch.app.feature.auth.AuthRepository
import com.watch.app.feature.player.PlaybackSyncClock
import com.watch.app.feature.player.RoomEmbeddedPlayer
import com.watch.app.feature.player.canEmbedRoomSource
import com.watch.app.feature.player.isKnownRoomEmbed
import com.watch.app.feature.player.YouTubePlayerStage
import com.watch.app.feature.tours.ProductTourHost
import com.watch.app.feature.tours.TourKind
import com.watch.app.feature.tours.TourTarget
import com.watch.app.feature.tours.tourTarget
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlin.math.abs

@Composable
fun GuestRoomScreen(
    roomId: String,
    authRepository: AuthRepository,
    httpClient: WatchHttpClient,
    onBackToLanding: () -> Unit,
    onPromotedToRoom: (String) -> Unit,
    onOpenLogin: () -> Unit,
) {
    var tourReplay by remember(roomId) { mutableIntStateOf(0) }
    ProductTourHost(
        kind = TourKind.GUEST_ROOM,
        accountId = "guest-device",
        roomId = roomId,
        replayRequest = tourReplay,
    ) {
        GuestRoomContent(roomId, authRepository, httpClient, onBackToLanding, onPromotedToRoom, onOpenLogin) {
            tourReplay++
        }
    }
}

@OptIn(UnstableApi::class)
@Composable
private fun GuestRoomContent(
    roomId: String,
    authRepository: AuthRepository,
    httpClient: WatchHttpClient,
    onBackToLanding: () -> Unit,
    onPromotedToRoom: (String) -> Unit,
    onOpenLogin: () -> Unit,
    onReplayTour: () -> Unit,
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val playbackRepository = remember(httpClient) { GuestPlaybackRepository(httpClient) }
    val coverRepository = remember(httpClient) { RoomCoverRepository(httpClient) }
    var guestView by remember(roomId) { mutableStateOf<GuestRoomViewResponse?>(null) }
    var serverOffsetMs by remember(roomId) { mutableLongStateOf(0L) }
    var approvedUrl by remember(roomId) { mutableStateOf<String?>(null) }
    var manualEmbeddedUrl by remember(roomId) { mutableStateOf<String?>(null) }
    var ytEligibility by remember(roomId, guestView?.youTubeVideoId) { mutableStateOf<YouTubeEligibilityResponse?>(null) }
    var eligibilityRetry by remember(roomId) { mutableStateOf(0) }
    var failure by remember(roomId) { mutableStateOf<String?>(null) }
    var controlError by remember(roomId) { mutableStateOf<String?>(null) }
    var controlBusy by remember(roomId) { mutableStateOf(false) }
    var mediaDuration by remember(roomId) { mutableLongStateOf(0L) }
    var showPromoteDialog by remember { mutableStateOf(false) }
    var promoting by remember { mutableStateOf(false) }

    val exoPlayer = remember(roomId) {
        val factory = OkHttpDataSource.Factory(httpClient.mediaOkHttp)
        ExoPlayer.Builder(context.applicationContext)
            .setMediaSourceFactory(DefaultMediaSourceFactory(context.applicationContext).setDataSourceFactory(factory))
            .build()
    }

    fun sendControl(intent: GuestPlaybackIntent) {
        val current = guestView ?: return
        val snapshot = current.playback ?: return
        if (!current.canControlPlayback || controlBusy) return
        controlBusy = true
        controlError = null
        scope.launch {
            try {
                val response = playbackRepository.send(roomId, snapshot.revision, intent)
                val latest = guestView
                val next = response.playback
                if (latest != null && next != null && next.revision >= (latest.playback?.revision ?: 0)) {
                    serverOffsetMs = PlaybackSyncClock.parseServerOffsetMs(response.serverTime)
                    guestView = latest.copy(playback = next)
                }
            } catch (e: kotlinx.coroutines.CancellationException) {
                throw e
            } catch (e: Exception) {
                controlError = e.message ?: "Could not update room playback."
            } finally {
                controlBusy = false
            }
        }
    }

    DisposableEffect(roomId) {
        onDispose { exoPlayer.release() }
    }

    LaunchedEffect(roomId) {
        while (isActive) {
            try {
                val res = authRepository.loadGuestRoom(roomId)
                serverOffsetMs = PlaybackSyncClock.parseServerOffsetMs(res.serverTime)
                val effective = if ((guestView?.playback?.revision ?: 0) > (res.playback?.revision ?: 0) && res.playback != null) {
                    res.copy(playback = guestView?.playback, youTubeVideoId = guestView?.youTubeVideoId)
                } else res
                if (guestView?.playback?.source != effective.playback?.source) {
                    approvedUrl = null
                    manualEmbeddedUrl = null
                    mediaDuration = 0L
                    exoPlayer.stop()
                    exoPlayer.clearMediaItems()
                }
                guestView = effective
                failure = null
                val snap = effective.playback
                val url = if (snap?.source?.kind == "url") snap.source.url else null
                if (snap != null && url != null && approvedUrl == url && effective.youTubeVideoId == null &&
                    !isKnownRoomEmbed(url) && manualEmbeddedUrl != url) {
                    if (exoPlayer.playbackState != Player.STATE_IDLE) {
                        mediaDuration = exoPlayer.duration.takeIf { it > 0 && exoPlayer.isCurrentMediaItemSeekable && !exoPlayer.isCurrentMediaItemLive } ?: 0L
                        val target = PlaybackSyncClock.expectedPositionMs(snap, serverOffsetMs)
                        if (abs(target - exoPlayer.currentPosition) > 1_250L) {
                            exoPlayer.seekTo(target)
                        }
                        exoPlayer.playbackParameters = PlaybackParameters(snap.playbackRate.toFloat())
                        exoPlayer.playWhenReady = snap.isPlaying
                    }
                }
            } catch (e: ApiException) {
                failure = if (e.status in setOf(401, 403)) {
                    guestView = null
                    approvedUrl = null
                    manualEmbeddedUrl = null
                    mediaDuration = 0L
                    exoPlayer.stop()
                    exoPlayer.clearMediaItems()
                    "Your guest access expired. Ask the host for a new invite."
                } else {
                    e.message
                }
                if (e.status in setOf(401, 403)) break
            }
            delay(2_500L)
        }
    }

    LaunchedEffect(roomId, guestView?.youTubeVideoId, eligibilityRetry) {
        ytEligibility = null
        val videoId = guestView?.youTubeVideoId ?: return@LaunchedEffect
        ytEligibility = try {
            httpClient.get<YouTubeEligibilityResponse>("/room-guest/$roomId/youtube/$videoId")
        } catch (e: kotlinx.coroutines.CancellationException) {
            throw e
        } catch (_: Exception) {
            YouTubeEligibilityResponse(status = "unavailable", reason = "request-failed")
        }
    }

    Scaffold(containerColor = WatchTokens.colorBackground) { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .verticalScroll(rememberScrollState())
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                IconButton(onClick = onBackToLanding) {
                    WatchIcon(WatchIcons.ArrowLeft01, "Back")
                }
                guestView?.room?.coverRevision?.let { revision ->
                    RoomCoverThumbnail(coverRepository, roomId, revision, guest = true)
                }
                Text(
                    guestView?.room?.name ?: "Watch room",
                    style = MaterialTheme.typography.titleLarge,
                    modifier = Modifier.weight(1f),
                )
                Text("Guest", style = MaterialTheme.typography.labelMedium, color = WatchTokens.colorAccent)
            }

            if (failure != null) {
                WatchBanner(message = failure!!, isError = true)
            }

            val view = guestView
            val snap = view?.playback
            val url = if (snap?.source?.kind == "url") snap.source.url else null

            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .then(if (guestView != null) Modifier.tourTarget(TourTarget.GUEST_STAGE) else Modifier)
                    .aspectRatio(16f / 9f)
                    .clip(RoundedCornerShape(12.dp))
                    .background(Color(0xFF050505)),
                contentAlignment = Alignment.Center,
            ) {
                when {
                    view == null -> Text("Connecting to room…", color = WatchColors.textSecondary)
                    snap != null && view.youTubeVideoId != null -> {
                        val ytId = view.youTubeVideoId
                        YouTubePlayerStage(
                            videoId = ytId,
                            eligibility = ytEligibility,
                            onRetryEligibility = { eligibilityRetry++ },
                            snapshot = snap,
                            serverOffsetMs = serverOffsetMs,
                            canControlPlayback = view.canControlPlayback,
                            nativeControls = view.canControlPlayback,
                            outputVolume = 1f,
                            onPlay = { sendControl(GuestPlaybackIntent.Play) },
                            onPause = { sendControl(GuestPlaybackIntent.Pause) },
                            onSeek = { sendControl(GuestPlaybackIntent.Seek(it)) },
                            onProgress = { _, duration -> if (guestView?.youTubeVideoId == ytId) mediaDuration = duration.coerceAtLeast(0) },
                        )
                    }
                    snap != null && url != null && approvedUrl == url &&
                        (isKnownRoomEmbed(url) || manualEmbeddedUrl == url) -> {
                        androidx.compose.runtime.key(url) {
                            RoomEmbeddedPlayer(url, Modifier.fillMaxSize())
                        }
                    }
                    snap != null && url != null && approvedUrl == url -> {
                        AndroidView(
                            factory = { ctx ->
                                PlayerView(ctx).apply {
                                    useController = false
                                    layoutParams = FrameLayout.LayoutParams(
                                        ViewGroup.LayoutParams.MATCH_PARENT,
                                        ViewGroup.LayoutParams.MATCH_PARENT,
                                    )
                                    player = exoPlayer
                                }
                            },
                            modifier = Modifier.fillMaxSize(),
                        )
                    }
                    snap != null && url != null -> {
                        Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(10.dp)) {
                            Text(snap.title, fontWeight = FontWeight.SemiBold)
                            WatchPrimaryButton(
                                text = "Watch video",
                                leadingIcon = WatchIcons.Play,
                                onClick = {
                                    approvedUrl = url
                                    if (!isKnownRoomEmbed(url)) {
                                        exoPlayer.setMediaItem(MediaItem.fromUri(url))
                                        exoPlayer.prepare()
                                        exoPlayer.playWhenReady = snap.isPlaying
                                    }
                                },
                            )
                        }
                    }
                    else -> {
                        Text(
                            text = if (view.sourceUnavailable) {
                                "This source is available to signed-in room members."
                            } else {
                                "Waiting for the host to choose a video."
                            },
                            color = WatchColors.textSecondary,
                            modifier = Modifier.padding(16.dp),
                        )
                    }
                }
            }

            if (url != null && approvedUrl == url && (isKnownRoomEmbed(url) || manualEmbeddedUrl == url)) {
                Text("Embedded player · Room synchronization is unavailable", style = MaterialTheme.typography.bodySmall,
                    color = WatchColors.textSecondary)
            } else if (url != null && approvedUrl == url && canEmbedRoomSource(url)) {
                WatchSecondaryButton("Try embedded player", {
                    exoPlayer.stop()
                    exoPlayer.clearMediaItems()
                    manualEmbeddedUrl = url
                })
            }
            if (view?.canControlPlayback == true && snap != null &&
                (view.youTubeVideoId != null && ytEligibility?.status == "allowed" ||
                    url != null && approvedUrl == url && !isKnownRoomEmbed(url) && manualEmbeddedUrl != url)) {
                GuestPlaybackControls(snap, serverOffsetMs, mediaDuration, controlBusy, ::sendControl)
            }
            controlError?.let { WatchBanner(it, isError = true) }

            WatchSurfaceCard(modifier = Modifier.tourTarget(TourTarget.GUEST_ACCOUNT)) {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text("Chat, calls, and screen sharing", style = MaterialTheme.typography.titleMedium)
                    Text(
                        "Continue with a temporary guest account or sign in to use full room features.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = WatchColors.textSecondary,
                    )
                    WatchSecondaryButton(
                        text = "Use room features",
                        leadingIcon = WatchIcons.Message01,
                        onClick = { showPromoteDialog = true },
                        modifier = Modifier.fillMaxWidth(),
                    )
                    WatchSecondaryButton(
                        text = "Room guide",
                        onClick = onReplayTour,
                        modifier = Modifier.fillMaxWidth(),
                    )
                }
            }
        }
    }

    if (showPromoteDialog) {
        AlertDialog(
            onDismissRequest = { showPromoteDialog = false },
            containerColor = WatchTokens.colorSurface,
            title = { Text("Join room with an account") },
            text = {
                Text("Promote your invite seat to a temporary guest account, or sign in to an existing account.")
            },
            confirmButton = {
                WatchPrimaryButton(
                    text = if (promoting) "Joining…" else "Continue as guest account",
                    busy = promoting,
                    onClick = {
                        scope.launch {
                            promoting = true
                            runCatching {
                                authRepository.startGuestAccount()
                                authRepository.promoteGuestSeat(roomId)
                            }.onSuccess { room ->
                                showPromoteDialog = false
                                onPromotedToRoom(room.id)
                            }.onFailure {
                                failure = it.message ?: "Could not promote guest seat."
                                showPromoteDialog = false
                            }
                            promoting = false
                        }
                    },
                )
            },
            dismissButton = {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    TextButton(onClick = { showPromoteDialog = false; onOpenLogin() }) {
                        Text("Sign in")
                    }
                    TextButton(onClick = { showPromoteDialog = false }) {
                        Text("Cancel")
                    }
                }
            },
        )
    }
}

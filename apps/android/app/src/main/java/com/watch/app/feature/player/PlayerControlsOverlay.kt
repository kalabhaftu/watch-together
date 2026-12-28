package com.watch.app.feature.player

import com.watch.app.core.design.WatchColors

import android.net.Uri
import android.provider.OpenableColumns
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import com.watch.app.core.design.WatchBanner
import com.watch.app.core.design.WatchIcon
import com.watch.app.core.design.WatchIcons
import com.watch.app.core.design.WatchSecondaryButton
import com.watch.app.core.design.WatchTokens
import kotlinx.coroutines.launch

@Composable
fun PlayerControlsBar(
    state: PlayerUiState,
    canControl: Boolean,
    onPlayPause: () -> Unit,
    onSeek: (Long) -> Unit,
    onRateChange: (Double) -> Unit,
    onToggleMute: () -> Unit,
    onVolumeChange: (Float) -> Unit,
    onOpenSettings: () -> Unit,
    onToggleFullscreen: () -> Unit,
) {
    val dur = state.durationMs.coerceAtLeast(1L)
    var dragging by remember { mutableStateOf(false) }
    var dragFraction by remember { mutableFloatStateOf(0f) }
    val shownPos = if (dragging) (dragFraction * dur).toLong() else state.positionMs

    Column(
        modifier = Modifier
            .fillMaxWidth()
            .background(WatchTokens.colorElevated, RoundedCornerShape(WatchTokens.radiusLarge))
            .padding(horizontal = 12.dp, vertical = 6.dp),
    ) {
        if (state.durationMs > 0L && !state.isLive) Slider(
            value = if (dragging) dragFraction else (state.positionMs.toFloat() / dur.toFloat()).coerceIn(0f, 1f),
            onValueChange = {
                if (canControl) {
                    dragging = true
                    dragFraction = it
                }
            },
            onValueChangeFinished = {
                if (canControl && dragging) {
                    dragging = false
                    onSeek((dragFraction * dur).toLong())
                }
            },
            enabled = canControl && state.durationMs > 0L,
            colors = SliderDefaults.colors(
                thumbColor = WatchTokens.colorAction,
                activeTrackColor = WatchTokens.colorAction,
                inactiveTrackColor = WatchTokens.colorBorder,
            ),
        )

        BoxWithConstraints(Modifier.fillMaxWidth()) {
            val compact = maxWidth < 380.dp
            val showRate = maxWidth >= 290.dp
            Column {
                if (compact) {
                    Text(
                        playbackTimeLabel(state, shownPos),
                        style = MaterialTheme.typography.bodySmall,
                        color = WatchColors.textSecondary,
                    )
                }
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(2.dp),
                ) {
                    IconButton(onClick = onPlayPause, enabled = canControl) {
                        WatchIcon(
                            icon = if (state.snapshot?.isPlaying == true) WatchIcons.Pause else WatchIcons.Play,
                            contentDescription = if (state.snapshot?.isPlaying == true) "Pause" else "Play",
                        )
                    }
                    if (!compact) {
                        Text(
                            text = playbackTimeLabel(state, shownPos),
                            style = MaterialTheme.typography.bodySmall,
                            color = WatchColors.textSecondary,
                            modifier = Modifier.weight(1f),
                        )
                    } else {
                        androidx.compose.foundation.layout.Spacer(Modifier.weight(1f))
                    }
                    PlayerVolumeControl(state, onToggleMute, onVolumeChange)
                    if (showRate) PlaybackRateSelector(state, canControl, onRateChange)
                    IconButton(onClick = onOpenSettings) {
                        WatchIcon(WatchIcons.Settings01, "Player settings", size = 18.dp)
                    }
                    IconButton(onClick = onToggleFullscreen) {
                        WatchIcon(WatchIcons.Maximize01, "Fullscreen", size = 18.dp)
                    }
                }
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun PlayerSettingsSheet(
    controller: RoomPlaybackController,
    canControl: Boolean,
    isOwner: Boolean,
    youTubeControlsMode: String,
    onYouTubeControlsChanged: () -> Unit,
    onChooseAnotherLocalFile: () -> Unit,
    onDismiss: () -> Unit,
) {
    val scope = rememberCoroutineScope()
    val state by controller.state.collectAsState()

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
        containerColor = WatchTokens.colorSurface,
        contentColor = WatchTokens.colorTextPrimary,
    ) {
        Column(
            modifier = Modifier.fillMaxWidth().verticalScroll(rememberScrollState())
                .padding(horizontal = 20.dp, vertical = 12.dp).padding(bottom = 24.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            Text("Player settings", style = MaterialTheme.typography.headlineMedium)

            if (state.userLoadedCurrentSource && state.youTubeVideoId == null && state.embeddedUrl == null) {
                NativePlaybackInfoPanel(state.nativeInfo)
            }

            if (state.youTubeVideoId != null) {
                YouTubeControlsPreference(controller, youTubeControlsMode, onYouTubeControlsChanged)
            }

            if (canControl) {
                Text("Playback speed", style = MaterialTheme.typography.titleSmall)
                PlaybackRateSelector(state, true) { rate -> scope.launch { controller.sendRate(rate) } }
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Text("Loop video")
                    Switch(
                        checked = state.snapshot?.loop == true,
                        onCheckedChange = { loop -> scope.launch { controller.sendLoop(loop) } },
                    )
                }
            }

            if (state.youTubeVideoId == null) {
                Text("Playback quality", style = MaterialTheme.typography.titleSmall)
                val qualityOptions = listOf("account" to "Account default", "auto" to "Auto", "1080" to "1080p",
                    "720" to "720p", "480" to "480p", "360" to "360p", "240" to "240p", "144" to "144p") +
                    if (state.audioOnlyAvailable) listOf("audio-only" to "Audio only") else emptyList()
                PlayerOptionSelector("Playback quality", state.videoQuality,
                    qualityOptions.firstOrNull { it.first == state.videoQuality }?.second ?: "Auto", qualityOptions,
                    onSelect = { controller.selectVideoQuality(it) })
                if (state.audioOnlyAvailable) AutomaticAudioFallbackControl(controller.automaticAudio)
            }

            val audioOnly by controller.audioOnly.state.collectAsState()
            if (audioOnly.active) PlaybackAudioOnlyTrackControl(audioOnly, controller.audioOnly::select)
            else PlaybackAudioTrackControl(state.audioTracks, state.manualAudioSelection, controller::selectAudioTrack)

            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                Text("Duck playback during voice calls")
                Switch(
                    checked = state.voiceDuckingEnabled,
                    onCheckedChange = { controller.setVoiceDucking(it) },
                )
            }

            SubtitleSettingsPanel(controller, state, isOwner)
            val snapshot = state.snapshot
            if (isOwner && snapshot?.source?.kind == "local-file" && state.userLoadedCurrentSource &&
                state.matchedLocalFileDigest == snapshot.source.fingerprint?.digestHex) {
                LocalFileStreamControls(controller) {
                    onDismiss()
                    onChooseAnotherLocalFile()
                }
            }
            val itemId = snapshot?.currentQueueItemId
            if (isOwner && itemId != null && controller.subtitles.sourcePath(snapshot)?.startsWith("/room-queue-subtitles/") == true) {
                QueueSubtitleManager(controller.queueSubtitles, controller.subtitleSearch, itemId, snapshot.title.orEmpty())
            }
        }
    }
}

private fun formatClock(ms: Long): String {
    val totalSecs = (ms / 1000L).coerceAtLeast(0L)
    val h = totalSecs / 3600L
    val m = (totalSecs % 3600L) / 60L
    val s = totalSecs % 60L
    return if (h > 0) "%d:%02d:%02d".format(h, m, s) else "%d:%02d".format(m, s)
}

private fun playbackTimeLabel(state: PlayerUiState, position: Long): String = when {
    state.isLive -> "Live"
    state.durationMs <= 0L -> "Duration unavailable"
    else -> "${formatClock(position)} / ${formatClock(state.durationMs)}"
}

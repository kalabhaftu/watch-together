package com.watch.app.feature.player

import android.net.Uri
import android.provider.OpenableColumns
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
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
        Slider(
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
            Text(
                text = "${formatClock(shownPos)} / ${formatClock(state.durationMs)}",
                style = MaterialTheme.typography.bodySmall,
                color = WatchTokens.colorTextSecondary,
                modifier = Modifier.weight(1f),
            )
            IconButton(onClick = onToggleMute) {
                WatchIcon(
                    icon = if (state.muted || state.localVolume <= 0.01f) WatchIcons.VolumeMute else WatchIcons.VolumeHigh,
                    contentDescription = if (state.muted) "Unmute" else "Mute",
                    size = 18.dp,
                )
            }
            IconButton(onClick = onOpenSettings) {
                WatchIcon(WatchIcons.Settings01, "Player settings", size = 18.dp)
            }
            IconButton(onClick = onToggleFullscreen) {
                WatchIcon(WatchIcons.Maximize01, "Fullscreen", size = 18.dp)
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun PlayerSettingsSheet(
    controller: RoomPlaybackController,
    canControl: Boolean,
    onDismiss: () -> Unit,
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val state by controller.state.collectAsState()
    var subtitleError by remember { mutableStateOf<String?>(null) }

    val subtitlePicker = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri: Uri? ->
        if (uri == null) return@rememberLauncherForActivityResult
        try {
            var fileName = "subtitles.vtt"
            context.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { c ->
                if (c.moveToFirst()) fileName = c.getString(0) ?: fileName
            }
            val bytes = context.contentResolver.openInputStream(uri)?.use { it.readBytes() } ?: error("Could not read subtitle file.")
            if (bytes.size > SubtitleParser.MAX_SUBTITLE_BYTES) {
                subtitleError = "Subtitle file exceeds 5 MiB limit."
                return@rememberLauncherForActivityResult
            }
            val cues = SubtitleParser.parseToCues(fileName, bytes.toString(Charsets.UTF_8))
            controller.setLocalSubtitles(fileName, cues)
            subtitleError = null
        } catch (e: Exception) {
            subtitleError = e.message ?: "Invalid subtitle file."
        }
    }

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
        containerColor = WatchTokens.colorSurface,
        contentColor = WatchTokens.colorTextPrimary,
    ) {
        Column(
            modifier = Modifier.fillMaxWidth().padding(horizontal = 20.dp, vertical = 12.dp).padding(bottom = 24.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            Text("Player settings", style = MaterialTheme.typography.headlineMedium)

            if (canControl) {
                Text("Playback speed", style = MaterialTheme.typography.titleSmall)
                Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    listOf(0.5, 1.0, 1.25, 1.5, 2.0).forEach { rate ->
                        FilterChip(
                            selected = state.snapshot?.playbackRate == rate,
                            onClick = { scope.launch { controller.sendRate(rate) } },
                            label = { Text("${rate}x") },
                        )
                    }
                }
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Text("Loop video")
                    Switch(
                        checked = state.snapshot?.loop == true,
                        onCheckedChange = { loop -> scope.launch { controller.sendLoop(loop) } },
                    )
                }
            }

            Text("Video quality cap", style = MaterialTheme.typography.titleSmall)
            Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                listOf(null to "Auto", 1080 to "1080p", 720 to "720p", 480 to "480p", 240 to "240p").forEach { (cap, label) ->
                    FilterChip(
                        selected = false,
                        onClick = { controller.selectMaxVideoHeight(cap) },
                        label = { Text(label) },
                    )
                }
            }

            if (state.audioTracks.isNotEmpty()) {
                Text("Audio track", style = MaterialTheme.typography.titleSmall)
                Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    state.audioTracks.forEach { track ->
                        FilterChip(
                            selected = track.selected,
                            onClick = { controller.selectAudioTrack(track.groupIndex) },
                            label = { Text(track.label) },
                        )
                    }
                }
            }

            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                Text("Duck playback during voice calls")
                Switch(
                    checked = state.voiceDuckingEnabled,
                    onCheckedChange = { controller.setVoiceDucking(it) },
                )
            }

            Text("Local subtitles (.srt / .vtt)", style = MaterialTheme.typography.titleSmall)
            if (subtitleError != null) WatchBanner(message = subtitleError!!, isError = true)
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                WatchSecondaryButton(
                    text = state.subtitleFileName ?: "Choose subtitle file",
                    onClick = { subtitlePicker.launch(arrayOf("*/*")) },
                )
                if (state.subtitleCues.isNotEmpty()) {
                    FilterChip(
                        selected = state.subtitlesVisible,
                        onClick = {
                            controller.updateSubtitlePreferences(!state.subtitlesVisible, state.subtitleSize, state.subtitleAppearance)
                        },
                        label = { Text(if (state.subtitlesVisible) "Visible" else "Hidden") },
                    )
                }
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

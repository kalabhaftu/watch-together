package com.watch.app.feature.player

import android.provider.OpenableColumns
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import com.watch.app.core.contracts.MediaSubtitleTrack
import com.watch.app.core.design.WatchBanner
import com.watch.app.core.design.WatchSecondaryButton
import com.watch.app.core.design.WatchTextField
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

@Composable
internal fun SubtitleSettingsPanel(controller: RoomPlaybackController, state: PlayerUiState, isOwner: Boolean) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val path = if (state.youTubeVideoId == null) controller.subtitles.sourcePath(state.snapshot) else null
    val revision by controller.queueSubtitles.revision.collectAsState()
    var tracks by remember(path) { mutableStateOf<List<MediaSubtitleTrack>>(emptyList()) }
    var error by remember(path) { mutableStateOf<String?>(null) }
    var url by remember(path) { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var showSearch by remember(path, state.snapshot?.title) { mutableStateOf(false) }
    var downloaded by remember(path, state.snapshot?.title) { mutableStateOf<DownloadedSubtitle?>(null) }
    val queueItemId = state.snapshot?.currentQueueItemId
    LaunchedEffect(path, revision) {
        if (path != null) {
            runCatching { controller.subtitles.list(path) }
                .onSuccess { tracks = it; controller.clearMissingSharedSubtitles(it.map { track -> track.id }.toSet()) }
                .onFailure { error = it.message ?: "Shared subtitles are unavailable." }
        }
    }
    val picker = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri != null) scope.launch {
            busy = true
            runCatching {
                withContext(Dispatchers.IO) {
                    val resolver = context.contentResolver
                    var name = "subtitles.vtt"
                    resolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use {
                        if (it.moveToFirst()) name = it.getString(0) ?: name
                    }
                    val bytes = resolver.openInputStream(uri)?.use { readBoundedSubtitle(it) } ?: error("Could not read subtitle file.")
                    name to SubtitleParser.parseToCues(name, bytes.toString(Charsets.UTF_8))
                }
            }.onSuccess { (name, cues) -> downloaded = null; controller.setLocalSubtitles(name, cues); error = null }
                .onFailure { error = it.message ?: "Invalid subtitle file." }
            busy = false
        }
    }
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text("Subtitles", style = MaterialTheme.typography.titleSmall)
        error?.let { WatchBanner(message = it, isError = true) }
        WatchSecondaryButton(text = "Find subtitles", onClick = { showSearch = true })
        val selectedDownload = downloaded
        if (isOwner && selectedDownload != null && queueItemId != null && path?.startsWith("/room-queue-subtitles/") == true) {
            DownloadedSubtitleSave(selectedDownload, "room queue") { subtitle ->
                controller.queueSubtitles.add(queueItemId, subtitle.language, subtitle.language.uppercase(), subtitle.content)
            }
        }
        WatchSecondaryButton(text = "Choose SRT or VTT file", enabled = !busy, onClick = { picker.launch(arrayOf("*/*")) })
        WatchTextField(value = url, onValueChange = { url = it }, label = "HTTPS subtitle URL", singleLine = true)
        WatchSecondaryButton(text = "Load subtitle URL", enabled = !busy && url.isNotBlank(), onClick = {
            scope.launch {
                busy = true
                runCatching { SubtitleUrlLoader.load(url) }
                    .onSuccess { (name, cues) -> downloaded = null; controller.setLocalSubtitles(name, cues); error = null; url = "" }
                    .onFailure { error = it.message ?: "Could not load subtitles." }
                busy = false
            }
        })
        if (tracks.isNotEmpty()) {
            Text("Shared subtitles", style = MaterialTheme.typography.titleSmall)
            tracks.forEach { track ->
                WatchSecondaryButton(text = track.label, enabled = !busy, onClick = {
                    if (path != null) scope.launch {
                        busy = true
                        runCatching { controller.subtitles.load(path, track.id) }
                            .onSuccess { downloaded = null; controller.setSharedSubtitles(track.id, track.label, it); error = null }
                            .onFailure { error = it.message ?: "Could not load shared subtitles." }
                        busy = false
                    }
                })
            }
        }
        if (state.subtitleCues.isNotEmpty()) {
            Text(state.subtitleFileName.orEmpty(), style = MaterialTheme.typography.bodySmall)
            Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                FilterChip(selected = state.subtitlesVisible, onClick = {
                    controller.updateSubtitlePreferences(!state.subtitlesVisible, state.subtitleSize, state.subtitleAppearance)
                }, label = { Text(if (state.subtitlesVisible) "Visible" else "Hidden") })
                SubtitleTextSize.entries.forEach { size ->
                    FilterChip(selected = state.subtitleSize == size, onClick = {
                        controller.updateSubtitlePreferences(state.subtitlesVisible, size, state.subtitleAppearance)
                    }, label = { Text(size.name.lowercase().replaceFirstChar { it.uppercase() }) })
                }
                SubtitleAppearance.entries.forEach { appearance ->
                    FilterChip(selected = state.subtitleAppearance == appearance, onClick = {
                        controller.updateSubtitlePreferences(state.subtitlesVisible, state.subtitleSize, appearance)
                    }, label = { Text(if (appearance == SubtitleAppearance.STANDARD) "Standard" else "High contrast") })
                }
            }
        }
    }
    if (showSearch) {
        SubtitleSearchDialog(
            repository = controller.subtitleSearch,
            initialQuery = state.snapshot?.title.orEmpty(),
            onLoaded = { subtitle ->
                downloaded = subtitle
                controller.setLocalSubtitles(subtitle.name, subtitle.cues)
                error = null
            },
            onDismiss = { showSearch = false },
        )
    }
}

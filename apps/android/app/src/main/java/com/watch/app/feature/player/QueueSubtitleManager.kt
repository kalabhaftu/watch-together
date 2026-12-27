package com.watch.app.feature.player

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import com.watch.app.core.contracts.MediaSubtitleTrack
import com.watch.app.core.design.WatchBanner
import com.watch.app.core.design.WatchPrimaryButton
import com.watch.app.core.design.WatchSecondaryButton
import com.watch.app.core.design.WatchTextField
import kotlinx.coroutines.launch

/** Render only for the room owner and an active URL queue item. The API enforces ownership. */
@Composable
internal fun QueueSubtitleManager(
    repository: QueueSubtitleManagerRepository, search: SubtitleSearchRepository, itemId: String, title: String,
) {
    key(itemId) { QueueSubtitleManagerForItem(repository, search, itemId, title) }
}

@Composable
private fun QueueSubtitleManagerForItem(
    repository: QueueSubtitleManagerRepository, search: SubtitleSearchRepository, itemId: String, title: String,
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var expanded by remember { mutableStateOf(false) }
    var showSearch by remember { mutableStateOf(false) }
    var loaded by remember { mutableStateOf(false) }
    var busy by remember { mutableStateOf(false) }
    var tracks by remember { mutableStateOf<List<MediaSubtitleTrack>>(emptyList()) }
    var file by remember { mutableStateOf<SharedSubtitleFile.Selected?>(null) }
    var language by remember { mutableStateOf("en") }
    var label by remember { mutableStateOf("") }
    var labelEdited by remember { mutableStateOf(false) }
    var confirmId by remember { mutableStateOf<String?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    var notice by remember { mutableStateOf<String?>(null) }

    fun refresh() {
        if (busy) return
        busy = true
        error = null
        scope.launch {
            try {
                tracks = repository.list(itemId)
                loaded = true
            } catch (e: Exception) {
                error = QueueSubtitleManagerRepository.message(e)
            } finally { busy = false }
        }
    }

    val picker = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri != null && !busy) {
            busy = true
            error = null
            notice = null
            file = null
            scope.launch {
                try {
                    val selected = SharedSubtitleFile.read(context, uri)
                    file = selected
                    if (!labelEdited) label = selected.name.substringBeforeLast('.').filter { it.code >= 32 && it.code != 127 }.trim().take(64)
                } catch (e: Exception) {
                    error = QueueSubtitleManagerRepository.message(e)
                } finally { busy = false }
            }
        }
    }

    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        WatchSecondaryButton(text = if (expanded) "Hide subtitles" else "Manage subtitles", onClick = {
            expanded = !expanded
            if (expanded && !loaded) refresh()
        })
        if (expanded) {
            Text("Save up to 8 tracks, one per language. SRT or VTT files may be up to 5 MiB and must convert to plain-text WebVTT under 512 KiB.",
                style = MaterialTheme.typography.bodySmall)
            if (loaded && tracks.isEmpty()) Text("No subtitles saved for this item.")
            tracks.forEach { track ->
                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text("${track.label} · ${track.language} · ${(track.sizeBytes + 1023) / 1024} KiB")
                    if (confirmId == track.id) {
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            WatchSecondaryButton(text = "Confirm removal", enabled = !busy, onClick = {
                                if (!busy) {
                                    busy = true
                                    error = null
                                    notice = null
                                    scope.launch {
                                        try {
                                            repository.remove(itemId, track.id)
                                            tracks = tracks.filterNot { it.id == track.id }
                                            confirmId = null
                                            notice = "Subtitle removed."
                                        } catch (e: Exception) { error = QueueSubtitleManagerRepository.message(e) }
                                        finally { busy = false }
                                    }
                                }
                            })
                            WatchSecondaryButton(text = "Cancel", enabled = !busy, onClick = { confirmId = null })
                        }
                    } else WatchSecondaryButton(text = "Remove", enabled = !busy, onClick = { confirmId = track.id })
                }
            }
            WatchSecondaryButton(text = "Find subtitles", enabled = !busy && loaded && tracks.size < SharedSubtitleFile.MAX_TRACKS,
                onClick = { showSearch = true })
            WatchSecondaryButton(text = "Choose SRT or VTT", enabled = !busy && tracks.size < SharedSubtitleFile.MAX_TRACKS,
                onClick = { picker.launch(arrayOf("*/*")) })
            file?.let { Text("Selected file: ${it.name}", style = MaterialTheme.typography.bodySmall) }
            WatchTextField(value = language, onValueChange = { language = it.take(35) }, label = "Language code", enabled = !busy)
            WatchTextField(value = label, onValueChange = { labelEdited = true; label = it.take(64) }, label = "Track label", enabled = !busy)
            WatchPrimaryButton(text = "Save subtitle", busy = busy, enabled = loaded && file != null &&
                language.isNotBlank() && label.isNotBlank() && tracks.size < SharedSubtitleFile.MAX_TRACKS, onClick = {
                val selected = file
                if (!busy && selected != null) {
                    busy = true
                    error = null
                    notice = null
                    scope.launch {
                        try {
                            val track = repository.add(itemId, language, label, selected.content)
                            tracks = tracks.filterNot { it.id == track.id } + track
                            file = null
                            label = ""
                            labelEdited = false
                            notice = "Subtitle saved."
                        } catch (e: Exception) { error = QueueSubtitleManagerRepository.message(e) }
                        finally { busy = false }
                    }
                }
            })
            if (tracks.size >= SharedSubtitleFile.MAX_TRACKS) Text("Remove a track before adding another.")
            WatchSecondaryButton(text = "Refresh subtitles", enabled = !busy, onClick = ::refresh)
            error?.let { WatchBanner(message = it, isError = true) }
            notice?.let { Text(it, style = MaterialTheme.typography.bodySmall) }
        }
    }
    if (showSearch) {
        SubtitleSearchDialog(
            repository = search,
            initialQuery = title,
            onImport = { item ->
                val track = repository.importSubtitle(itemId, item)
                tracks = tracks.filterNot { it.id == track.id } + track
                notice = "Subtitle saved."
                error = null
            },
            onDismiss = { showSearch = false },
        )
    }
}

package com.watch.app.feature.library

import com.watch.app.core.design.WatchColors

import android.net.Uri
import android.provider.OpenableColumns
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.watch.app.core.contracts.MediaAsset
import com.watch.app.core.design.WatchBanner
import com.watch.app.core.design.WatchIcon
import com.watch.app.core.design.WatchIcons
import com.watch.app.core.design.WatchPrimaryButton
import com.watch.app.core.design.WatchSecondaryButton
import com.watch.app.core.design.WatchSurfaceCard
import com.watch.app.core.design.WatchTextField
import com.watch.app.core.design.WatchTokens
import com.watch.app.core.network.ApiException
import com.watch.app.feature.player.SubtitleSearchDialog
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

@Composable
fun MediaSubtitlesDialog(
    asset: MediaAsset,
    repository: MediaLibraryRepository,
    onDismiss: () -> Unit,
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val eligible = asset.fileName.endsWith(".mp4", true) || asset.fileName.endsWith(".webm", true)

    var loading by remember(asset.id) { mutableStateOf(true) }
    var busy by remember(asset.id) { mutableStateOf(false) }
    var tracks by remember(asset.id) { mutableStateOf<List<SharedSubtitleTrackItem>>(emptyList()) }
    var language by remember { mutableStateOf("en") }
    var label by remember { mutableStateOf("English") }
    var selectedFileName by remember { mutableStateOf<String?>(null) }
    var convertedVtt by remember { mutableStateOf<String?>(null) }
    var message by remember(asset.id) { mutableStateOf<String?>(null) }
    var isError by remember(asset.id) { mutableStateOf(false) }
    var showSearch by remember(asset.id) { mutableStateOf(false) }
    val search = remember(repository) { repository.subtitleSearch() }

    fun load() {
        scope.launch {
            loading = true
            try {
                tracks = repository.listSubtitles(asset.id)
            } catch (e: ApiException) {
                message = e.message
                isError = true
            } finally {
                loading = false
            }
        }
    }

    LaunchedEffect(asset.id) {
        if (eligible) load() else loading = false
    }

    val pickerLauncher = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri: Uri? ->
        if (uri == null) return@rememberLauncherForActivityResult
        scope.launch {
            try {
                val (fileName, rawText) = withContext(Dispatchers.IO) {
                    val name = context.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { c ->
                        if (c.moveToFirst()) c.getString(0) else null
                    } ?: uri.lastPathSegment?.substringAfterLast('/') ?: "subtitles.vtt"
                    val bytes = context.contentResolver.openInputStream(uri)?.use { it.readBytes() }
                        ?: throw IllegalStateException("Unable to read subtitle file.")
                    if (bytes.size > 5 * 1024 * 1024) throw IllegalArgumentException("Subtitle file is too large.")
                    name to bytes.toString(Charsets.UTF_8)
                }
                convertedVtt = MediaUploadHelper.convertSubtitleToWebVtt(fileName, rawText)
                selectedFileName = fileName
                message = "Loaded $fileName as WebVTT."
                isError = false
            } catch (t: Throwable) {
                convertedVtt = null
                selectedFileName = null
                message = t.message ?: "Invalid subtitle file."
                isError = true
            }
        }
    }

    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = WatchTokens.colorSurface,
        title = { Text("Subtitles", maxLines = 1, overflow = TextOverflow.Ellipsis) },
        text = {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .heightIn(max = 420.dp)
                    .verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                if (message != null) WatchBanner(message = message!!, isError = isError)
                if (!eligible) {
                    Text(
                        "Shared subtitles are supported on MP4 and WebM library assets.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = WatchColors.textSecondary,
                    )
                } else if (loading) {
                    CircularProgressIndicator(color = WatchTokens.colorTextPrimary)
                } else {
                    if (tracks.isEmpty()) {
                        Text("No shared subtitles yet.", color = WatchColors.textSecondary)
                    } else {
                        tracks.forEach { track ->
                            WatchSurfaceCard {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                ) {
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text("${track.label} (${track.language})", fontWeight = FontWeight.Medium)
                                        Text(
                                            formatBytes(track.sizeBytes),
                                            style = MaterialTheme.typography.bodySmall,
                                            color = WatchColors.textMuted,
                                        )
                                    }
                                    IconButton(
                                        enabled = !busy,
                                        onClick = {
                                            scope.launch {
                                                busy = true
                                                try {
                                                    repository.deleteSubtitle(asset.id, track.id)
                                                    tracks = tracks.filterNot { it.id == track.id }
                                                    message = "Subtitle removed."
                                                    isError = false
                                                } catch (e: ApiException) {
                                                    message = e.message
                                                    isError = true
                                                } finally {
                                                    busy = false
                                                }
                                            }
                                        },
                                    ) {
                                        WatchIcon(WatchIcons.Delete02, "Remove subtitle", tint = WatchTokens.colorError)
                                    }
                                }
                            }
                        }
                    }

                    WatchSecondaryButton(
                        text = "Find subtitles",
                        enabled = !busy && tracks.size < 8,
                        onClick = { showSearch = true },
                    )
                    Text("Add .vtt or .srt track", style = MaterialTheme.typography.titleSmall)
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        WatchTextField(
                            value = language,
                            onValueChange = { language = it },
                            label = "Lang",
                            placeholder = "en",
                            modifier = Modifier.weight(0.38f),
                        )
                        WatchTextField(
                            value = label,
                            onValueChange = { label = it },
                            label = "Label",
                            placeholder = "English",
                            modifier = Modifier.weight(0.62f),
                        )
                    }
                    WatchSecondaryButton(
                        text = selectedFileName ?: "Choose .srt / .vtt file",
                        onClick = { pickerLauncher.launch(arrayOf("*/*")) },
                        modifier = Modifier.fillMaxWidth(),
                    )
                    WatchPrimaryButton(
                        text = "Upload subtitle",
                        busy = busy,
                        enabled = convertedVtt != null && language.isNotBlank() && label.isNotBlank(),
                        onClick = {
                            val vtt = convertedVtt ?: return@WatchPrimaryButton
                            scope.launch {
                                busy = true
                                try {
                                    val created = repository.createSubtitle(asset.id, language, label, vtt)
                                    tracks = listOf(created) + tracks
                                    convertedVtt = null
                                    selectedFileName = null
                                    message = "Subtitle added."
                                    isError = false
                                } catch (e: ApiException) {
                                    message = e.message
                                    isError = true
                                } finally {
                                    busy = false
                                }
                            }
                        },
                        modifier = Modifier.fillMaxWidth(),
                    )
                }
            }
        },
        confirmButton = {},
        dismissButton = {
            TextButton(onClick = onDismiss) { Text("Close", color = WatchColors.textSecondary) }
        },
    )
    if (showSearch) {
        SubtitleSearchDialog(
            repository = search,
            initialQuery = asset.fileName.substringBeforeLast('.'),
            onImport = { item ->
                val created = repository.importSubtitle(asset.id, item)
                tracks = listOf(created) + tracks.filterNot { it.id == created.id }
                message = "Subtitle added."
                isError = false
            },
            onDismiss = { showSearch = false },
        )
    }
}

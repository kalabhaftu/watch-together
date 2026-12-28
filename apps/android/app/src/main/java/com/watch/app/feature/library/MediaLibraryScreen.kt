package com.watch.app.feature.library

import com.watch.app.core.design.WatchColors

import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import com.watch.app.core.contracts.MediaAsset
import com.watch.app.core.contracts.MediaUploadSession
import com.watch.app.core.design.WatchBanner
import com.watch.app.core.design.WatchDangerButton
import com.watch.app.core.design.WatchEmptyState
import com.watch.app.core.design.WatchIcon
import com.watch.app.core.design.WatchIcons
import com.watch.app.core.design.WatchPrimaryButton
import com.watch.app.core.design.WatchSurfaceCard
import com.watch.app.core.design.WatchTextField
import com.watch.app.core.design.WatchTokens
import com.watch.app.core.network.ApiException
import com.watch.app.feature.shell.LocalWatchTabDataCache
import com.watch.app.feature.shell.TabDataKey
import kotlinx.coroutines.launch

private data class MediaLibrarySnapshot(
    val assets: List<MediaAsset>,
    val uploads: List<MediaUploadSession>,
    val baseApiOrigin: String?,
)
private val mediaLibraryCacheKey = TabDataKey<MediaLibrarySnapshot>()

@Composable
fun MediaLibraryScreen(
    accountId: String,
    repository: MediaLibraryRepository,
    onPlayAsset: (assetId: String, title: String, positionMs: Long) -> Unit,
    onSharedToRoom: ((roomId: String) -> Unit)? = null,
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()

    val cache = LocalWatchTabDataCache.current
    val cached = remember(cache) { cache.read(mediaLibraryCacheKey) }
    var hasSnapshot by remember { mutableStateOf(cached != null) }
    var loading by remember { mutableStateOf(cached == null) }
    var assets by remember { mutableStateOf(cached?.assets.orEmpty()) }
    var uploads by remember { mutableStateOf(cached?.uploads.orEmpty()) }
    var query by rememberSaveable { mutableStateOf("") }
    var banner by remember { mutableStateOf<String?>(null) }
    var bannerError by remember { mutableStateOf(false) }

    var uploading by remember { mutableStateOf(false) }
    var uploadLabel by remember { mutableStateOf<String?>(null) }
    var uploadCompletedParts by remember { mutableIntStateOf(0) }
    var uploadTotalParts by remember { mutableIntStateOf(0) }
    var resumeTarget by remember { mutableStateOf<MediaUploadSession?>(null) }

    var downloadingAssetId by remember { mutableStateOf<String?>(null) }
    var downloadProgress by remember { mutableStateOf<Pair<Long, Long>?>(null) }
    var baseApiOrigin by remember { mutableStateOf(cached?.baseApiOrigin) }

    var processingAsset by remember { mutableStateOf<MediaAsset?>(null) }
    var subtitlesAsset by remember { mutableStateOf<MediaAsset?>(null) }
    var shareAsset by remember { mutableStateOf<MediaAsset?>(null) }
    var confirmDeleteAsset by remember { mutableStateOf<MediaAsset?>(null) }
    var scheduleAsset by remember { mutableStateOf<MediaAsset?>(null) }

    fun refresh() {
        scope.launch {
            loading = !hasSnapshot
            try {
                val freshAssets = repository.listAssets()
                val freshUploads = repository.listUploads()
                val freshOrigin = repository.mediaLibraryUrl().removeSuffix("/media-library")
                assets = freshAssets
                uploads = freshUploads
                baseApiOrigin = freshOrigin
                hasSnapshot = true
                cache.write(mediaLibraryCacheKey, MediaLibrarySnapshot(assets, uploads, baseApiOrigin))
            } catch (e: ApiException) {
                if (e.status == 401 || e.status == 403) {
                    cache.remove(mediaLibraryCacheKey)
                    assets = emptyList()
                    uploads = emptyList()
                    baseApiOrigin = null
                    hasSnapshot = false
                }
                banner = e.message
                bannerError = true
            } finally {
                loading = false
            }
        }
    }

    LaunchedEffect(Unit) { refresh() }

    val uploadPicker = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri: Uri? ->
        val pendingResume = resumeTarget
        resumeTarget = null
        if (uri == null) return@rememberLauncherForActivityResult
        scope.launch {
            uploading = true
            banner = null
            bannerError = false
            uploadLabel = pendingResume?.fileName ?: "Preparing upload…"
            uploadCompletedParts = 0
            uploadTotalParts = 0
            try {
                val result = if (pendingResume != null) {
                    repository.resumeUploadFromUri(context, accountId, pendingResume, uri) { done, total ->
                        uploadCompletedParts = done
                        uploadTotalParts = total
                    }
                } else {
                    repository.uploadMediaFromUri(context, accountId, uri) { done, total ->
                        uploadCompletedParts = done
                        uploadTotalParts = total
                    }
                }
                when (result) {
                    is MediaUploadResult.Completed -> {
                        banner = "Uploaded ${result.asset.fileName}."
                        bannerError = false
                    }
                    is MediaUploadResult.Pending -> {
                        banner = "Upload status: ${result.session.completionState}."
                        bannerError = result.session.completionState == "failed"
                    }
                }
                refresh()
            } catch (t: Throwable) {
                banner = t.message ?: "Upload failed."
                bannerError = true
                refresh()
            } finally {
                uploading = false
                uploadLabel = null
            }
        }
    }

    val filteredAssets = remember(assets, query) {
        val needle = query.trim().lowercase()
        if (needle.isEmpty()) assets
        else assets.filter { it.fileName.lowercase().contains(needle) }
    }

    val usedBytes = remember(assets, uploads) {
        assets.sumOf { it.fileSizeBytes + it.subtitleBytes } + uploads.sumOf { it.fileSizeBytes }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(horizontal = 16.dp, vertical = 12.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text("Media library", style = MaterialTheme.typography.headlineLarge)
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                IconButton(onClick = ::refresh, enabled = !loading) {
                    WatchIcon(WatchIcons.Refresh01, "Refresh library")
                }
                WatchPrimaryButton(
                    text = "Upload",
                    leadingIcon = WatchIcons.PlusSign,
                    busy = uploading,
                    onClick = {
                        resumeTarget = null
                        uploadPicker.launch(arrayOf("video/*"))
                    },
                )
            }
        }

        if (banner != null) WatchBanner(message = banner!!, isError = bannerError)

        if (uploading) {
            WatchSurfaceCard(elevated = true) {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(uploadLabel ?: "Uploading…", style = MaterialTheme.typography.titleSmall)
                    val fraction = if (uploadTotalParts > 0) uploadCompletedParts.toFloat() / uploadTotalParts else 0f
                    LinearProgressIndicator(
                        progress = { fraction },
                        modifier = Modifier.fillMaxWidth(),
                        color = WatchTokens.colorAction,
                        trackColor = WatchTokens.colorBorder,
                    )
                    Text(
                        if (uploadTotalParts > 0) "Part $uploadCompletedParts of $uploadTotalParts"
                        else "Scanning file checksums…",
                        style = MaterialTheme.typography.bodySmall,
                        color = WatchColors.textSecondary,
                    )
                }
            }
        }

        WatchSurfaceCard {
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                    Text("Storage used", style = MaterialTheme.typography.titleSmall)
                    Text(
                        "${formatBytes(usedBytes)} / ${formatBytes(MAX_MEDIA_LIBRARY_BYTES)}",
                        style = MaterialTheme.typography.bodySmall,
                        color = WatchColors.textSecondary,
                    )
                }
                LinearProgressIndicator(
                    progress = { (usedBytes.toFloat() / MAX_MEDIA_LIBRARY_BYTES.toFloat()).coerceIn(0f, 1f) },
                    modifier = Modifier.fillMaxWidth(),
                    color = WatchTokens.colorAccent,
                    trackColor = WatchTokens.colorBorder,
                )
            }
        }

        WatchTextField(
            value = query,
            onValueChange = { query = it },
            label = "Filter library",
            placeholder = "Search by filename…",
        )

        if (loading) {
            Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                CircularProgressIndicator(color = WatchTokens.colorTextPrimary)
            }
        } else if (filteredAssets.isEmpty() && uploads.isEmpty()) {
            WatchEmptyState(
                title = if (assets.isEmpty()) "No stored videos" else "No matching videos",
                description = if (assets.isEmpty()) {
                    "Upload MP4, M4V, MOV, WebM, or MKV files to store and share in rooms."
                } else {
                    "Try a different filename filter."
                },
                icon = WatchIcons.FolderVideo,
                actionLabel = if (assets.isEmpty()) "Upload video" else null,
                onAction = if (assets.isEmpty()) {
                    {
                        resumeTarget = null
                        uploadPicker.launch(arrayOf("video/*"))
                    }
                } else null,
            )
        } else {
            LazyColumn(
                modifier = Modifier.fillMaxSize(),
                contentPadding = PaddingValues(bottom = 16.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                if (uploads.isNotEmpty()) {
                    item {
                        Text("Active uploads", style = MaterialTheme.typography.titleMedium, color = WatchColors.textSecondary)
                    }
                    items(uploads, key = { it.id }) { session ->
                        ActiveUploadCard(
                            session = session,
                            busy = uploading,
                            onResume = {
                                if (session.completedParts.size >= session.partCount) {
                                    scope.launch {
                                        uploading = true
                                        uploadLabel = "Finalizing ${session.fileName}…"
                                        try {
                                            repository.finalizePendingUpload(session.id)
                                            banner = "Finalized ${session.fileName}."
                                            bannerError = false
                                        } catch (t: Throwable) {
                                            banner = t.message ?: "Unable to finalize upload."
                                            bannerError = true
                                        } finally {
                                            uploading = false
                                            uploadLabel = null
                                            refresh()
                                        }
                                    }
                                } else {
                                    resumeTarget = session
                                    uploadPicker.launch(arrayOf("video/*"))
                                }
                            },
                            onCancel = {
                                scope.launch {
                                    try {
                                        repository.cancelUpload(session.id)
                                        banner = "Upload canceled."
                                        bannerError = false
                                        refresh()
                                    } catch (e: ApiException) {
                                        banner = e.message
                                        bannerError = true
                                    }
                                }
                            },
                        )
                    }
                }

                if (filteredAssets.isNotEmpty()) {
                    item {
                        Text("Stored videos", style = MaterialTheme.typography.titleMedium, color = WatchColors.textSecondary)
                    }
                    items(filteredAssets, key = { it.id }) { asset ->
                        MediaAssetCard(
                            asset = asset,
                            thumbnailUrl = if (asset.thumbnailAvailable && baseApiOrigin != null) {
                                "$baseApiOrigin/media-library/${asset.id}/thumbnail"
                            } else null,
                            downloading = downloadingAssetId == asset.id,
                            downloadProgress = if (downloadingAssetId == asset.id) downloadProgress else null,
                            onPlay = { onPlayAsset(asset.id, asset.fileName, 0L) },
                            onShare = { shareAsset = asset },
                            onProcessing = { processingAsset = asset },
                            onSubtitles = { subtitlesAsset = asset },
                            onDownload = {
                                scope.launch {
                                    downloadingAssetId = asset.id
                                    downloadProgress = 0L to asset.fileSizeBytes
                                    try {
                                        val savedPath = repository.downloadAssetToDownloads(context, asset) { done, total ->
                                            downloadProgress = done to total
                                        }
                                        banner = "Saved to $savedPath"
                                        bannerError = false
                                    } catch (t: Throwable) {
                                        banner = t.message ?: "Download failed."
                                        bannerError = true
                                    } finally {
                                        downloadingAssetId = null
                                        downloadProgress = null
                                    }
                                }
                            },
                            onDelete = { confirmDeleteAsset = asset },
                            onSchedule = { scheduleAsset = asset },
                        )
                    }
                }
            }
        }
    }

    processingAsset?.let { asset ->
        MediaProcessingDialog(asset = asset, repository = repository, onDismiss = { processingAsset = null })
    }
    subtitlesAsset?.let { asset ->
        MediaSubtitlesDialog(
            asset = asset,
            repository = repository,
            onDismiss = { subtitlesAsset = null; refresh() },
        )
    }
    shareAsset?.let { asset ->
        ShareToRoomDialog(
            asset = asset,
            repository = repository,
            onShared = { room ->
                shareAsset = null
                banner = "Added ${asset.fileName} to ${room.name}."
                bannerError = false
                onSharedToRoom?.invoke(room.id)
            },
            onDismiss = { shareAsset = null },
        )
    }
    scheduleAsset?.let { asset ->
        MediaDeletionScheduleDialog(
            asset = asset,
            schedules = repository.deletionSchedules,
            onDismiss = { scheduleAsset = null },
            onSaved = { scheduled ->
                scheduleAsset = null
                banner = if (scheduled) "Deletion scheduled." else "Scheduled deletion removed."
                bannerError = false
                refresh()
            },
        )
    }
    confirmDeleteAsset?.let { asset ->
        AlertDialog(
            onDismissRequest = { confirmDeleteAsset = null },
            containerColor = WatchTokens.colorSurface,
            title = { Text("Delete stored video?") },
            text = { Text("Remove ${asset.fileName} permanently from your media library?") },
            confirmButton = {
                WatchDangerButton(
                    text = "Delete",
                    onClick = {
                        scope.launch {
                            try {
                                repository.deleteAsset(asset.id)
                                confirmDeleteAsset = null
                                banner = "Deleted ${asset.fileName}."
                                bannerError = false
                                refresh()
                            } catch (e: ApiException) {
                                banner = e.message
                                bannerError = true
                                confirmDeleteAsset = null
                            }
                        }
                    },
                )
            },
            dismissButton = {
                TextButton(onClick = { confirmDeleteAsset = null }) {
                    Text("Cancel", color = WatchColors.textSecondary)
                }
            },
        )
    }
}

package com.watch.app.feature.library

import com.watch.app.core.design.WatchColors

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.LinearProgressIndicator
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
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.watch.app.core.contracts.MediaAsset
import com.watch.app.core.design.WatchBanner
import com.watch.app.core.design.WatchDangerButton
import com.watch.app.core.design.WatchPrimaryButton
import com.watch.app.core.design.WatchSecondaryButton
import com.watch.app.core.design.WatchSurfaceCard
import com.watch.app.core.design.WatchTokens
import com.watch.app.core.network.ApiException
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

@Composable
fun MediaProcessingDialog(
    asset: MediaAsset,
    repository: MediaLibraryRepository,
    onDismiss: () -> Unit,
) {
    val scope = rememberCoroutineScope()
    var loading by remember(asset.id) { mutableStateOf(true) }
    var busy by remember(asset.id) { mutableStateOf(false) }
    var status by remember(asset.id) { mutableStateOf<ProcessingJobResponse?>(null) }
    var error by remember(asset.id) { mutableStateOf<String?>(null) }

    fun load() {
        scope.launch {
            loading = true
            error = null
            try {
                status = repository.getProcessing(asset.id)
            } catch (e: ApiException) {
                error = e.message
            } finally {
                loading = false
            }
        }
    }

    LaunchedEffect(asset.id) { load() }

    val processingActive = status?.job?.state in setOf("waiting_capacity", "queued", "probing", "cancel_requested")
    LaunchedEffect(asset.id, processingActive, loading, busy) {
        if (!processingActive || loading || busy) return@LaunchedEffect
        while (true) {
            delay(5_000)
            try {
                status = repository.getProcessing(asset.id)
                error = null
                if (status?.job?.state !in setOf("waiting_capacity", "queued", "probing", "cancel_requested")) break
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                error = e.message ?: "Could not refresh processing status."
            }
        }
    }

    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = WatchTokens.colorSurface,
        title = { Text("Processing: ${asset.fileName}", maxLines = 1, overflow = TextOverflow.Ellipsis) },
        text = {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .heightIn(max = 380.dp)
                    .verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                if (error != null) WatchBanner(message = error!!, isError = true)
                if (loading) {
                    CircularProgressIndicator(color = WatchTokens.colorTextPrimary)
                } else {
                    val data = status
                    if (data != null) {
                        val job = data.job
                        WatchSurfaceCard {
                            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                Text("State: ${job.state.replace('_', ' ')}", style = MaterialTheme.typography.titleSmall)
                                Text(
                                    "Stage: ${job.stage} · Attempts: ${job.attemptCount}",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = WatchColors.textSecondary,
                                )
                                job.progressPercent?.let { pct ->
                                    LinearProgressIndicator(
                                        progress = { (pct.coerceIn(0, 100)) / 100f },
                                        modifier = Modifier.fillMaxWidth(),
                                        color = WatchTokens.colorAction,
                                        trackColor = WatchTokens.colorBorder,
                                    )
                                    Text("$pct%", style = MaterialTheme.typography.labelSmall, color = WatchColors.textMuted)
                                }
                                job.errorCode?.let { errCode ->
                                    Text("Error: $errCode", style = MaterialTheme.typography.bodySmall, color = WatchTokens.colorError)
                                }
                            }
                        }

                        data.metadata?.let { meta ->
                            WatchSurfaceCard {
                                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                    Text("Video metadata", style = MaterialTheme.typography.titleSmall)
                                    Text(
                                        "${meta.width}x${meta.height} · ${meta.videoCodec}" +
                                            (meta.audioCodec?.let { " / $it" } ?: ""),
                                        style = MaterialTheme.typography.bodySmall,
                                        color = WatchColors.textSecondary,
                                    )
                                    Text(
                                        "Duration: ${formatDurationMs(meta.durationMs)}",
                                        style = MaterialTheme.typography.bodySmall,
                                        color = WatchColors.textMuted,
                                    )
                                }
                            }
                        }

                        if (data.renditions.isNotEmpty()) {
                            WatchSurfaceCard {
                                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                    Text("HLS renditions", style = MaterialTheme.typography.titleSmall)
                                    data.renditions.forEach { r ->
                                        Text(
                                            "${r.profile} (${r.width}x${r.height}) · ${r.segmentCount} segments · ${formatBytes(r.totalBytes)}",
                                            style = MaterialTheme.typography.bodySmall,
                                            color = WatchColors.textSecondary,
                                        )
                                    }
                                }
                            }
                        }

                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            if (job.state == "failed" || job.state == "canceled") {
                                WatchPrimaryButton(
                                    text = "Retry",
                                    busy = busy,
                                    onClick = {
                                        scope.launch {
                                            busy = true
                                            error = null
                                            try {
                                                status = repository.retryProcessing(asset.id)
                                            } catch (e: ApiException) {
                                                error = e.message
                                            } finally {
                                                busy = false
                                            }
                                        }
                                    },
                                )
                            }
                            if (job.state in listOf("waiting_capacity", "queued", "probing")) {
                                WatchDangerButton(
                                    text = "Cancel job",
                                    busy = busy,
                                    onClick = {
                                        scope.launch {
                                            busy = true
                                            error = null
                                            try {
                                                status = repository.cancelProcessing(asset.id)
                                            } catch (e: ApiException) {
                                                error = e.message
                                            } finally {
                                                busy = false
                                            }
                                        }
                                    },
                                )
                            }
                        }
                    }
                }
            }
        },
        confirmButton = {
            WatchSecondaryButton(text = "Refresh", enabled = !loading && !busy, onClick = ::load)
        },
        dismissButton = {
            TextButton(onClick = onDismiss) { Text("Close", color = WatchColors.textSecondary) }
        },
    )
}

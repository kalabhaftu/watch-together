package com.watch.app.feature.library

import com.watch.app.core.design.WatchColors

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import coil.compose.AsyncImage
import com.watch.app.core.contracts.MediaAsset
import com.watch.app.core.contracts.MediaUploadSession
import com.watch.app.core.design.WatchDangerButton
import com.watch.app.core.design.WatchIcon
import com.watch.app.core.design.WatchIcons
import com.watch.app.core.design.WatchPrimaryButton
import com.watch.app.core.design.WatchSecondaryButton
import com.watch.app.core.design.WatchSurfaceCard
import com.watch.app.core.design.WatchTokens

@Composable
internal fun ActiveUploadCard(
    session: MediaUploadSession,
    busy: Boolean,
    onResume: () -> Unit,
    onCancel: () -> Unit,
) {
    WatchSurfaceCard {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(session.fileName, style = MaterialTheme.typography.titleSmall, maxLines = 1, overflow = TextOverflow.Ellipsis)
            val progress = if (session.partCount > 0) {
                session.completedParts.size.toFloat() / session.partCount.toFloat()
            } else 0f
            LinearProgressIndicator(
                progress = { progress },
                modifier = Modifier.fillMaxWidth(),
                color = WatchTokens.colorAction,
                trackColor = WatchTokens.colorBorder,
            )
            Text(
                "${session.completedParts.size}/${session.partCount} parts · ${formatBytes(session.fileSizeBytes)} · ${session.completionState}" +
                    (session.completionError?.let { " ($it)" } ?: ""),
                style = MaterialTheme.typography.bodySmall,
                color = if (session.completionState == "failed") WatchTokens.colorError else WatchColors.textSecondary,
            )
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                if (session.completionState != "processing") {
                    WatchPrimaryButton(
                        text = if (session.completedParts.size >= session.partCount) "Finalize" else "Resume",
                        enabled = !busy,
                        onClick = onResume,
                    )
                    WatchDangerButton(
                        text = "Cancel",
                        enabled = !busy,
                        onClick = onCancel,
                    )
                }
            }
        }
    }
}

@Composable
internal fun MediaAssetCard(
    asset: MediaAsset,
    thumbnailUrl: String?,
    downloading: Boolean,
    downloadProgress: Pair<Long, Long>?,
    onPlay: () -> Unit,
    onShare: () -> Unit,
    onProcessing: () -> Unit,
    onSubtitles: () -> Unit,
    onDownload: () -> Unit,
    onSchedule: () -> Unit,
    onDelete: () -> Unit,
) {
    val webPlayable = asset.fileName.endsWith(".mp4", true) || asset.fileName.endsWith(".webm", true)
    WatchSurfaceCard(elevated = true) {
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(12.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Box(
                    modifier = Modifier
                        .size(width = 88.dp, height = 52.dp)
                        .clip(RoundedCornerShape(WatchTokens.radiusSmall))
                        .background(WatchTokens.colorBackground)
                        .border(1.dp, WatchTokens.colorBorder, RoundedCornerShape(WatchTokens.radiusSmall)),
                    contentAlignment = Alignment.Center,
                ) {
                    if (thumbnailUrl != null) {
                        AsyncImage(
                            model = thumbnailUrl,
                            contentDescription = asset.fileName,
                            modifier = Modifier.fillMaxSize(),
                            contentScale = ContentScale.Crop,
                        )
                    } else {
                        WatchIcon(WatchIcons.Film01, null, size = 22.dp, tint = WatchColors.textMuted)
                    }
                }
                Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text(
                        asset.fileName,
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.Medium,
                        maxLines = 2,
                        overflow = TextOverflow.Ellipsis,
                    )
                    Text(
                        "${formatBytes(asset.fileSizeBytes)} · ${asset.createdAt.take(10)}",
                        style = MaterialTheme.typography.bodySmall,
                        color = WatchColors.textMuted,
                    )
                }
            }

            if (downloading && downloadProgress != null) {
                val (done, total) = downloadProgress
                val fraction = if (total > 0) (done.toFloat() / total.toFloat()).coerceIn(0f, 1f) else 0f
                LinearProgressIndicator(
                    progress = { fraction },
                    modifier = Modifier.fillMaxWidth(),
                    color = WatchTokens.colorAction,
                    trackColor = WatchTokens.colorBorder,
                )
            }

            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                WatchPrimaryButton(
                    text = if (webPlayable) "Play" else "Open player",
                    leadingIcon = WatchIcons.Play,
                    enabled = true,
                    onClick = onPlay,
                    modifier = Modifier.weight(1f),
                )
                WatchSecondaryButton(
                    text = "Share",
                    enabled = webPlayable,
                    onClick = onShare,
                    modifier = Modifier.weight(1f),
                )
            }

            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                WatchSecondaryButton(text = "Processing", onClick = onProcessing, modifier = Modifier.weight(1f))
                WatchSecondaryButton(
                    text = "Subtitles",
                    enabled = webPlayable,
                    onClick = onSubtitles,
                    modifier = Modifier.weight(1f),
                )
            }

            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                WatchSecondaryButton(
                    text = if (downloading) "Downloading…" else "Download",
                    busy = downloading,
                    onClick = onDownload,
                    modifier = Modifier.weight(1f),
                )
                WatchSecondaryButton(text = "Schedule", onClick = onSchedule, modifier = Modifier.weight(1f))
                WatchDangerButton(text = "Delete", onClick = onDelete, modifier = Modifier.weight(1f))
            }
            asset.deleteAt?.let { ScheduledDeletionLabel(it) }
        }
    }
}

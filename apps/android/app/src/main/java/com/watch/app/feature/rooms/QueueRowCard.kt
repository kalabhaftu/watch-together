package com.watch.app.feature.rooms

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import coil.compose.AsyncImage
import com.watch.app.BuildConfig
import com.watch.app.core.contracts.QueueItem
import com.watch.app.core.design.WatchIcon
import com.watch.app.core.design.WatchIcons
import com.watch.app.core.design.WatchSurfaceCard
import com.watch.app.core.design.WatchTokens
import com.watch.app.feature.player.RoomPlaybackController
import java.net.URI

private fun queueSourceLabel(source: String, roomId: String, videoId: String?): String {
    if (videoId != null) return "YouTube"
    if (source.startsWith("watch-local-file://")) return "Local video · matching file required"
    val uri = runCatching { URI(source) }.getOrNull() ?: return "Video link"
    val host = uri.host?.lowercase()?.trimEnd('.') ?: return "Video link"
    if (uri.scheme.equals("https", true) && uri.rawUserInfo == null && uri.rawQuery == null &&
        uri.rawFragment == null && listOf("themoviedb.org", "tmdb.org").any { host == it || host.endsWith(".$it") } &&
        Regex("/(movie|tv)/[1-9][0-9]{0,9}").matches(uri.path.orEmpty())) return "Catalog details"
    val roomMediaPath = Regex("/api/room-media/([^/]+)/([^/]+)/(playback|hls/master\\.m3u8)")
    val media = roomMediaPath.matchEntire(uri.path.orEmpty())
    if (uri.scheme in setOf("http", "https") && uri.rawUserInfo == null && uri.rawQuery == null &&
        uri.rawFragment == null && media?.groupValues?.get(1).equals(roomId, true)) return "Shared upload"
    return host
}

@Composable
internal fun QueueRowCard(
    index: Int,
    roomId: String,
    item: QueueItem,
    isCurrent: Boolean,
    isOwner: Boolean,
    canMoveUp: Boolean,
    canMoveDown: Boolean,
    onPlay: () -> Unit,
    onMove: (String) -> Unit,
    onRemove: () -> Unit,
) {
    val videoId = RoomPlaybackController.extractYouTubeVideoId(item.sourceUrl)
    var failed by remember(videoId) { mutableStateOf(false) }
    WatchSurfaceCard(borderColor = if (isCurrent) WatchTokens.colorSuccess else WatchTokens.colorBorder) {
        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Row(
                Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Text(index.toString(), color = WatchTokens.colorTextSecondary, fontWeight = FontWeight.SemiBold)
                val art = Modifier.size(width = 64.dp, height = 36.dp)
                    .clip(RoundedCornerShape(6.dp)).background(WatchTokens.colorElevated)
                Box(art, contentAlignment = Alignment.Center) {
                    if (videoId != null && !failed) {
                        AsyncImage(
                            model = "${BuildConfig.WEB_ORIGIN}/api/media-catalog/youtube-thumbnail/$videoId",
                            contentDescription = null,
                            modifier = Modifier.matchParentSize(),
                            contentScale = ContentScale.Crop,
                            onError = { failed = true },
                        )
                    } else WatchIcon(WatchIcons.Film01, null, size = 20.dp, tint = WatchTokens.colorTextSecondary)
                }
                Column(Modifier.weight(1f)) {
                    Text(item.title, maxLines = 2, overflow = TextOverflow.Ellipsis, fontWeight = FontWeight.Medium)
                    Text(
                        queueSourceLabel(item.sourceUrl, roomId, videoId),
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        style = MaterialTheme.typography.bodySmall,
                        color = WatchTokens.colorTextSecondary,
                    )
                    if (isCurrent) Text("Current", style = MaterialTheme.typography.labelSmall, color = WatchTokens.colorSuccess)
                }
            }
            if (isOwner) Row(
                Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.End,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                IconButton(onClick = onPlay) { WatchIcon(WatchIcons.Play, "Play item", size = 18.dp) }
                IconButton(onClick = { onMove("up") }, enabled = canMoveUp) {
                    WatchIcon(WatchIcons.ArrowUp01, "Move up", size = 18.dp)
                }
                IconButton(onClick = { onMove("down") }, enabled = canMoveDown) {
                    WatchIcon(WatchIcons.ArrowDown01, "Move down", size = 18.dp)
                }
                IconButton(onClick = onRemove) {
                    WatchIcon(WatchIcons.Delete02, "Remove", size = 18.dp, tint = WatchTokens.colorError)
                }
            }
        }
    }
}

package com.watch.app.feature.rooms

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.watch.app.core.contracts.RoomMember
import com.watch.app.core.contracts.RoomWatchlistItem
import com.watch.app.core.design.WatchColors
import com.watch.app.core.design.WatchAdaptiveAction
import com.watch.app.core.design.WatchIcons
import com.watch.app.core.design.WatchSurfaceCard
import com.watch.app.feature.library.WatchlistArtworkLoader
import com.watch.app.feature.library.WatchlistItemArtwork
import com.watch.app.feature.library.isTmdbCatalogLink
import java.net.URI
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.time.format.FormatStyle

@Composable
internal fun RoomWatchlistCard(
    item: RoomWatchlistItem,
    members: List<RoomMember>,
    currentUserId: String,
    isOwner: Boolean,
    artwork: WatchlistArtworkLoader,
    onQueue: () -> Unit,
    onRemove: () -> Unit,
    onEditTitle: () -> Unit,
) {
    val uriHandler = LocalUriHandler.current
    val catalog = isTmdbCatalogLink(item.sourceUrl)
    val uri = runCatching { URI(item.sourceUrl) }.getOrNull()?.takeIf {
        it.scheme.equals("https", ignoreCase = true) && !it.host.isNullOrBlank() && it.rawUserInfo == null
    }
    val author = if (item.addedByUserId.equals(currentUserId, ignoreCase = true)) "Added by you"
        else members.firstOrNull { it.userId.equals(item.addedByUserId, ignoreCase = true) }
            ?.let { "Added by ${it.displayName}" } ?: "Added by a room member"
    val date = runCatching {
        DateTimeFormatter.ofLocalizedDateTime(FormatStyle.MEDIUM, FormatStyle.SHORT)
            .withZone(ZoneId.systemDefault()).format(Instant.parse(item.addedAt))
    }.getOrDefault("Recently")

    WatchSurfaceCard {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth().clickable(enabled = uri != null) {
                    if (uri != null) runCatching { uriHandler.openUri(uri.toString()) }
                },
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                WatchlistItemArtwork(item.sourceUrl, artwork)
                Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text(item.title, fontWeight = FontWeight.SemiBold)
                    Text(if (catalog) "TMDB catalog · metadata only · not playable" else uri?.host ?: "Link unavailable",
                        style = MaterialTheme.typography.bodySmall, color = WatchColors.textSecondary)
                    Text("$author · $date", style = MaterialTheme.typography.bodySmall, color = WatchColors.textMuted)
                }
            }
            BoxWithConstraints {
                val showLabels = maxWidth >= 460.dp
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (isOwner && !catalog && uri != null) {
                        WatchAdaptiveAction("Add to queue", WatchIcons.PlayList, showLabels, onClick = onQueue)
                    }
                    if (isOwner || item.addedByUserId.equals(currentUserId, ignoreCase = true)) {
                        WatchAdaptiveAction("Edit title", WatchIcons.PencilEdit01, showLabels, onClick = onEditTitle)
                        WatchAdaptiveAction("Remove from watchlist", WatchIcons.Delete02, showLabels, onClick = onRemove)
                    }
                }
            }
        }
    }
}

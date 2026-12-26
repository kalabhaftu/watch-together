package com.watch.app.feature.rooms

import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import com.watch.app.core.design.WatchSecondaryButton
import com.watch.app.core.design.WatchSurfaceCard
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.time.format.FormatStyle

@Composable
internal fun QueueSuggestionCard(
    suggestion: RoomQueueSuggestion,
    author: String?,
    busy: Boolean,
    onApprove: (() -> Unit)?,
    onRemove: (() -> Unit)?,
) {
    val context = LocalContext.current
    var confirming by remember(suggestion.id) { mutableStateOf(false) }
    val date = remember(suggestion.createdAt) {
        runCatching {
            DateTimeFormatter.ofLocalizedDateTime(FormatStyle.MEDIUM, FormatStyle.SHORT)
                .withZone(ZoneId.systemDefault()).format(Instant.parse(suggestion.createdAt))
        }.getOrDefault(suggestion.createdAt)
    }
    WatchSurfaceCard {
        Text(suggestion.title, style = MaterialTheme.typography.titleMedium)
        Text(suggestion.sourceUrl, style = MaterialTheme.typography.bodySmall)
        if (author != null) Text("Suggested by $author", style = MaterialTheme.typography.bodySmall)
        Text(date, style = MaterialTheme.typography.bodySmall)
        WatchSecondaryButton("Open link", {
            runCatching { context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(suggestion.sourceUrl))) }
        })
        if (confirming && onRemove != null) {
            Text("Remove this suggestion?")
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                WatchSecondaryButton("Confirm removal", { confirming = false; onRemove() }, enabled = !busy)
                WatchSecondaryButton("Keep", { confirming = false }, enabled = !busy)
            }
        } else {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                if (onApprove != null) WatchSecondaryButton("Add to queue", onApprove, enabled = !busy)
                if (onRemove != null) WatchSecondaryButton("Remove", { confirming = true }, enabled = !busy)
            }
        }
    }
}

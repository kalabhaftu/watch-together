package com.watch.app.feature.library

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.IconButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.watch.app.core.design.WatchIcon
import com.watch.app.core.design.WatchIcons
import com.watch.app.core.design.WatchPrimaryButton

@Composable
internal fun WatchlistItemActions(
    isCatalog: Boolean,
    onQueue: () -> Unit,
    onCreateRoom: () -> Unit,
    onOpen: () -> Unit,
    onRemove: () -> Unit,
) {
    BoxWithConstraints(Modifier.fillMaxWidth()) {
        val showQueueLabel = !isCatalog && maxWidth >= 320.dp
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.End,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            if (!isCatalog) {
                if (showQueueLabel) {
                    WatchPrimaryButton(text = "Add to queue", leadingIcon = WatchIcons.PlayList, onClick = onQueue)
                } else {
                    IconButton(onClick = onQueue) { WatchIcon(WatchIcons.PlayList, "Add to room queue") }
                }
                IconButton(onClick = onCreateRoom) { WatchIcon(WatchIcons.MeetingRoom, "Create room") }
            }
            IconButton(onClick = onOpen) { WatchIcon(WatchIcons.ArrowUpRight01, "Open link") }
            IconButton(onClick = onRemove) { WatchIcon(WatchIcons.Delete02, "Remove from watchlist") }
        }
    }
}

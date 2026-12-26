package com.watch.app.feature.chat

import android.text.format.DateFormat
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import com.watch.app.core.design.WatchColors
import java.util.Date

@Composable
fun RoomPlaybackActivityItem(event: RoomPlaybackActivityEvent, modifier: Modifier = Modifier) {
    val context = LocalContext.current
    val time = DateFormat.getTimeFormat(context).format(Date(event.createdAtMs))
    Row(
        modifier = modifier.fillMaxWidth().padding(vertical = 4.dp),
        horizontalArrangement = Arrangement.spacedBy(6.dp, Alignment.CenterHorizontally),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(event.kind.label, style = MaterialTheme.typography.labelSmall, color = WatchColors.textMuted)
        event.positionMs?.let { position ->
            Text(roomChatPlaybackTimeLabel(position), style = MaterialTheme.typography.labelSmall, color = WatchColors.textMuted)
        }
        Text(time, style = MaterialTheme.typography.labelSmall, color = WatchColors.textMuted)
    }
}

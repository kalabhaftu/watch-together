package com.watch.app.feature.tours

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import com.watch.app.core.design.WatchColors
import com.watch.app.core.design.WatchSecondaryButton

/** Records a replay request before navigating to its destination. */
@Composable
fun TourReplaySettings(accountId: String, onReplayHome: () -> Unit, onReplayRoom: (String?) -> Unit) {
    val context = LocalContext.current
    val preferences = remember(context) { TourPreferences(context) }
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text("Guides", style = MaterialTheme.typography.titleLarge)
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            WatchSecondaryButton("Home tour", {
                preferences.requestReplay(accountId, TourKind.HOME)
                onReplayHome()
            })
            WatchSecondaryButton("Room tour", {
                preferences.requestReplay(accountId, TourKind.ROOM)
                onReplayRoom(preferences.lastRoom(accountId))
            })
        }
        Text("Room tour opens your last room, or starts when you open a room.", color = WatchColors.textSecondary)
    }
}

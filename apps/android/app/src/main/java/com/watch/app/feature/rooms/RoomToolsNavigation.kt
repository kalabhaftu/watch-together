package com.watch.app.feature.rooms

import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.watch.app.core.design.WatchIcon
import com.watch.app.core.design.WatchIcons

@Composable
internal fun RoomToolsNavigation(tabs: List<String>, selected: String, onSelect: (String) -> Unit) {
    BoxWithConstraints(Modifier) {
        val showLabels = maxWidth >= 720.dp
        Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            tabs.forEach { tab ->
                val icon = when (tab) {
                    "Invites" -> WatchIcons.Link01
                    "Watchlist" -> WatchIcons.Bookmark01
                    "Media picks" -> WatchIcons.PlayList
                    "Screenings" -> WatchIcons.Film01
                    "Activity" -> WatchIcons.TimeQuarter
                    "Cover" -> WatchIcons.Image01
                    "Moderation" -> WatchIcons.SecurityCheck
                    "Bans" -> WatchIcons.UserBlock01
                    "Reports" -> WatchIcons.Flag01
                    "Private link" -> WatchIcons.Copy01
                    else -> WatchIcons.Settings01
                }
                FilterChip(
                    selected = selected == tab,
                    onClick = { onSelect(tab) },
                    leadingIcon = if (showLabels) ({ WatchIcon(icon, null, size = 18.dp) }) else null,
                    label = {
                        if (showLabels) Text(tab) else WatchIcon(icon, tab, size = 18.dp)
                    },
                )
            }
        }
    }
}

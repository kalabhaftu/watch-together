package com.watch.app.feature.rooms

import androidx.compose.foundation.layout.Box
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.IconButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.unit.dp
import com.watch.app.core.design.WatchIcon
import com.watch.app.core.design.WatchIcons
import com.watch.app.core.design.WatchTokens

@Composable
internal fun RoomHeaderMoreActions(onSearch: () -> Unit, onConnection: () -> Unit, online: Boolean) {
    var expanded by remember { mutableStateOf(false) }
    Box {
        IconButton(onClick = { expanded = true }) {
            WatchIcon(WatchIcons.MoreHorizontal, "More room actions", size = 20.dp,
                tint = if (online) WatchTokens.colorTextSecondary else WatchTokens.colorError)
        }
        DropdownMenu(expanded = expanded, onDismissRequest = { expanded = false }) {
            DropdownMenuItem(
                text = { Text("Search Watch") },
                leadingIcon = { WatchIcon(WatchIcons.Search01, null, size = 19.dp) },
                onClick = { expanded = false; onSearch() },
            )
            DropdownMenuItem(
                text = { Text("Connection status") },
                leadingIcon = { WatchIcon(WatchIcons.Wifi01, null, size = 19.dp) },
                onClick = { expanded = false; onConnection() },
            )
        }
    }
}

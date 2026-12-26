package com.watch.app.feature.shell

import com.watch.app.core.design.WatchColors

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.unit.dp
import com.watch.app.core.design.WatchIcon
import com.watch.app.core.design.WatchIcons
import com.watch.app.core.design.WatchTextField
import com.watch.app.core.design.WatchTokens

data class CommandDestination(
    val id: String,
    val label: String,
    val keywords: String,
    val icon: ImageVector,
    val route: WatchRoute,
)

private val commandDestinations = listOf(
    CommandDestination("home", "Open home", "dashboard rooms start", WatchIcons.Home01, WatchRoute.Home),
    CommandDestination("discover", "Discover movies and shows", "search trending catalog tmdb", WatchIcons.Compass, WatchRoute.Discover),
    CommandDestination("rooms", "Browse watch rooms", "watch party create join", WatchIcons.MeetingRoom, WatchRoute.Rooms()),
    CommandDestination("queue-suggestions", "Queue suggestions", "suggest video room queue", WatchIcons.Message01, WatchRoute.QueueSuggestions()),
    CommandDestination("screenings", "Room screenings", "schedule calendar upcoming rsvp", WatchIcons.TimeQuarter, WatchRoute.Screenings()),
    CommandDestination("create", "Create a room", "new room video url watch party", WatchIcons.PlusSign, WatchRoute.Rooms(openCreate = true)),
    CommandDestination("join", "Join a room", "paste invite invitation link", WatchIcons.Link01, WatchRoute.JoinInvite()),
    CommandDestination("friends", "Open friends", "people requests presence social", WatchIcons.UserGroup, WatchRoute.Friends),
    CommandDestination("messages", "Open messages", "direct chat inbox conversations", WatchIcons.Message01, WatchRoute.Messages()),
    CommandDestination("notifications", "Open notifications", "alerts invitations activity unread", WatchIcons.Notification02, WatchRoute.Notifications),
    CommandDestination("watchlist", "Open my watchlist", "saved media movies shows", WatchIcons.Bookmark01, WatchRoute.Watchlist),
    CommandDestination("library", "Open media library", "uploads private videos files storage", WatchIcons.FolderVideo, WatchRoute.MediaLibrary),
    CommandDestination("history", "Open watch history", "recent resume progress played", WatchIcons.TimeQuarter, WatchRoute.WatchHistory),
    CommandDestination("account", "Open account settings", "profile preferences password data saver", WatchIcons.Settings01, WatchRoute.Account),
    CommandDestination("help", "Open help", "support faq guide", WatchIcons.InformationCircle, WatchRoute.Help),
    CommandDestination("connection", "Connection status", "diagnostics health network", WatchIcons.Wifi01, WatchRoute.Connection),
)

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun CommandSearchSheet(
    onDismiss: () -> Unit,
    onNavigate: (WatchRoute) -> Unit,
) {
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    var query by remember { mutableStateOf("") }
    val filtered = remember(query) {
        val q = query.trim().lowercase()
        if (q.isEmpty()) commandDestinations
        else commandDestinations.filter {
            it.label.lowercase().contains(q) || it.keywords.lowercase().contains(q)
        }
    }

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = sheetState,
        containerColor = WatchTokens.colorSurface,
        contentColor = WatchTokens.colorTextPrimary,
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp)
                .padding(bottom = 24.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            WatchTextField(
                value = query,
                onValueChange = { query = it },
                label = "Search Watch",
                placeholder = "Jump to rooms, messages, discover…",
            )
            LazyColumn(
                modifier = Modifier.fillMaxWidth().heightIn(max = 380.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                items(filtered, key = { it.id }) { item ->
                    Surface(
                        shape = RoundedCornerShape(WatchTokens.radiusMedium),
                        color = WatchTokens.colorElevated,
                        modifier = Modifier
                            .fillMaxWidth()
                            .clickable {
                                onDismiss()
                                onNavigate(item.route)
                            },
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 14.dp, vertical = 12.dp),
                            horizontalArrangement = Arrangement.spacedBy(12.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            WatchIcon(item.icon, contentDescription = null, size = 20.dp)
                            Text(item.label, modifier = Modifier.weight(1f))
                            WatchIcon(WatchIcons.ArrowRight01, contentDescription = null, size = 16.dp, tint = WatchColors.textMuted)
                        }
                    }
                }
            }
        }
    }
}

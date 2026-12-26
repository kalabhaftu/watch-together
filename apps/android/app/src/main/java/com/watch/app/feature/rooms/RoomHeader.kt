package com.watch.app.feature.rooms

import com.watch.app.feature.tours.TourTarget
import com.watch.app.feature.tours.tourTarget

import com.watch.app.core.design.WatchColors

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.watch.app.core.contracts.PublicUser
import com.watch.app.core.contracts.RoomDetailModel
import com.watch.app.core.design.WatchAvatar
import com.watch.app.core.design.WatchIcon
import com.watch.app.core.design.WatchIcons
import com.watch.app.core.design.WatchTokens
import com.watch.app.feature.shell.readAndroidNetworkInfo

@Composable
fun RoomHeader(
    room: RoomDetailModel?,
    titleColor: Color?,
    currentUser: PublicUser?,
    avatarUrl: String?,
    onBack: () -> Unit,
    onOpenSearch: () -> Unit,
    onOpenConnection: () -> Unit,
    onOpenAccount: () -> Unit,
    onOpenTools: () -> Unit,
) {
    val context = LocalContext.current
    val net = remember { readAndroidNetworkInfo(context) }
    val wifiIcon = when {
        !net.online -> WatchIcons.WifiOff01
        net.transport == "Wi-Fi" || net.transport == "Ethernet" -> WatchIcons.WifiHigh
        else -> WatchIcons.WifiMediumSignal
    }

    Surface(color = WatchTokens.colorBackground) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .statusBarsPadding()
                .padding(horizontal = 8.dp, vertical = 6.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(4.dp),
        ) {
            IconButton(onClick = onBack) {
                WatchIcon(WatchIcons.ArrowLeft01, "All rooms", size = 20.dp)
            }
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = room?.name ?: "Room",
                    color = titleColor ?: WatchTokens.colorTextPrimary,
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.SemiBold,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
                if (room != null) {
                    val label = if (room.memberCount == 1) "member" else "members"
                    Text(
                        text = "${room.memberCount} / ${room.maxMembers} $label · ${room.role}",
                        style = MaterialTheme.typography.bodySmall,
                        color = WatchColors.textSecondary,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                }
            }
            IconButton(onClick = onOpenTools, modifier = Modifier.tourTarget(TourTarget.ROOM_OPTIONS)) {
                WatchIcon(WatchIcons.MoreHorizontal, "Room tools", size = 20.dp)
            }
            IconButton(onClick = onOpenSearch) {
                WatchIcon(WatchIcons.Search01, "Search Watch", size = 19.dp)
            }
            IconButton(onClick = onOpenConnection) {
                WatchIcon(
                    icon = wifiIcon,
                    contentDescription = "Connection status",
                    size = 19.dp,
                    tint = if (net.online) WatchTokens.colorSuccess else WatchTokens.colorError,
                )
            }
            IconButton(onClick = onOpenAccount) {
                WatchAvatar(
                    displayName = currentUser?.profile?.displayName ?: "Account",
                    photoUrl = avatarUrl,
                    size = 28.dp,
                )
            }
        }
    }
}

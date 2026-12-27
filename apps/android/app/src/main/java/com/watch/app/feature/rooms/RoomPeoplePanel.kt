package com.watch.app.feature.rooms

import com.watch.app.core.design.WatchColors

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.watch.app.core.contracts.RoomMember
import com.watch.app.core.contracts.RoomPresenceMember
import com.watch.app.core.design.WatchAvatar
import com.watch.app.core.design.WatchBanner
import com.watch.app.core.design.WatchDangerButton
import com.watch.app.core.design.WatchSecondaryButton
import com.watch.app.core.design.WatchSurfaceCard
import com.watch.app.core.design.WatchTokens
import kotlinx.coroutines.launch

@Composable
fun RoomPeoplePanel(
    roomId: String,
    isOwner: Boolean,
    currentUserId: String,
    members: List<RoomMember>,
    presence: List<RoomPresenceMember>,
    photoBaseUrl: String?,
    repository: RoomsRepository,
    onRefreshRoom: () -> Unit,
) {
    val scope = rememberCoroutineScope()
    var feedback by remember { mutableStateOf<String?>(null) }
    val presenceById = remember(presence) { presence.associateBy { it.id.lowercase() } }
    val presentMembers = remember(members, presenceById) {
        members.filter { presenceById[it.userId.lowercase()]?.inRoom == true }
    }

    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        if (feedback != null) {
            WatchBanner(message = feedback!!)
        }
        LazyColumn(
            contentPadding = PaddingValues(bottom = 12.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            if (presentMembers.isEmpty()) {
                item { Text("No members are currently present.", color = WatchColors.textSecondary) }
            }
            items(presentMembers, key = { it.userId }) { member ->
                val p = presenceById[member.userId.lowercase()]
                val online = p?.presence?.status == "online"
                val inRoom = p?.inRoom == true
                val statusText = p?.statusText
                val isSelf = member.userId.equals(currentUserId, ignoreCase = true)
                val targetIsOwner = member.role.equals("owner", ignoreCase = true)

                WatchSurfaceCard {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        Box {
                            WatchAvatar(
                                displayName = member.displayName,
                                photoUrl = photoBaseUrl?.let { "$it/${member.userId}" },
                                size = 36.dp,
                            )
                            Box(
                                modifier = Modifier
                                    .size(10.dp)
                                    .clip(CircleShape)
                                    .background(
                                        when {
                                            inRoom -> WatchTokens.colorSuccess
                                            online -> WatchTokens.colorAccent
                                            else -> WatchColors.textMuted
                                        },
                                    )
                                    .align(Alignment.BottomEnd),
                            )
                        }
                        Column(modifier = Modifier.weight(1f)) {
                            Text("${member.displayName}${if (isSelf) " (you)" else ""}", fontWeight = FontWeight.Medium)
                            val meta = buildString {
                                append("@${member.username} · ${if (member.isModerator) "moderator" else member.role}")
                                if (inRoom) append(" · In room")
                                else if (online) append(" · Online")
                            }
                            Text(meta, style = MaterialTheme.typography.bodySmall, color = WatchColors.textMuted)
                            if (!statusText.isNullOrBlank()) {
                                Text(statusText, style = MaterialTheme.typography.bodySmall, color = WatchColors.textSecondary)
                            }
                        }
                        if (isOwner && !isSelf && !targetIsOwner) {
                            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                WatchSecondaryButton(
                                    text = "Remove",
                                    onClick = {
                                        scope.launch {
                                            runCatching { repository.removeMember(roomId, member.userId) }
                                                .onSuccess { onRefreshRoom(); feedback = "Removed @${member.username}." }
                                                .onFailure { feedback = it.message ?: "Remove failed." }
                                        }
                                    },
                                )
                                WatchDangerButton(
                                    text = "Ban",
                                    onClick = {
                                        scope.launch {
                                            runCatching { repository.banMember(roomId, member.userId) }
                                                .onSuccess { onRefreshRoom(); feedback = "Banned @${member.username}." }
                                                .onFailure { feedback = it.message ?: "Ban failed." }
                                        }
                                    },
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}

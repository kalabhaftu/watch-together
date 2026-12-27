package com.watch.app.feature.rooms

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.watch.app.core.design.WatchBanner
import com.watch.app.core.design.WatchSecondaryButton
import com.watch.app.core.design.WatchSurfaceCard
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch

private data class MemberAction(val member: RoomModeratorMember, val kind: String)

@Composable
internal fun RoomModerationPanel(
    roomId: String, access: RoomModerators, moderators: RoomModeratorsRepository,
    rooms: RoomsRepository, messages: RoomModerationMessagesRepository,
    onAccessChanged: (RoomModerators) -> Unit, onRefreshRoom: () -> Unit,
) {
    val scope = rememberCoroutineScope()
    var showMessages by remember(roomId) { mutableStateOf(false) }
    var action by remember(roomId) { mutableStateOf<MemberAction?>(null) }
    var busy by remember(roomId) { mutableStateOf(false) }
    var error by remember(roomId) { mutableStateOf<String?>(null) }

    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text("Moderators can remove or ban ordinary members and delete their messages.", style = MaterialTheme.typography.bodySmall)
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            FilterChip(selected = !showMessages, onClick = { showMessages = false }, label = { Text("Members") })
            FilterChip(selected = showMessages, onClick = { showMessages = true }, label = { Text("Messages") })
        }
        if (showMessages) {
            RoomModerationMessages(roomId, access, messages)
        } else {
            Column(Modifier.heightIn(max = 360.dp).verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                if (access.members.isEmpty()) Text("No other room members.")
                access.members.forEach { member ->
                    WatchSurfaceCard {
                        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            Text(member.displayName + if (member.isModerator) " · Moderator" else "", style = MaterialTheme.typography.titleSmall)
                            Text("@${member.username}", style = MaterialTheme.typography.bodySmall)
                            if (access.canManage) {
                                WatchSecondaryButton(
                                    text = if (member.isModerator) "Revoke moderator" else "Make moderator",
                                    enabled = !busy, onClick = { action = MemberAction(member, "moderator") },
                                )
                            }
                            if (access.canManage || !member.isModerator) {
                                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    TextButton(enabled = !busy, onClick = { action = MemberAction(member, "remove") }) { Text("Remove") }
                                    TextButton(enabled = !busy, onClick = { action = MemberAction(member, "ban") }) { Text("Ban") }
                                }
                            }
                        }
                    }
                }
            }
        }
        error?.let { WatchBanner(message = it, isError = true) }
        TextButton(enabled = !busy, onClick = {
            busy = true
            scope.launch {
                try { onAccessChanged(moderators.get(roomId)); error = null }
                catch (e: CancellationException) { throw e }
                catch (e: Exception) { error = e.message ?: "Could not refresh moderation." }
                finally { busy = false }
            }
        }) { Text("Refresh moderation") }
    }
    action?.let { selected ->
        val label = when (selected.kind) {
            "moderator" -> if (selected.member.isModerator) "Revoke moderator" else "Make moderator"
            "ban" -> "Ban"
            else -> "Remove"
        }
        AlertDialog(
            onDismissRequest = { if (!busy) action = null },
            title = { Text("$label?") },
            text = { Text("Apply this action to @${selected.member.username}?") },
            confirmButton = {
                TextButton(enabled = !busy, onClick = {
                    busy = true
                    scope.launch {
                        try {
                            when (selected.kind) {
                                "moderator" -> onAccessChanged(moderators.update(roomId, selected.member.userId, !selected.member.isModerator))
                                "ban" -> { rooms.banMember(roomId, selected.member.userId); onAccessChanged(moderators.get(roomId)); onRefreshRoom() }
                                else -> { rooms.removeMember(roomId, selected.member.userId); onAccessChanged(moderators.get(roomId)); onRefreshRoom() }
                            }
                            error = null
                        } catch (e: CancellationException) { throw e }
                        catch (e: Exception) { error = (e.message ?: "Moderation action failed.") + " Refresh before retrying." }
                        finally { busy = false; action = null }
                    }
                }) { Text("Confirm") }
            },
            dismissButton = { TextButton(enabled = !busy, onClick = { action = null }) { Text("Cancel") } },
        )
    }
}

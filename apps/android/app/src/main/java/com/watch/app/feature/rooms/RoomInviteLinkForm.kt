package com.watch.app.feature.rooms

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.Checkbox
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import com.watch.app.core.contracts.RoomInvite
import com.watch.app.core.design.WatchIcon
import com.watch.app.core.design.WatchIcons
import com.watch.app.core.design.WatchPrimaryButton
import com.watch.app.core.design.WatchSurfaceCard
import com.watch.app.core.design.WatchTextField
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch

@Composable
internal fun RoomInviteLinkForm(
    roomId: String,
    locked: Boolean,
    friendsOnly: Boolean?,
    repository: RoomsRepository,
    invite: RoomInvite?,
    onCreated: (RoomInvite) -> Unit,
    onFeedback: (String, Boolean) -> Unit,
    onRetryPolicy: () -> Unit,
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var settingsOpen by remember(roomId) { mutableStateOf(false) }
    var allowGuests by remember(roomId, friendsOnly) { mutableStateOf(friendsOnly == false) }
    var minutes by remember(roomId) { mutableStateOf("1440") }
    var uses by remember(roomId) { mutableStateOf("10") }
    var busy by remember(roomId) { mutableStateOf(false) }
    fun create(expiry: Int, limit: Int, guests: Boolean) {
        if (busy || locked || friendsOnly == null) return
        busy = true
        scope.launch {
            try {
                onCreated(repository.createInviteLink(roomId, expiry, limit, guests && !friendsOnly))
                onFeedback("Invitation link created.", false)
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                onFeedback(e.message ?: "Could not create the invitation.", true)
            } finally {
                busy = false
            }
        }
    }
    fun copy(value: String, label: String) {
        try {
            val clipboard = context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
            clipboard.setPrimaryClip(ClipData.newPlainText(label, value))
            onFeedback("$label copied.", false)
        } catch (_: Exception) {
            onFeedback("Copy failed. Select the value and copy it manually.", true)
        }
    }
    WatchSurfaceCard {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text("Invite people", style = MaterialTheme.typography.titleMedium)
            if (friendsOnly == null) {
                Text("Room join settings are unavailable.", style = MaterialTheme.typography.bodySmall)
                TextButton(onClick = onRetryPolicy) { Text("Retry join settings") }
            } else if (friendsOnly) {
                Text("Friends of the room owner can join. Anonymous guest links are disabled.",
                    style = MaterialTheme.typography.bodySmall)
            }
            if (invite == null) {
                WatchPrimaryButton(if (locked) "Unlock room to invite" else "Create invitation link",
                    { create(1440, 10, allowGuests) }, enabled = !locked && friendsOnly != null, busy = busy)
            } else {
                Text("Expires ${invite.expiresAt.take(16)} · ${invite.maxUses?.let { "$it uses" } ?: "No use limit"}",
                    style = MaterialTheme.typography.bodySmall)
                RoomCopyValueField("Invitation link", invite.inviteUrl) { copy(invite.inviteUrl, "Invitation link") }
                roomInviteCode(invite.inviteUrl)?.let { code ->
                    RoomCopyValueField("Invitation code", code) { copy(code, "Invitation code") }
                }
            }
            TextButton(onClick = { settingsOpen = !settingsOpen }) {
                WatchIcon(WatchIcons.Settings01, null, size = 18.dp)
                Text(" Link settings")
            }
            if (settingsOpen) {
                Text("Creating a new link leaves existing links active.", style = MaterialTheme.typography.bodySmall)
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Checkbox(checked = allowGuests, enabled = friendsOnly == false, onCheckedChange = { allowGuests = it })
                    Text("Allow guest viewing without an account")
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    WatchTextField(minutes, { minutes = it }, "Minutes (5–10080)", modifier = Modifier.weight(1f))
                    WatchTextField(uses, { uses = it }, "Max uses (1–50)", modifier = Modifier.weight(1f))
                }
                val expiry = minutes.toIntOrNull()
                val limit = uses.toIntOrNull()
                WatchPrimaryButton("Create new link", {
                    if (expiry != null && limit != null) create(expiry, limit, allowGuests)
                }, enabled = !locked && friendsOnly != null && expiry != null && expiry in 5..10080 && limit != null && limit in 1..50, busy = busy,
                    modifier = Modifier.fillMaxWidth())
            }
        }
    }
}

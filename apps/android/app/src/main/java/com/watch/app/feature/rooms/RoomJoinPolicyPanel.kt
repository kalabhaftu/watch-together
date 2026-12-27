package com.watch.app.feature.rooms

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.watch.app.core.contracts.RoomJoinPermissions
import com.watch.app.core.design.WatchBanner
import com.watch.app.core.design.WatchPrimaryButton
import com.watch.app.core.design.WatchSecondaryButton
import com.watch.app.core.design.WatchSurfaceCard
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch

@Composable
internal fun RoomJoinPolicyPanel(
    roomId: String,
    repository: RoomsRepository,
    onSaved: () -> Unit,
) {
    val scope = rememberCoroutineScope()
    var permissions by remember(roomId) { mutableStateOf<RoomJoinPermissions?>(null) }
    var friendsOnly by remember(roomId) { mutableStateOf(false) }
    var attempt by remember(roomId) { mutableIntStateOf(0) }
    var busy by remember(roomId) { mutableStateOf(false) }
    var error by remember(roomId) { mutableStateOf<String?>(null) }
    var confirm by remember(roomId) { mutableStateOf(false) }

    LaunchedEffect(roomId, attempt) {
        busy = true
        error = null
        try {
            permissions = repository.getJoinPermissions(roomId).also { friendsOnly = it.friendsOnly }
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            error = e.message ?: "Could not load room join settings."
        } finally {
            busy = false
        }
    }

    fun save() {
        if (busy || permissions?.canManage != true) return
        confirm = false
        busy = true
        error = null
        scope.launch {
            try {
                permissions = repository.setJoinPermissions(roomId, friendsOnly).also { friendsOnly = it.friendsOnly }
                onSaved()
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                error = e.message ?: "Could not save room join settings."
            } finally {
                busy = false
            }
        }
    }

    WatchSurfaceCard {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text("Who can join", style = MaterialTheme.typography.titleMedium)
            val current = permissions
            if (current != null) {
                Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween) {
                    Text("Friends of the owner only", modifier = Modifier.weight(1f))
                    Switch(checked = friendsOnly, enabled = current.canManage && !busy, onCheckedChange = { friendsOnly = it })
                }
                Text("Enabling this ends anonymous guest access. Current members keep access.",
                    style = MaterialTheme.typography.bodySmall)
                if (current.canManage) {
                    WatchPrimaryButton("Save join settings", {
                        if (friendsOnly) confirm = true else save()
                    }, enabled = !busy && friendsOnly != current.friendsOnly, busy = busy)
                }
            } else if (!busy) {
                WatchSecondaryButton("Try again", { attempt++ })
            }
            error?.let { WatchBanner(it, isError = true) }
        }
    }
    if (confirm) {
        AlertDialog(
            onDismissRequest = { confirm = false },
            title = { Text("Enable friends-only joining?") },
            text = { Text("Anonymous guests will lose access. Existing room members keep access.") },
            confirmButton = { WatchPrimaryButton("Enable", ::save) },
            dismissButton = { TextButton(onClick = { confirm = false }) { Text("Cancel") } },
        )
    }
}

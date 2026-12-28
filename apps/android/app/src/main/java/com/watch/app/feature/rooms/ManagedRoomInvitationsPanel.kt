package com.watch.app.feature.rooms

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.MaterialTheme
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
import com.watch.app.core.design.WatchBanner
import com.watch.app.core.design.WatchDangerButton
import com.watch.app.core.design.WatchSurfaceCard
import com.watch.app.core.network.WatchHttpClient
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch

@Composable
internal fun ManagedRoomInvitationsPanel(
    roomId: String, http: WatchHttpClient, refreshVersion: Int, onFeedback: (String, Boolean) -> Unit,
) {
    val repository = remember(http) { ManagedRoomInvitations(http) }
    val scope = rememberCoroutineScope()
    var invitations by remember(roomId) { mutableStateOf<List<ManagedRoomInvitation>>(emptyList()) }
    var reload by remember(roomId) { mutableIntStateOf(0) }
    var busy by remember(roomId) { mutableStateOf(false) }
    var error by remember(roomId) { mutableStateOf<String?>(null) }
    var confirming by remember(roomId) { mutableStateOf<ManagedRoomInvitation?>(null) }

    LaunchedEffect(roomId, refreshVersion, reload) {
        busy = true
        error = null
        try {
            invitations = repository.list(roomId)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            invitations = emptyList()
            error = e.message ?: "Could not load pending invitations."
        } finally {
            busy = false
        }
    }

    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
            Text("Pending direct invitations", style = MaterialTheme.typography.titleMedium)
            TextButton(onClick = { reload++ }, enabled = !busy) { Text("Refresh") }
        }
        error?.let { WatchBanner(it, isError = true) }
        if (!busy && error == null && invitations.isEmpty()) Text("No pending direct invitations.")
        invitations.forEach { invitation ->
            WatchSurfaceCard {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text(invitation.recipient.displayName)
                        Text("@${invitation.recipient.username} · Expires ${invitation.expiresAt.take(16)}")
                    }
                    TextButton(onClick = { confirming = invitation }, enabled = !busy) { Text("Revoke") }
                }
            }
        }
    }
    confirming?.let { invitation ->
        AlertDialog(
            onDismissRequest = { if (!busy) confirming = null },
            title = { Text("Revoke direct invitation?") },
            text = { Text("The invitation to ${invitation.recipient.displayName} will stop working.") },
            confirmButton = {
                WatchDangerButton("Revoke", busy = busy, onClick = {
                    if (!busy) {
                        busy = true
                        scope.launch {
                            try {
                                repository.revoke(roomId, invitation.id)
                                onFeedback("Direct invitation revoked.", false)
                            } catch (e: CancellationException) {
                                throw e
                            } catch (e: Exception) {
                                onFeedback(e.message ?: "The invitation change could not be confirmed.", true)
                            } finally {
                                confirming = null
                                busy = false
                                reload++
                            }
                        }
                    }
                })
            },
            dismissButton = { TextButton(onClick = { confirming = null }, enabled = !busy) { Text("Cancel") } },
        )
    }
}

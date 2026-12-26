package com.watch.app.feature.rooms

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.watch.app.core.contracts.RoomSummary
import com.watch.app.core.contracts.TargetedInvitation
import com.watch.app.core.design.WatchBanner
import com.watch.app.core.design.WatchEmptyState
import com.watch.app.core.design.WatchIcon
import com.watch.app.core.design.WatchIcons
import com.watch.app.core.design.WatchPrimaryButton
import com.watch.app.core.design.WatchSecondaryButton
import com.watch.app.core.design.WatchSurfaceCard
import com.watch.app.core.design.WatchTextField
import com.watch.app.core.design.WatchTokens
import com.watch.app.core.network.ApiException
import kotlinx.coroutines.launch

@Composable
fun RoomsListScreen(
    repository: RoomsRepository,
    openCreateInitially: Boolean = false,
    prefillTitle: String? = null,
    prefillUrl: String? = null,
    onOpenRoom: (String) -> Unit,
    onOpenJoinInvite: () -> Unit,
) {
    val scope = rememberCoroutineScope()
    var rooms by remember { mutableStateOf<List<RoomSummary>>(emptyList()) }
    var invitations by remember { mutableStateOf<List<TargetedInvitation>>(emptyList()) }
    var loading by remember { mutableStateOf(true) }
    var message by remember { mutableStateOf<String?>(null) }
    var isError by remember { mutableStateOf(false) }

    var showCreateDialog by remember(openCreateInitially, prefillTitle, prefillUrl) {
        mutableStateOf(openCreateInitially || prefillTitle != null || prefillUrl != null)
    }
    var passwordPromptInvite by remember { mutableStateOf<TargetedInvitation?>(null) }

    fun refresh() {
        scope.launch {
            loading = true
            try {
                rooms = repository.listRooms()
                invitations = runCatching { repository.listTargetedInvitations() }.getOrDefault(emptyList())
            } catch (e: ApiException) {
                message = e.message
                isError = true
            } finally {
                loading = false
            }
        }
    }

    LaunchedEffect(Unit) { refresh() }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(horizontal = 16.dp, vertical = 12.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text("Rooms", style = MaterialTheme.typography.headlineLarge)
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                WatchSecondaryButton(text = "Join", leadingIcon = WatchIcons.Link01, onClick = onOpenJoinInvite)
                WatchPrimaryButton(text = "Create", leadingIcon = WatchIcons.PlusSign, onClick = { showCreateDialog = true })
            }
        }

        if (message != null) {
            WatchBanner(message = message!!, isError = isError)
        }

        if (loading) {
            Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                CircularProgressIndicator(color = WatchTokens.colorTextPrimary)
            }
        } else if (rooms.isEmpty() && invitations.isEmpty()) {
            WatchEmptyState(
                title = "No rooms yet",
                description = "Create a private room or join with an invitation link.",
                icon = WatchIcons.MeetingRoom,
                actionLabel = "Create room",
                onAction = { showCreateDialog = true },
            )
        } else {
            LazyColumn(
                modifier = Modifier.fillMaxSize(),
                contentPadding = PaddingValues(bottom = 16.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                if (invitations.isNotEmpty()) {
                    item {
                        Text("Room invitations", style = MaterialTheme.typography.titleMedium, color = WatchTokens.colorTextSecondary)
                    }
                    items(invitations, key = { it.id }) { invite ->
                        WatchSurfaceCard {
                            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                Text(invite.roomName, style = MaterialTheme.typography.titleMedium)
                                val inviter = invite.inviterDisplayName.ifBlank { "@${invite.inviterUsername}" }
                                Text(
                                    text = buildString {
                                        append("Invited by $inviter")
                                        if (invite.roomLocked) append(" · Room currently locked")
                                        if (invite.passwordProtected) append(" · Password required")
                                    },
                                    style = MaterialTheme.typography.bodySmall,
                                    color = WatchTokens.colorTextMuted,
                                )
                                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    WatchPrimaryButton(
                                        text = "Accept",
                                        enabled = !invite.roomLocked,
                                        onClick = {
                                            if (invite.passwordProtected) {
                                                passwordPromptInvite = invite
                                            } else {
                                                scope.launch {
                                                    runCatching { repository.acceptTargetedInvitation(invite.id) }
                                                        .onSuccess { onOpenRoom(it.id) }
                                                        .onFailure { message = it.message; isError = true }
                                                }
                                            }
                                        },
                                    )
                                    WatchSecondaryButton(
                                        text = "Decline",
                                        onClick = {
                                            scope.launch {
                                                runCatching { repository.declineTargetedInvitation(invite.id) }
                                                    .onSuccess { refresh() }
                                                    .onFailure { message = it.message; isError = true }
                                            }
                                        },
                                    )
                                }
                            }
                        }
                    }
                }

                if (rooms.isNotEmpty()) {
                    item {
                        Text("Your rooms", style = MaterialTheme.typography.titleMedium, color = WatchTokens.colorTextSecondary)
                    }
                    items(rooms, key = { it.id }) { room ->
                        WatchSurfaceCard(
                            elevated = true,
                            modifier = Modifier.clickable { onOpenRoom(room.id) },
                        ) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(10.dp),
                            ) {
                                IconButton(
                                    onClick = {
                                        scope.launch {
                                            runCatching { repository.toggleFavorite(room.id, !room.isFavorite) }
                                                .onSuccess { refresh() }
                                                .onFailure { message = it.message; isError = true }
                                        }
                                    },
                                ) {
                                    WatchIcon(
                                        icon = WatchIcons.Star,
                                        contentDescription = if (room.isFavorite) "Remove favorite" else "Favorite room",
                                        size = 20.dp,
                                        tint = if (room.isFavorite) WatchTokens.colorAccent else WatchTokens.colorTextMuted,
                                    )
                                }
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(
                                        room.name,
                                        style = MaterialTheme.typography.titleMedium,
                                        fontWeight = FontWeight.SemiBold,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis,
                                    )
                                    Text(
                                        "${room.memberCount}/${room.maxMembers} members · ${room.role}" +
                                            if (room.passwordProtected) " · Password" else "",
                                        style = MaterialTheme.typography.bodySmall,
                                        color = WatchTokens.colorTextMuted,
                                    )
                                }
                                WatchIcon(WatchIcons.ArrowRight01, null, size = 18.dp, tint = WatchTokens.colorTextMuted)
                            }
                        }
                    }
                }
            }
        }
    }

    if (showCreateDialog) {
        CreateRoomDialog(
            initialTitle = prefillTitle.orEmpty(),
            initialUrl = prefillUrl.orEmpty(),
            onDismiss = { showCreateDialog = false },
            onCreate = { name, url, title ->
                scope.launch {
                    try {
                        val created = repository.createRoom(name, url, title)
                        showCreateDialog = false
                        onOpenRoom(created.id)
                    } catch (e: ApiException) {
                        message = e.message
                        isError = true
                    }
                }
            },
        )
    }

    if (passwordPromptInvite != null) {
        val inv = passwordPromptInvite!!
        var pwd by remember { mutableStateOf("") }
        AlertDialog(
            onDismissRequest = { passwordPromptInvite = null },
            containerColor = WatchTokens.colorSurface,
            title = { Text("Enter room password") },
            text = {
                WatchTextField(
                    value = pwd,
                    onValueChange = { pwd = it },
                    label = "Password for ${inv.roomName}",
                    visualTransformation = PasswordVisualTransformation(),
                )
            },
            confirmButton = {
                WatchPrimaryButton(
                    text = "Join",
                    onClick = {
                        scope.launch {
                            runCatching { repository.acceptTargetedInvitation(inv.id, pwd) }
                                .onSuccess {
                                    passwordPromptInvite = null
                                    onOpenRoom(it.id)
                                }
                                .onFailure { message = it.message; isError = true }
                        }
                    },
                )
            },
            dismissButton = {
                TextButton(onClick = { passwordPromptInvite = null }) { Text("Cancel") }
            },
        )
    }
}

@Composable
private fun CreateRoomDialog(
    initialTitle: String,
    initialUrl: String,
    onDismiss: () -> Unit,
    onCreate: (name: String, initialUrl: String?, initialTitle: String?) -> Unit,
) {
    var name by remember(initialTitle) { mutableStateOf(initialTitle) }
    var sourceUrl by remember(initialUrl) { mutableStateOf(initialUrl) }
    var sourceTitle by remember { mutableStateOf("") }

    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = WatchTokens.colorSurface,
        title = { Text("Create room") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                WatchTextField(value = name, onValueChange = { name = it }, label = "Room name (1–80 chars)")
                WatchTextField(
                    value = sourceUrl,
                    onValueChange = { sourceUrl = it },
                    label = "Optional initial video URL",
                    placeholder = "https://…",
                )
                if (sourceUrl.isNotBlank()) {
                    WatchTextField(
                        value = sourceTitle,
                        onValueChange = { sourceTitle = it },
                        label = "Optional video title",
                    )
                }
            }
        },
        confirmButton = {
            WatchPrimaryButton(
                text = "Create room",
                enabled = name.trim().isNotEmpty(),
                onClick = { onCreate(name, sourceUrl.takeIf { it.isNotBlank() }, sourceTitle.takeIf { it.isNotBlank() }) },
            )
        },
        dismissButton = {
            TextButton(onClick = onDismiss) { Text("Cancel", color = WatchTokens.colorTextSecondary) }
        },
    )
}

package com.watch.app.feature.rooms

import com.watch.app.core.design.WatchColors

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
import androidx.compose.runtime.mutableIntStateOf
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
import java.time.ZoneId

@Composable
fun RoomsListScreen(
    repository: RoomsRepository,
    viewerId: String,
    openCreateInitially: Boolean = false,
    scheduleInitially: Boolean = false,
    prefillTitle: String? = null,
    prefillUrl: String? = null,
    onOpenRoom: (String) -> Unit,
    onOpenJoinInvite: () -> Unit,
) {
    val scope = rememberCoroutineScope()
    var rooms by remember(viewerId) { mutableStateOf(RoomListRefreshCache.read(viewerId).orEmpty()) }
    var refreshVersion by remember(viewerId) { mutableIntStateOf(0) }
    var invitations by remember { mutableStateOf<List<TargetedInvitation>>(emptyList()) }
    var loading by remember(viewerId) { mutableStateOf(RoomListRefreshCache.read(viewerId) == null) }
    var message by remember { mutableStateOf<String?>(null) }
    var isError by remember { mutableStateOf(false) }

    var showCreateDialog by remember(openCreateInitially, prefillTitle, prefillUrl) {
        mutableStateOf(openCreateInitially || prefillTitle != null || prefillUrl != null)
    }
    var passwordPromptInvite by remember { mutableStateOf<TargetedInvitation?>(null) }
    var createdRoomId by remember { mutableStateOf<String?>(null) }
    var createBusy by remember { mutableStateOf(false) }
    var createError by remember { mutableStateOf<String?>(null) }

    fun refresh() {
        val version = ++refreshVersion
        scope.launch {
            if (RoomListRefreshCache.read(viewerId) == null && rooms.isEmpty()) loading = true
            message = null
            try {
                val updated = repository.listRooms()
                if (version != refreshVersion) return@launch
                rooms = updated
                RoomListRefreshCache.write(viewerId, updated)
                val invites = runCatching { repository.listTargetedInvitations() }.getOrDefault(emptyList())
                if (version == refreshVersion) invitations = invites
            } catch (e: ApiException) {
                if (version != refreshVersion) return@launch
                if (e.status == 401 || e.status == 403) {
                    RoomListRefreshCache.clear(viewerId)
                    rooms = emptyList()
                    invitations = emptyList()
                }
                message = e.message
                isError = true
            } finally {
                if (version == refreshVersion) loading = false
            }
        }
    }

    LaunchedEffect(viewerId) { refresh() }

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
                        Text("Room invitations", style = MaterialTheme.typography.titleMedium, color = WatchColors.textSecondary)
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
                                    color = WatchColors.textMuted,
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
                        Text("Your rooms", style = MaterialTheme.typography.titleMedium, color = WatchColors.textSecondary)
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
                                                .onSuccess { updated ->
                                                    rooms = rooms.map { if (it.id == updated.id) updated else it }
                                                        .sortedWith(compareByDescending<RoomSummary> { it.isFavorite }.thenByDescending { it.createdAt })
                                                    RoomListRefreshCache.write(viewerId, rooms)
                                                    refresh()
                                                }
                                                .onFailure { message = it.message; isError = true }
                                        }
                                    },
                                ) {
                                    WatchIcon(
                                        icon = WatchIcons.Star,
                                        contentDescription = if (room.isFavorite) "Remove favorite" else "Favorite room",
                                        size = 20.dp,
                                        tint = if (room.isFavorite) WatchTokens.colorAccent else WatchColors.textMuted,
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
                                        color = WatchColors.textMuted,
                                    )
                                }
                                if (room.unreadCount > 0) {
                                    Text(
                                        if (room.unreadCount > 99) "99+" else room.unreadCount.toString(),
                                        style = MaterialTheme.typography.labelMedium,
                                        color = WatchTokens.colorAccent,
                                        fontWeight = FontWeight.SemiBold,
                                    )
                                }
                                WatchIcon(WatchIcons.ArrowRight01, null, size = 18.dp, tint = WatchColors.textMuted)
                            }
                        }
                    }
                }
            }
        }
    }

    if (showCreateDialog) {
        CreateRoomDialog(
            scheduleInitially = scheduleInitially,
            initialTitle = prefillTitle.orEmpty(),
            initialUrl = prefillUrl.orEmpty(),
            created = createdRoomId != null,
            busy = createBusy,
            error = createError,
            onDismiss = {
                if (!createBusy) {
                    val roomId = createdRoomId
                    showCreateDialog = false
                    createdRoomId = null
                    createError = null
                    if (roomId != null) onOpenRoom(roomId)
                }
            },
            onCreate = { input ->
                if (createBusy) return@CreateRoomDialog
                createBusy = true
                createError = null
                scope.launch {
                    try {
                        val roomId = createdRoomId ?: repository.createRoom(
                            input.name, input.sourceUrl, input.sourceTitle, input.temporary,
                        ).id.also { createdRoomId = it }
                        if (input.screeningStartsAt != null && input.screeningTitle != null) {
                            val instant = input.screeningStartsAt.atZone(ZoneId.systemDefault()).toInstant()
                            repository.createScreening(roomId, input.screeningTitle, instant.toString())
                        }
                        showCreateDialog = false
                        createdRoomId = null
                        onOpenRoom(roomId)
                    } catch (e: Exception) {
                        createError = if (createdRoomId != null) {
                            "Room created. Screening could not be scheduled. ${e.message.orEmpty()}"
                        } else {
                            e.message ?: "Could not create room."
                        }
                    } finally {
                        createBusy = false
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

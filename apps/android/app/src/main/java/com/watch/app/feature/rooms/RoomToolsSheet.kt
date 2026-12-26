package com.watch.app.feature.rooms

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material3.Checkbox
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberModalBottomSheetState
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
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.watch.app.core.contracts.Friend
import com.watch.app.core.contracts.FriendBookResponse
import com.watch.app.core.contracts.RoomActivityEvent
import com.watch.app.core.contracts.RoomBanEntry
import com.watch.app.core.contracts.RoomDetailsResponse
import com.watch.app.core.contracts.RoomInvite
import com.watch.app.core.contracts.RoomMessageReport
import com.watch.app.core.contracts.RoomScreening
import com.watch.app.core.contracts.RoomWatchlistItem
import com.watch.app.core.design.WatchBanner
import com.watch.app.core.design.WatchDangerButton
import com.watch.app.core.design.WatchPrimaryButton
import com.watch.app.core.design.WatchSecondaryButton
import com.watch.app.core.design.WatchSurfaceCard
import com.watch.app.core.design.WatchTextField
import com.watch.app.core.design.WatchTokens
import com.watch.app.core.network.WatchHttpClient
import kotlinx.coroutines.launch
import java.time.Instant

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun RoomToolsSheet(
    details: RoomDetailsResponse,
    currentUserId: String,
    repository: RoomsRepository,
    httpClient: WatchHttpClient,
    onRefreshRoom: () -> Unit,
    onLeftRoom: () -> Unit,
    onAddWatchlistItemToQueue: (url: String, title: String) -> Unit,
    onDismiss: () -> Unit,
) {
    val isOwner = details.room.role.equals("owner", ignoreCase = true)
    val tabs = remember(isOwner) {
        buildList {
            add("Invites")
            add("Watchlist")
            add("Screenings")
            add("Activity")
            if (isOwner) {
                add("Bans")
                add("Reports")
            }
            add("Settings")
        }
    }
    var selectedTab by remember { mutableStateOf("Invites") }
    var statusMsg by remember { mutableStateOf<String?>(null) }
    var isError by remember { mutableStateOf(false) }

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
        containerColor = WatchTokens.colorSurface,
        contentColor = WatchTokens.colorTextPrimary,
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .heightIn(max = 620.dp)
                .padding(horizontal = 16.dp)
                .padding(bottom = 20.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Text("Room tools", style = MaterialTheme.typography.headlineMedium)

            Row(
                modifier = Modifier.horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                tabs.forEach { tab ->
                    FilterChip(
                        selected = selectedTab == tab,
                        onClick = { selectedTab = tab; statusMsg = null },
                        label = { Text(tab) },
                    )
                }
            }

            if (statusMsg != null) {
                WatchBanner(message = statusMsg!!, isError = isError)
            }

            when (selectedTab) {
                "Invites" -> InvitesToolPanel(
                    roomId = details.room.id,
                    isOwner = isOwner,
                    locked = details.room.locked,
                    repository = repository,
                    httpClient = httpClient,
                    onFeedback = { m, err -> statusMsg = m; isError = err },
                )
                "Watchlist" -> RoomWatchlistToolPanel(
                    roomId = details.room.id,
                    isOwner = isOwner,
                    currentUserId = currentUserId,
                    repository = repository,
                    onQueueItem = onAddWatchlistItemToQueue,
                    onFeedback = { m, err -> statusMsg = m; isError = err },
                )
                "Screenings" -> RoomScreeningsToolPanel(
                    roomId = details.room.id,
                    roomName = details.room.name,
                    isOwner = isOwner,
                    repository = repository,
                    onFeedback = { m, err -> statusMsg = m; isError = err },
                )
                "Activity" -> RoomActivityToolPanel(details.room.id, repository)
                "Bans" -> RoomBansToolPanel(
                    roomId = details.room.id,
                    repository = repository,
                    onFeedback = { m, err -> statusMsg = m; isError = err; onRefreshRoom() },
                )
                "Reports" -> RoomReportsToolPanel(
                    roomId = details.room.id,
                    repository = repository,
                    onFeedback = { m, err -> statusMsg = m; isError = err },
                )
                "Settings" -> RoomSettingsToolPanel(
                    details = details,
                    currentUserId = currentUserId,
                    isOwner = isOwner,
                    repository = repository,
                    onRefreshRoom = onRefreshRoom,
                    onLeftRoom = {
                        onDismiss()
                        onLeftRoom()
                    },
                    onFeedback = { m, err -> statusMsg = m; isError = err },
                )
            }
        }
    }
}

@Composable
private fun InvitesToolPanel(
    roomId: String,
    isOwner: Boolean,
    locked: Boolean,
    repository: RoomsRepository,
    httpClient: WatchHttpClient,
    onFeedback: (String, Boolean) -> Unit,
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var activeInvites by remember { mutableStateOf<List<RoomInvite>>(emptyList()) }
    var friends by remember { mutableStateOf<List<Friend>>(emptyList()) }
    var allowGuests by remember { mutableStateOf(true) }
    var expiresMinutes by remember { mutableStateOf("1440") }
    var maxUses by remember { mutableStateOf("5") }
    var createdLink by remember { mutableStateOf<String?>(null) }

    fun load() {
        scope.launch {
            if (isOwner) {
                activeInvites = runCatching { repository.listActiveInvites(roomId) }.getOrDefault(emptyList())
                friends = runCatching { httpClient.get<FriendBookResponse>("/friends").friends }.getOrDefault(emptyList())
            }
        }
    }
    LaunchedEffect(roomId, isOwner) { load() }

    LazyColumn(
        contentPadding = PaddingValues(bottom = 16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        if (!isOwner) {
            item { Text("Only the room owner can create and manage invitations.", color = WatchTokens.colorTextSecondary) }
        } else {
            item {
                WatchSurfaceCard {
                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        Text("Create invite link", style = MaterialTheme.typography.titleMedium)
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Checkbox(checked = allowGuests, onCheckedChange = { allowGuests = it })
                            Text("Allow guest viewing without an account")
                        }
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            WatchTextField(
                                value = expiresMinutes,
                                onValueChange = { expiresMinutes = it },
                                label = "Expires (mins)",
                                modifier = Modifier.weight(1f),
                            )
                            WatchTextField(
                                value = maxUses,
                                onValueChange = { maxUses = it },
                                label = "Max uses (1-50)",
                                modifier = Modifier.weight(1f),
                            )
                        }
                        WatchPrimaryButton(
                            text = if (locked) "Unlock room to invite" else "Create invite link",
                            enabled = !locked,
                            onClick = {
                                scope.launch {
                                    val exp = expiresMinutes.toIntOrNull()?.coerceIn(1, 10080) ?: 1440
                                    val uses = maxUses.toIntOrNull()?.coerceIn(1, 50) ?: 5
                                    runCatching { repository.createInviteLink(roomId, exp, uses, allowGuests) }
                                        .onSuccess { inv ->
                                            createdLink = inv.inviteUrl
                                            val cm = context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                                            cm.setPrimaryClip(ClipData.newPlainText("Watch invite", inv.inviteUrl))
                                            onFeedback("Invite link created and copied.", false)
                                            load()
                                        }
                                        .onFailure { onFeedback(it.message ?: "Failed to create invite.", true) }
                                }
                            },
                            modifier = Modifier.fillMaxWidth(),
                        )
                        if (createdLink != null) {
                            Text(createdLink!!, style = MaterialTheme.typography.bodySmall, color = WatchTokens.colorAccent)
                        }
                    }
                }
            }
            if (friends.isNotEmpty()) {
                item { Text("Invite a friend directly", style = MaterialTheme.typography.titleMedium) }
                items(friends, key = { it.id }) { friend ->
                    WatchSurfaceCard {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween) {
                            Column(Modifier.weight(1f)) {
                                Text(friend.displayName, fontWeight = FontWeight.Medium)
                                Text("@${friend.username}", style = MaterialTheme.typography.bodySmall, color = WatchTokens.colorTextMuted)
                            }
                            WatchSecondaryButton(
                                text = "Invite",
                                enabled = !locked,
                                onClick = {
                                    scope.launch {
                                        runCatching { repository.createTargetedInvitation(roomId, friend.id) }
                                            .onSuccess { onFeedback("Sent invite to @${friend.username}.", false) }
                                            .onFailure { onFeedback(it.message ?: "Failed to send invite.", true) }
                                    }
                                },
                            )
                        }
                    }
                }
            }
            if (activeInvites.isNotEmpty()) {
                item { Text("Active links", style = MaterialTheme.typography.titleMedium) }
                items(activeInvites, key = { it.id }) { inv ->
                    WatchSurfaceCard {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween) {
                            Column(Modifier.weight(1f)) {
                                Text("Uses ${inv.uses}/${inv.maxUses ?: "?"}" + if (inv.allowGuests) " · Guests OK" else "")
                                Text("Expires ${inv.expiresAt.take(16)}", style = MaterialTheme.typography.bodySmall, color = WatchTokens.colorTextMuted)
                            }
                            WatchDangerButton(
                                text = "Revoke",
                                onClick = {
                                    scope.launch {
                                        runCatching { repository.revokeInvite(roomId, inv.id) }
                                            .onSuccess { load(); onFeedback("Invite revoked.", false) }
                                            .onFailure { onFeedback(it.message ?: "Revoke failed.", true) }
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

@Composable
private fun RoomWatchlistToolPanel(
    roomId: String,
    isOwner: Boolean,
    currentUserId: String,
    repository: RoomsRepository,
    onQueueItem: (String, String) -> Unit,
    onFeedback: (String, Boolean) -> Unit,
) {
    val scope = rememberCoroutineScope()
    var items by remember { mutableStateOf<List<RoomWatchlistItem>>(emptyList()) }
    var url by remember { mutableStateOf("") }
    var title by remember { mutableStateOf("") }

    fun load() {
        scope.launch {
            items = runCatching { repository.listRoomWatchlist(roomId).items }.getOrDefault(emptyList())
        }
    }
    LaunchedEffect(roomId) { load() }

    LazyColumn(contentPadding = PaddingValues(bottom = 16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        item {
            WatchSurfaceCard {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    WatchTextField(value = url, onValueChange = { url = it }, label = "Media or catalog URL")
                    WatchTextField(value = title, onValueChange = { title = it }, label = "Title")
                    WatchPrimaryButton(
                        text = "Add to room watchlist",
                        onClick = {
                            scope.launch {
                                runCatching { repository.addRoomWatchlistItem(roomId, url.trim(), title.trim()) }
                                    .onSuccess { url = ""; title = ""; load(); onFeedback("Added to watchlist.", false) }
                                    .onFailure { onFeedback(it.message ?: "Could not add item.", true) }
                            }
                        },
                        modifier = Modifier.fillMaxWidth(),
                    )
                }
            }
        }
        items(items, key = { it.id }) { item ->
            val isCatalog = item.sourceUrl.contains("themoviedb.org", ignoreCase = true) || item.sourceUrl.contains("tmdb.org", ignoreCase = true)
            WatchSurfaceCard {
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text(item.title, fontWeight = FontWeight.SemiBold)
                    Text(
                        if (isCatalog) "TMDB catalog link (metadata only)" else item.sourceUrl,
                        style = MaterialTheme.typography.bodySmall,
                        color = WatchTokens.colorTextMuted,
                    )
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        if (isOwner && !isCatalog) {
                            WatchPrimaryButton(
                                text = "Queue",
                                onClick = { onQueueItem(item.sourceUrl, item.title) },
                            )
                        }
                        if (isOwner || item.addedByUserId.equals(currentUserId, ignoreCase = true)) {
                            WatchSecondaryButton(
                                text = "Remove",
                                onClick = {
                                    scope.launch {
                                        runCatching { repository.removeRoomWatchlistItem(roomId, item.id) }
                                            .onSuccess { load() }
                                            .onFailure { onFeedback(it.message ?: "Remove failed.", true) }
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

@Composable
private fun RoomScreeningsToolPanel(
    roomId: String,
    roomName: String,
    isOwner: Boolean,
    repository: RoomsRepository,
    onFeedback: (String, Boolean) -> Unit,
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var screenings by remember { mutableStateOf<List<RoomScreening>>(emptyList()) }
    var title by remember { mutableStateOf("") }
    var hoursFromNow by remember { mutableStateOf("24") }

    fun load() {
        scope.launch { screenings = runCatching { repository.listScreenings(roomId) }.getOrDefault(emptyList()) }
    }
    LaunchedEffect(roomId) { load() }

    LazyColumn(contentPadding = PaddingValues(bottom = 16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        if (isOwner) {
            item {
                WatchSurfaceCard {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text("Schedule screening", style = MaterialTheme.typography.titleMedium)
                        WatchTextField(value = title, onValueChange = { title = it }, label = "Screening title")
                        WatchTextField(value = hoursFromNow, onValueChange = { hoursFromNow = it }, label = "Hours from now")
                        WatchPrimaryButton(
                            text = "Schedule",
                            onClick = {
                                val hrs = (hoursFromNow.toLongOrNull() ?: 24L).coerceIn(1L, 24L * 365L)
                                val iso = Instant.now().plusSeconds(hrs * 3600).toString()
                                scope.launch {
                                    runCatching { repository.createScreening(roomId, title.trim(), iso) }
                                        .onSuccess { title = ""; load(); onFeedback("Screening scheduled.", false) }
                                        .onFailure { onFeedback(it.message ?: "Could not schedule.", true) }
                                }
                            },
                            modifier = Modifier.fillMaxWidth(),
                        )
                    }
                }
            }
        }
        items(screenings, key = { it.id }) { s ->
            WatchSurfaceCard {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(s.title, fontWeight = FontWeight.SemiBold)
                    Text("${s.startsAt.take(16).replace('T', ' ')} UTC · ${s.status}", style = MaterialTheme.typography.bodySmall, color = WatchTokens.colorTextSecondary)
                    Text("Going: ${s.counts["going"] ?: 0} · Maybe: ${s.counts["maybe"] ?: 0}", style = MaterialTheme.typography.bodySmall, color = WatchTokens.colorTextMuted)
                    if (s.status == "scheduled") {
                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            listOf("going" to "Going", "maybe" to "Maybe", "declined" to "Decline").forEach { (value, label) ->
                                FilterChip(
                                    selected = s.rsvp == value,
                                    onClick = {
                                        scope.launch {
                                            runCatching { repository.rsvpScreening(roomId, s.id, value) }
                                                .onSuccess { load() }
                                        }
                                    },
                                    label = { Text(label) },
                                )
                            }
                        }
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            TextButton(onClick = {
                                val share = Intent(Intent.ACTION_SEND).apply {
                                    type = "text/plain"
                                    putExtra(Intent.EXTRA_SUBJECT, "Watch Screening: ${s.title}")
                                    putExtra(Intent.EXTRA_TEXT, "$roomName — ${s.title} at ${s.startsAt}")
                                }
                                context.startActivity(Intent.createChooser(share, "Share screening"))
                            }) {
                                Text("Share", color = WatchTokens.colorTextPrimary)
                            }
                            if (isOwner) {
                                WatchDangerButton(text = "Cancel", onClick = {
                                    scope.launch {
                                        runCatching { repository.cancelScreening(roomId, s.id) }.onSuccess { load() }
                                    }
                                })
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun RoomActivityToolPanel(roomId: String, repository: RoomsRepository) {
    val scope = rememberCoroutineScope()
    var events by remember { mutableStateOf<List<RoomActivityEvent>>(emptyList()) }
    LaunchedEffect(roomId) {
        scope.launch { events = runCatching { repository.listActivity(roomId).events }.getOrDefault(emptyList()) }
    }
    LazyColumn(contentPadding = PaddingValues(bottom = 16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        items(events, key = { it.id }) { ev ->
            WatchSurfaceCard {
                val actor = ev.actor?.displayName ?: "System"
                val subject = ev.subject?.displayName?.let { " → $it" } ?: ""
                Text("${ev.type.replace('_', ' ')}: $actor$subject", fontWeight = FontWeight.Medium)
                Text(ev.createdAt.take(19).replace('T', ' '), style = MaterialTheme.typography.bodySmall, color = WatchTokens.colorTextMuted)
            }
        }
    }
}

@Composable
private fun RoomBansToolPanel(
    roomId: String,
    repository: RoomsRepository,
    onFeedback: (String, Boolean) -> Unit,
) {
    val scope = rememberCoroutineScope()
    var bans by remember { mutableStateOf<List<RoomBanEntry>>(emptyList()) }
    fun load() {
        scope.launch { bans = runCatching { repository.listBans(roomId).bans }.getOrDefault(emptyList()) }
    }
    LaunchedEffect(roomId) { load() }
    LazyColumn(contentPadding = PaddingValues(bottom = 16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        if (bans.isEmpty()) {
            item { Text("No banned users in this room.", color = WatchTokens.colorTextSecondary) }
        }
        items(bans, key = { it.userId }) { ban ->
            WatchSurfaceCard {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween) {
                    Column(Modifier.weight(1f)) {
                        Text(ban.displayName, fontWeight = FontWeight.Medium)
                        Text("@${ban.username}", style = MaterialTheme.typography.bodySmall, color = WatchTokens.colorTextMuted)
                    }
                    WatchSecondaryButton(
                        text = "Unban",
                        onClick = {
                            scope.launch {
                                runCatching { repository.unbanMember(roomId, ban.userId) }
                                    .onSuccess { load(); onFeedback("Unbanned @${ban.username}.", false) }
                                    .onFailure { onFeedback(it.message ?: "Unban failed.", true) }
                            }
                        },
                    )
                }
            }
        }
    }
}

@Composable
private fun RoomReportsToolPanel(
    roomId: String,
    repository: RoomsRepository,
    onFeedback: (String, Boolean) -> Unit,
) {
    val scope = rememberCoroutineScope()
    var reports by remember { mutableStateOf<List<RoomMessageReport>>(emptyList()) }
    fun load() {
        scope.launch { reports = runCatching { repository.listReports(roomId).reports }.getOrDefault(emptyList()) }
    }
    LaunchedEffect(roomId) { load() }
    LazyColumn(contentPadding = PaddingValues(bottom = 16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        if (reports.isEmpty()) {
            item { Text("No open message reports.", color = WatchTokens.colorTextSecondary) }
        }
        items(reports, key = { it.id }) { report ->
            var escalateNote by remember { mutableStateOf("") }
            WatchSurfaceCard {
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text("Reason: ${report.reason}", fontWeight = FontWeight.SemiBold)
                    report.messagePreview?.let { Text("“$it”", style = MaterialTheme.typography.bodySmall) }
                    report.details?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = WatchTokens.colorTextSecondary) }
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        WatchPrimaryButton(text = "Resolve", onClick = {
                            scope.launch {
                                runCatching { repository.reviewReport(roomId, report.id, "resolved") }
                                    .onSuccess { load(); onFeedback("Report resolved.", false) }
                            }
                        })
                        WatchSecondaryButton(text = "Dismiss", onClick = {
                            scope.launch {
                                runCatching { repository.reviewReport(roomId, report.id, "dismissed") }
                                    .onSuccess { load(); onFeedback("Report dismissed.", false) }
                            }
                        })
                    }
                    WatchTextField(value = escalateNote, onValueChange = { escalateNote = it }, label = "Escalation note (optional)")
                    WatchSecondaryButton(
                        text = "Escalate to platform",
                        enabled = escalateNote.trim().isNotEmpty(),
                        onClick = {
                            scope.launch {
                                runCatching { repository.escalateReport(roomId, report.id, escalateNote.trim()) }
                                    .onSuccess { onFeedback("Escalated to platform review.", false) }
                                    .onFailure { onFeedback(it.message ?: "Escalation failed.", true) }
                            }
                        },
                    )
                }
            }
        }
    }
}

@Composable
private fun RoomSettingsToolPanel(
    details: RoomDetailsResponse,
    currentUserId: String,
    isOwner: Boolean,
    repository: RoomsRepository,
    onRefreshRoom: () -> Unit,
    onLeftRoom: () -> Unit,
    onFeedback: (String, Boolean) -> Unit,
) {
    val scope = rememberCoroutineScope()
    var name by remember(details.room.id) { mutableStateOf(details.room.name) }
    var description by remember(details.room.id) { mutableStateOf(details.room.description) }
    var capacityText by remember(details.room.maxMembers) { mutableStateOf(details.room.maxMembers.toString()) }
    var newPassword by remember { mutableStateOf("") }
    var clearUsername by remember { mutableStateOf("") }
    var memberPlaybackEnabled by remember { mutableStateOf(false) }
    var chatEnabled by remember { mutableStateOf(true) }

    LaunchedEffect(details.room.id) {
        runCatching { repository.getPlaybackPermissions(details.room.id) }
            .onSuccess { memberPlaybackEnabled = it.memberPlaybackEnabled }
        runCatching { repository.getChatPermissions(details.room.id) }
            .onSuccess { chatEnabled = it.chatEnabled }
    }

    LazyColumn(contentPadding = PaddingValues(bottom = 16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        if (isOwner) {
            item {
                WatchSurfaceCard {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text("Room details", style = MaterialTheme.typography.titleMedium)
                        WatchTextField(value = name, onValueChange = { name = it }, label = "Name")
                        WatchTextField(value = description, onValueChange = { description = it }, label = "Description", singleLine = false, maxLines = 3)
                        WatchPrimaryButton(
                            text = "Save details",
                            onClick = {
                                scope.launch {
                                    runCatching { repository.updateMetadata(details.room.id, name.trim(), description.trim()) }
                                        .onSuccess { onRefreshRoom(); onFeedback("Room details updated.", false) }
                                        .onFailure { onFeedback(it.message ?: "Update failed.", true) }
                                }
                            },
                            modifier = Modifier.fillMaxWidth(),
                        )
                    }
                }
            }
            item {
                WatchSurfaceCard {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text("Access, Permissions & Capacity", style = MaterialTheme.typography.titleMedium)
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                            Text("Lock room (block new joins)")
                            Switch(checked = details.room.locked, onCheckedChange = { locked ->
                                scope.launch {
                                    runCatching { repository.setLocked(details.room.id, locked) }
                                        .onSuccess { onRefreshRoom(); onFeedback(if (locked) "Room locked." else "Room unlocked.", false) }
                                        .onFailure { onFeedback(it.message ?: "Failed.", true) }
                                }
                            })
                        }
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                            Text("Members can control playback")
                            Switch(checked = memberPlaybackEnabled, onCheckedChange = { enabled ->
                                scope.launch {
                                    runCatching { repository.setPlaybackPermissions(details.room.id, enabled) }
                                        .onSuccess { memberPlaybackEnabled = it.memberPlaybackEnabled }
                                }
                            })
                        }
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                            Text("Room chat enabled")
                            Switch(checked = chatEnabled, onCheckedChange = { enabled ->
                                scope.launch {
                                    runCatching { repository.setChatPermissions(details.room.id, enabled) }
                                        .onSuccess { chatEnabled = it.chatEnabled }
                                }
                            })
                        }
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                            WatchTextField(value = capacityText, onValueChange = { capacityText = it }, label = "Max members (2-50)", modifier = Modifier.weight(1f))
                            WatchSecondaryButton(text = "Set", onClick = {
                                val cap = capacityText.toIntOrNull()
                                if (cap == null || cap !in 2..50) {
                                    onFeedback("Enter a limit from 2 to 50.", true)
                                } else {
                                    scope.launch {
                                        runCatching { repository.setCapacity(details.room.id, cap) }
                                            .onSuccess { onRefreshRoom(); onFeedback("Capacity updated.", false) }
                                            .onFailure { onFeedback(it.message ?: "Failed.", true) }
                                    }
                                }
                            })
                        }
                        WatchTextField(value = newPassword, onValueChange = { newPassword = it }, label = "Room password (blank to clear)")
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            WatchSecondaryButton(text = "Set password", onClick = {
                                scope.launch {
                                    runCatching { repository.setPassword(details.room.id, newPassword.takeIf { it.isNotEmpty() }) }
                                        .onSuccess { newPassword = ""; onRefreshRoom(); onFeedback("Password updated.", false) }
                                        .onFailure { onFeedback(it.message ?: "Failed.", true) }
                                }
                            })
                            if (details.room.passwordProtected) {
                                WatchDangerButton(text = "Remove password", onClick = {
                                    scope.launch {
                                        runCatching { repository.setPassword(details.room.id, null) }
                                            .onSuccess { onRefreshRoom(); onFeedback("Password removed.", false) }
                                    }
                                })
                            }
                        }
                    }
                }
            }
            item {
                WatchSurfaceCard {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text("Bulk clear chat", style = MaterialTheme.typography.titleMedium)
                        WatchTextField(value = clearUsername, onValueChange = { clearUsername = it }, label = "Username (blank = entire room)")
                        WatchDangerButton(
                            text = "Clear messages",
                            onClick = {
                                scope.launch {
                                    val target = clearUsername.trim().lowercase().takeIf { it.isNotEmpty() }
                                    runCatching { repository.clearChat(details.room.id, target) }
                                        .onSuccess { onFeedback("Cleared ${it.deletedCount} messages.", false) }
                                        .onFailure { onFeedback(it.message ?: "Failed to clear chat.", true) }
                                }
                            },
                            modifier = Modifier.fillMaxWidth(),
                        )
                    }
                }
            }
            val otherMembers = details.members.filterNot { it.userId.equals(currentUserId, ignoreCase = true) }
            if (otherMembers.isNotEmpty()) {
                item { Text("Transfer ownership", style = MaterialTheme.typography.titleMedium) }
                items(otherMembers, key = { "own:${it.userId}" }) { m ->
                    WatchSurfaceCard {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween) {
                            Text("${m.displayName} (@${m.username})", modifier = Modifier.weight(1f))
                            WatchSecondaryButton(text = "Make owner", onClick = {
                                scope.launch {
                                    runCatching { repository.transferOwnership(details.room.id, m.userId) }
                                        .onSuccess { onRefreshRoom(); onFeedback("Transferred ownership.", false) }
                                        .onFailure { onFeedback(it.message ?: "Transfer failed.", true) }
                                }
                            })
                        }
                    }
                }
            }
        }
        item {
            WatchDangerButton(
                text = "Leave room",
                onClick = {
                    scope.launch {
                        runCatching { repository.leaveRoom(details.room.id) }
                            .onSuccess { onLeftRoom() }
                            .onFailure { onFeedback(it.message ?: "Could not leave room.", true) }
                    }
                },
                modifier = Modifier.fillMaxWidth(),
            )
        }
    }
}

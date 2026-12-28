package com.watch.app.feature.rooms

import com.watch.app.core.design.WatchColors

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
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
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.TextButton
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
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
import com.watch.app.core.contracts.MIN_ROOM_CAPACITY
import com.watch.app.core.contracts.MAX_ROOM_CAPACITY
import com.watch.app.core.contracts.FriendBookResponse
import com.watch.app.core.contracts.RoomActivityEvent
import com.watch.app.core.contracts.RoomBanEntry
import com.watch.app.core.contracts.RoomDetailsResponse
import com.watch.app.core.contracts.RoomInvite
import com.watch.app.core.contracts.RoomMessageReport
import com.watch.app.core.contracts.RoomWatchlistItem
import com.watch.app.core.design.WatchBanner
import com.watch.app.core.design.WatchDangerButton
import com.watch.app.core.design.WatchPrimaryButton
import com.watch.app.core.design.WatchSecondaryButton
import com.watch.app.core.design.WatchSurfaceCard
import com.watch.app.core.design.WatchTextField
import com.watch.app.core.design.WatchTokens
import com.watch.app.feature.library.WatchlistArtworkLoader
import com.watch.app.feature.library.WatchlistRevalidationCache
import com.watch.app.feature.shell.LocalWatchTabDataCache
import com.watch.app.core.contracts.RoomWatchlistResponse
import com.watch.app.core.network.ApiException
import com.watch.app.feature.chat.RoomChatRepository
import com.watch.app.feature.player.RoomBufferingPauseRepository
import com.watch.app.core.network.WatchHttpClient
import kotlinx.coroutines.launch

@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun RoomToolsSheet(
    details: RoomDetailsResponse,
    titleColorState: RoomTitleColorState,
    moderationRevision: Int,
    currentUserId: String,
    repository: RoomsRepository,
    httpClient: WatchHttpClient,
    queueRepository: RoomQueueRepository,
    suggestionsRepository: QueueSuggestionsRepository,
    bufferingPause: RoomBufferingPauseRepository,
    onRefreshRoom: () -> Unit,
    onLeftRoom: () -> Unit,
    onAddWatchlistItemToQueue: (url: String, title: String) -> Unit,
    onDismiss: () -> Unit,
) {
    val isOwner = details.room.role.equals("owner", ignoreCase = true)
    val coverRepository = remember(httpClient) { RoomCoverRepository(httpClient) }
    val moderators = remember(httpClient) { RoomModeratorsRepository(httpClient) }
    val moderationMessages = remember(httpClient) { RoomModerationMessagesRepository(RoomChatRepository(httpClient)) }
    var moderation by remember(details.room.id) { mutableStateOf<RoomModerators?>(null) }
    var moderationError by remember(details.room.id) { mutableStateOf<String?>(null) }
    var moderationAttempt by remember(details.room.id) { mutableIntStateOf(0) }
    LaunchedEffect(details.room.id, moderationRevision, moderationAttempt) {
        try {
            moderation = moderators.get(details.room.id)
            moderationError = null
        } catch (e: kotlinx.coroutines.CancellationException) { throw e }
        catch (e: Exception) {
            moderation = null
            moderationError = e.message ?: "Could not load room moderation."
        }
    }
    val canModerate = isOwner || details.room.isModerator || moderation?.isModerator == true
    val tabs = remember(isOwner, canModerate) {
        buildList {
            if (isOwner) add("Invites")
            add("Watchlist")
            add("Media picks")
            add("Screenings")
            add("Activity")
            add("Cover")
            if (canModerate) add("Moderation")
            if (isOwner) {
                add("Bans")
                add("Reports")
                add("Private link")
            }
            add("Settings")
        }
    }
    var selectedTab by remember(details.room.id, isOwner) { mutableStateOf(if (isOwner) "Invites" else "Watchlist") }
    LaunchedEffect(tabs) { if (selectedTab !in tabs) selectedTab = tabs.first() }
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

            RoomToolsNavigation(tabs, selectedTab) { tab ->
                selectedTab = tab
                statusMsg = null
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
                    members = details.members,
                    repository = repository,
                    httpClient = httpClient,
                    onQueueItem = onAddWatchlistItemToQueue,
                    onFeedback = { m, err -> statusMsg = m; isError = err },
                )
                "Media picks" -> RoomMediaPicksPanel(
                    roomId = details.room.id,
                    httpClient = httpClient,
                    roomsRepository = repository,
                    queueRepository = queueRepository,
                    suggestionsRepository = suggestionsRepository,
                )
                "Screenings" -> RoomScreeningsToolPanel(
                    roomId = details.room.id,
                    roomName = details.room.name,
                    isOwner = isOwner,
                    repository = repository,
                    onFeedback = { m, err -> statusMsg = m; isError = err },
                )
                "Activity" -> RoomActivityToolPanel(details.room.id, repository) { message, error ->
                    statusMsg = message
                    isError = error
                }
                "Cover" -> RoomCoverPanel(details.room.id, coverRepository)
                "Moderation" -> {
                    val access = moderation
                    if (access != null && (access.canManage || access.isModerator)) {
                        RoomModerationPanel(
                            roomId = details.room.id, access = access, moderators = moderators,
                            rooms = repository, messages = moderationMessages,
                            onAccessChanged = { moderation = it }, onRefreshRoom = onRefreshRoom,
                        )
                    } else {
                        moderationError?.let { WatchBanner(message = it, isError = true) }
                        WatchSecondaryButton(text = "Retry moderation", onClick = { moderationAttempt++ })
                    }
                }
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
                "Private link" -> if (isOwner) {
                    val slugRepository = remember(httpClient) { RoomSlugRepository(httpClient) }
                    RoomSlugPanel(roomId = details.room.id, repository = slugRepository)
                }
                "Settings" -> RoomSettingsToolPanel(
                    bufferingPause = bufferingPause,
                    details = details,
                    titleColorState = titleColorState,
                    httpClient = httpClient,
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
    val scope = rememberCoroutineScope()
    var activeInvites by remember(roomId) { mutableStateOf<List<RoomInvite>>(emptyList()) }
    var friends by remember(roomId) { mutableStateOf<List<Friend>>(emptyList()) }
    var createdInvite by remember(roomId) { mutableStateOf<RoomInvite?>(null) }
    var friendsOnly by remember(roomId) { mutableStateOf<Boolean?>(null) }
    var confirmingInvite by remember(roomId) { mutableStateOf<RoomInvite?>(null) }
    var revokingId by remember(roomId) { mutableStateOf<String?>(null) }
    var inviteError by remember(roomId) { mutableStateOf<String?>(null) }
    var loadingInvites by remember(roomId) { mutableStateOf(false) }
    var targetedRefresh by remember(roomId) { mutableIntStateOf(0) }

    fun load() {
        scope.launch {
            if (isOwner) {
                friendsOnly = runCatching { repository.getJoinPermissions(roomId).friendsOnly }.getOrNull()
                loadingInvites = true
                val result = runCatching { repository.listActiveInvites(roomId) }
                result.onSuccess { activeInvites = it; inviteError = null }
                    .onFailure { inviteError = it.message ?: "Could not load active invitation links." }
                loadingInvites = false
                friends = runCatching { httpClient.get<FriendBookResponse>("/friends").friends }.getOrDefault(emptyList())
            }
        }
    }

    fun revokeInvite(inv: RoomInvite) {
        if (revokingId != null) return
        revokingId = inv.id
        scope.launch {
            runCatching { repository.revokeInvite(roomId, inv.id) }
                .onSuccess {
                    if (createdInvite?.id == inv.id) {
                        createdInvite = null
                    }
                    confirmingInvite = null
                    load()
                    onFeedback("Invite revoked.", false)
                }
                .onFailure { onFeedback(it.message ?: "Revoke failed.", true) }
            revokingId = null
        }
    }

    LaunchedEffect(roomId, isOwner) { load() }

    LazyColumn(
        contentPadding = PaddingValues(bottom = 16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        if (!isOwner) {
            item { Text("Only the room owner can create and manage invitations.", color = WatchColors.textSecondary) }
        } else {
            item {
                RoomInviteLinkForm(roomId, locked, friendsOnly, repository, createdInvite, onCreated = {
                    createdInvite = it
                    load()
                }, onFeedback = onFeedback, onRetryPolicy = ::load)
            }
            if (friends.isNotEmpty()) {
                item { Text("Invite a friend directly", style = MaterialTheme.typography.titleMedium) }
                items(friends, key = { it.id }) { friend ->
                    WatchSurfaceCard {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween) {
                            Column(Modifier.weight(1f)) {
                                Text(friend.displayName, fontWeight = FontWeight.Medium)
                                Text("@${friend.username}", style = MaterialTheme.typography.bodySmall, color = WatchColors.textMuted)
                            }
                            WatchSecondaryButton(
                                text = "Invite",
                                enabled = !locked,
                                onClick = {
                                    scope.launch {
                                        runCatching { repository.createTargetedInvitation(roomId, friend.id) }
                                            .onSuccess {
                                                targetedRefresh++
                                                onFeedback("Sent invite to @${friend.username}.", false)
                                            }
                                            .onFailure { onFeedback(it.message ?: "Failed to send invite.", true) }
                                    }
                                },
                            )
                        }
                    }
                }
            }
            item {
                ManagedRoomInvitationsPanel(roomId, httpClient, targetedRefresh, onFeedback)
            }
            item {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Text("Active invitation links", style = MaterialTheme.typography.titleMedium)
                    TextButton(onClick = ::load, enabled = !loadingInvites && revokingId == null) {
                        Text(if (loadingInvites) "Refreshing…" else "Refresh")
                    }
                }
                Text("Revoking a link also ends guest access through it.", style = MaterialTheme.typography.bodySmall, color = WatchColors.textSecondary)
                inviteError?.let { WatchBanner(it, isError = true) }
                if (!loadingInvites && activeInvites.isEmpty() && inviteError == null) Text("No active invitation links yet.")
            }
            if (activeInvites.isNotEmpty()) {
                items(activeInvites, key = { it.id }) { inv ->
                    WatchSurfaceCard {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween) {
                            Column(Modifier.weight(1f)) {
                                Text("Uses ${inv.uses}/${inv.maxUses ?: "?"}" + if (inv.allowGuests && friendsOnly == false) " · Guests OK" else "")
                                Text("Expires ${inv.expiresAt.take(16)}", style = MaterialTheme.typography.bodySmall, color = WatchColors.textMuted)
                            }
                            WatchDangerButton(
                                text = "Revoke",
                                enabled = revokingId == null,
                                onClick = { confirmingInvite = inv },
                            )
                        }
                    }
                }
            }
        }
    }
    confirmingInvite?.let { invite ->
        AlertDialog(
            onDismissRequest = { if (revokingId == null) confirmingInvite = null },
            title = { Text("Revoke invitation link?") },
            text = { Text("Anyone holding this link will no longer be able to join. Guest access through it will end.") },
            confirmButton = { WatchDangerButton("Revoke link", { revokeInvite(invite) }, busy = revokingId == invite.id) },
            dismissButton = { TextButton(onClick = { confirmingInvite = null }, enabled = revokingId == null) { Text("Cancel") } },
        )
    }
}

@Composable
private fun RoomWatchlistToolPanel(
    roomId: String,
    isOwner: Boolean,
    currentUserId: String,
    members: List<com.watch.app.core.contracts.RoomMember>,
    repository: RoomsRepository,
    httpClient: WatchHttpClient,
    onQueueItem: (String, String) -> Unit,
    onFeedback: (String, Boolean) -> Unit,
) {
    val scope = rememberCoroutineScope()
    val artwork = remember(httpClient) { WatchlistArtworkLoader(httpClient) }
    val titleRepository = remember(httpClient) { RoomWatchlistTitleRepository(httpClient) }
    val accountScope = LocalWatchTabDataCache.current
    val cache = remember(accountScope, roomId, repository) { WatchlistRevalidationCache<RoomWatchlistResponse>() }
    DisposableEffect(cache) { onDispose { cache.clear() } }
    var items by remember(cache) { mutableStateOf<List<RoomWatchlistItem>>(emptyList()) }
    var url by remember { mutableStateOf("") }
    var title by remember { mutableStateOf("") }
    var editingItem by remember(roomId) { mutableStateOf<RoomWatchlistItem?>(null) }
    var titleBusy by remember(roomId) { mutableStateOf(false) }

    fun load() {
        scope.launch {
            try {
                items = repository.listRoomWatchlist(roomId, cache).items
            } catch (e: kotlinx.coroutines.CancellationException) {
                throw e
            } catch (e: Exception) {
                if (e is ApiException && e.status in setOf(401, 403, 404)) {
                    cache.clear()
                    items = emptyList()
                }
                onFeedback(e.message ?: "Could not load the room watchlist.", true)
            }
        }
    }
    LaunchedEffect(cache) { load() }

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
                                try {
                                    repository.addRoomWatchlistItem(roomId, url.trim(), title.trim())
                                    cache.clear()
                                    url = ""
                                    title = ""
                                    load()
                                    onFeedback("Added to watchlist.", false)
                                } catch (e: kotlinx.coroutines.CancellationException) {
                                    throw e
                                } catch (e: Exception) {
                                    onFeedback(e.message ?: "Could not add item.", true)
                                }
                            }
                        },
                        modifier = Modifier.fillMaxWidth(),
                    )
                }
            }
        }
        items(items, key = { it.id }) { item ->
            RoomWatchlistCard(
                item = item,
                members = members,
                currentUserId = currentUserId,
                isOwner = isOwner,
                artwork = artwork,
                onQueue = { onQueueItem(item.sourceUrl, item.title) },
                onEditTitle = { editingItem = item },
                onRemove = {
                    scope.launch {
                        try {
                            repository.removeRoomWatchlistItem(roomId, item.id)
                            cache.clear()
                            load()
                            onFeedback("Removed from watchlist.", false)
                        } catch (e: kotlinx.coroutines.CancellationException) {
                            throw e
                        } catch (e: Exception) {
                            onFeedback(e.message ?: "Could not remove item.", true)
                        }
                    }
                },
            )
        }
    }
    val itemToEdit = editingItem
    if (itemToEdit != null) {
        RoomWatchlistTitleEditor(
            title = itemToEdit.title,
            busy = titleBusy,
            onDismiss = { editingItem = null },
            onSave = { title ->
                if (!titleBusy) {
                    titleBusy = true
                    scope.launch {
                        try {
                            val updated = titleRepository.update(roomId, itemToEdit.id, title)
                            items = items.map { if (it.id == itemToEdit.id) updated else it }
                            cache.clear()
                            editingItem = null
                            load()
                            onFeedback("Watchlist title updated.", false)
                        } catch (e: kotlinx.coroutines.CancellationException) {
                            throw e
                        } catch (_: Exception) {
                            cache.clear()
                            editingItem = null
                            load()
                            onFeedback("The title change could not be confirmed. Check the refreshed watchlist before retrying.", true)
                        } finally {
                            titleBusy = false
                        }
                    }
                }
            },
        )
    }
}

@Composable
private fun RoomActivityToolPanel(
    roomId: String,
    repository: RoomsRepository,
    onFeedback: (String, Boolean) -> Unit,
) {
    val scope = rememberCoroutineScope()
    var events by remember(roomId) { mutableStateOf<List<RoomActivityEvent>>(emptyList()) }
    var cursor by remember(roomId) { mutableStateOf<String?>(null) }
    var loading by remember(roomId) { mutableStateOf(false) }
    fun load(append: Boolean = false) {
        if (loading) return
        loading = true
        scope.launch {
            try {
                val page = repository.listActivity(roomId, if (append) cursor else null)
                events = if (append) (events + page.events).distinctBy { it.id } else page.events
                cursor = page.nextCursor
            } catch (error: Exception) {
                onFeedback(error.message ?: "Could not load room activity.", true)
            } finally {
                loading = false
            }
        }
    }
    LaunchedEffect(roomId) { load() }
    LazyColumn(contentPadding = PaddingValues(bottom = 16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        items(events, key = { it.id }) { ev ->
            WatchSurfaceCard {
                val actor = ev.actor?.displayName ?: "System"
                val subject = ev.subject?.displayName?.let { " → $it" } ?: ""
                Text("${ev.type.replace('_', ' ')}: $actor$subject", fontWeight = FontWeight.Medium)
                Text(ev.createdAt.take(19).replace('T', ' '), style = MaterialTheme.typography.bodySmall, color = WatchColors.textMuted)
            }
        }
        if (cursor != null) {
            item { WatchSecondaryButton(text = "Load older activity", enabled = !loading, onClick = { load(true) }) }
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
    var bans by remember(roomId) { mutableStateOf<List<RoomBanEntry>>(emptyList()) }
    var cursor by remember(roomId) { mutableStateOf<String?>(null) }
    var loading by remember(roomId) { mutableStateOf(false) }
    fun load(append: Boolean = false) {
        if (loading) return
        loading = true
        scope.launch {
            try {
                val page = repository.listBans(roomId, if (append) cursor else null)
                bans = if (append) (bans + page.bans).distinctBy { it.userId } else page.bans
                cursor = page.nextCursor
            } catch (error: Exception) {
                onFeedback(error.message ?: "Could not load room bans.", true)
            } finally {
                loading = false
            }
        }
    }
    LaunchedEffect(roomId) { load() }
    LazyColumn(contentPadding = PaddingValues(bottom = 16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        if (bans.isEmpty()) {
            item { Text("No banned users in this room.", color = WatchColors.textSecondary) }
        }
        items(bans, key = { it.userId }) { ban ->
            WatchSurfaceCard {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween) {
                    Column(Modifier.weight(1f)) {
                        Text(ban.displayName, fontWeight = FontWeight.Medium)
                        Text("@${ban.username}", style = MaterialTheme.typography.bodySmall, color = WatchColors.textMuted)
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
        if (cursor != null) {
            item { WatchSecondaryButton(text = "Load more bans", enabled = !loading, onClick = { load(true) }) }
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
    var reports by remember(roomId) { mutableStateOf<List<RoomMessageReport>>(emptyList()) }
    var cursor by remember(roomId) { mutableStateOf<String?>(null) }
    var loading by remember(roomId) { mutableStateOf(false) }
    fun load(append: Boolean = false) {
        if (loading) return
        loading = true
        scope.launch {
            try {
                val page = repository.listReports(roomId, if (append) cursor else null)
                reports = if (append) (reports + page.reports).distinctBy { it.id } else page.reports
                cursor = page.nextCursor
            } catch (error: Exception) {
                onFeedback(error.message ?: "Could not load room reports.", true)
            } finally {
                loading = false
            }
        }
    }
    LaunchedEffect(roomId) { load() }
    LazyColumn(contentPadding = PaddingValues(bottom = 16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        if (reports.isEmpty()) {
            item { Text("No open message reports.", color = WatchColors.textSecondary) }
        }
        items(reports, key = { it.id }) { report ->
            var escalateNote by remember { mutableStateOf("") }
            WatchSurfaceCard {
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text("Reason: ${report.reason}", fontWeight = FontWeight.SemiBold)
                    report.messagePreview?.let { Text("“$it”", style = MaterialTheme.typography.bodySmall) }
                    report.details?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = WatchColors.textSecondary) }
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        WatchPrimaryButton(text = "Resolve", onClick = {
                            scope.launch {
                                runCatching { repository.reviewReport(roomId, report.id, "resolved") }
                                    .onSuccess { load(); onFeedback("Report resolved.", false) }
                                    .onFailure { onFeedback(it.message ?: "Could not resolve report.", true) }
                            }
                        })
                        WatchSecondaryButton(text = "Dismiss", onClick = {
                            scope.launch {
                                runCatching { repository.reviewReport(roomId, report.id, "dismissed") }
                                    .onSuccess { load(); onFeedback("Report dismissed.", false) }
                                    .onFailure { onFeedback(it.message ?: "Could not dismiss report.", true) }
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
        if (cursor != null) {
            item { WatchSecondaryButton(text = "Load more reports", enabled = !loading, onClick = { load(true) }) }
        }
    }
}

@Composable
private fun RoomSettingsToolPanel(
    bufferingPause: RoomBufferingPauseRepository,
    details: RoomDetailsResponse,
    titleColorState: RoomTitleColorState,
    httpClient: WatchHttpClient,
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
    var memberPlaybackEnabled by remember { mutableStateOf(false) }
    var chatEnabled by remember { mutableStateOf(true) }

    fun updatePassword(password: String?) {
        scope.launch {
            runCatching { repository.setPassword(details.room.id, password) }
                .onSuccess {
                    newPassword = ""
                    onRefreshRoom()
                    onFeedback("Password updated.", false)
                }
                .onFailure { onFeedback(it.message ?: "Failed.", true) }
        }
    }

    LaunchedEffect(details.room.id) {
        runCatching { repository.getPlaybackPermissions(details.room.id) }
            .onSuccess { memberPlaybackEnabled = it.memberPlaybackEnabled }
        runCatching { repository.getChatPermissions(details.room.id) }
            .onSuccess { chatEnabled = it.chatEnabled }
    }

    LazyColumn(contentPadding = PaddingValues(bottom = 16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        item {
            RoomLifecyclePanel(roomId = details.room.id, httpClient = httpClient)
        }
        if (isOwner) {
            item { RoomBufferingPausePanel(bufferingPause) }
            item {
                RoomJoinPolicyPanel(details.room.id, repository) {
                    onRefreshRoom()
                    onFeedback("Room join settings saved.", false)
                }
            }
            item {
                WatchSurfaceCard { RoomTitleColorPanel(titleColorState) }
            }
            item {
                WatchSurfaceCard {
                    RoomDeletionPanel(
                        roomId = details.room.id,
                        httpClient = httpClient,
                        onDeleted = onLeftRoom,
                        onCheckRooms = onLeftRoom,
                    )
                }
            }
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
                            WatchTextField(value = capacityText, onValueChange = { capacityText = it }, label = "Max members ($MIN_ROOM_CAPACITY–$MAX_ROOM_CAPACITY)", modifier = Modifier.weight(1f))
                            WatchSecondaryButton(text = "Set", onClick = {
                                val cap = capacityText.toIntOrNull()
                                if (cap == null || cap !in MIN_ROOM_CAPACITY..MAX_ROOM_CAPACITY) {
                                    onFeedback("Enter a limit from $MIN_ROOM_CAPACITY to $MAX_ROOM_CAPACITY.", true)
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
                                updatePassword(newPassword.takeIf { it.isNotEmpty() })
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
                    RoomChatClearPanel(details.room.id, repository, onFeedback)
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

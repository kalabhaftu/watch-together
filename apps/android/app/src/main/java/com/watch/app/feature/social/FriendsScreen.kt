package com.watch.app.feature.social

import com.watch.app.core.design.WatchColors

import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.watch.app.core.contracts.BlockedAccount
import com.watch.app.core.contracts.Friend
import com.watch.app.core.contracts.FriendBookResponse
import com.watch.app.core.contracts.PublicFriendProfile
import com.watch.app.core.design.WatchBanner
import com.watch.app.core.design.WatchEmptyState
import com.watch.app.core.design.WatchIcon
import com.watch.app.core.design.WatchIcons
import com.watch.app.core.design.WatchSecondaryButton
import com.watch.app.core.design.WatchSurfaceCard
import com.watch.app.core.design.WatchTextField
import com.watch.app.core.design.WatchTokens
import com.watch.app.core.network.ApiException
import com.watch.app.feature.shell.LocalWatchTabDataCache
import com.watch.app.feature.shell.TabDataKey
import kotlinx.coroutines.async
import kotlinx.coroutines.launch

private data class FriendsSnapshot(
    val book: FriendBookResponse,
    val blocks: List<BlockedAccount>,
    val photoBaseUrl: String?,
)
private val friendsCacheKey = TabDataKey<FriendsSnapshot>()

private enum class FriendsTab {
    FRIENDS,
    REQUESTS,
    RECENT,
    BLOCKED,
}

@Composable
fun FriendsScreen(
    repository: FriendsRepository,
    onMessageFriend: (friendId: String) -> Unit,
) {
    val scope = rememberCoroutineScope()
    val cache = LocalWatchTabDataCache.current
    val cached = remember(cache) { cache.read(friendsCacheKey) }
    var book by remember { mutableStateOf(cached?.book) }
    var blocks by remember { mutableStateOf(cached?.blocks.orEmpty()) }
    var photoBaseUrl by remember { mutableStateOf(cached?.photoBaseUrl) }
    var loading by remember { mutableStateOf(cached == null) }
    var activeTab by rememberSaveable { mutableStateOf(FriendsTab.FRIENDS) }
    var recentRevision by remember { mutableStateOf(0) }
    val recent = rememberRecentParticipants(repository, activeTab == FriendsTab.RECENT, recentRevision)

    var searchQuery by remember { mutableStateOf("") }
    var friendFilter by rememberSaveable { mutableStateOf("") }
    var searching by remember { mutableStateOf(false) }
    var hasSearched by remember { mutableStateOf(false) }
    var searchResults by remember { mutableStateOf<List<PublicFriendProfile>>(emptyList()) }

    var bannerMessage by remember { mutableStateOf<String?>(null) }
    var bannerIsError by remember { mutableStateOf(false) }
    var busyIds by remember { mutableStateOf<Set<String>>(emptySet()) }

    var confirmRemoveFriend by remember { mutableStateOf<Friend?>(null) }
    var confirmBlockFriend by remember { mutableStateOf<PublicFriendProfile?>(null) }

    fun setStatus(message: String?, isError: Boolean = false) {
        bannerMessage = message
        bannerIsError = isError
    }

    fun refresh() {
        recentRevision++
        scope.launch {
            loading = book == null
            try {
                val bookDeferred = async { repository.getFriendBook() }
                val blocksDeferred = async { runCatching { repository.listBlocks() }.getOrDefault(emptyList()) }
                val photoDeferred = async { runCatching { repository.photoBaseUrl() }.getOrNull() }
                book = bookDeferred.await()
                blocks = blocksDeferred.await()
                photoBaseUrl = photoDeferred.await()
                book?.let { cache.write(friendsCacheKey, FriendsSnapshot(it, blocks, photoBaseUrl)) }
            } catch (e: ApiException) {
                if (e.status == 401 || e.status == 403) {
                    cache.remove(friendsCacheKey)
                    book = null
                    blocks = emptyList()
                    photoBaseUrl = null
                }
                setStatus(e.message, isError = true)
            } finally {
                loading = false
            }
        }
    }

    fun runSearch() {
        scope.launch {
            searching = true
            hasSearched = true
            setStatus(null)
            searchResults = try {
                repository.searchByUsername(searchQuery).users
            } catch (e: ApiException) {
                setStatus(e.message, isError = true)
                emptyList()
            } finally {
                searching = false
            }
        }
    }

    fun withBusy(id: String, block: suspend () -> Unit) {
        if (id in busyIds) return
        scope.launch {
            busyIds = busyIds + id
            try {
                block()
            } catch (e: ApiException) {
                setStatus(e.message, isError = true)
            } finally {
                busyIds = busyIds - id
            }
        }
    }

    LaunchedEffect(Unit) { refresh() }

    val friends = book?.friends.orEmpty()
    val incoming = book?.incomingRequests.orEmpty()
    val outgoing = book?.outgoingRequests.orEmpty()
    val requestCount = incoming.size + outgoing.size

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(horizontal = 16.dp, vertical = 14.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        item {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text("Friends", style = MaterialTheme.typography.headlineLarge)
                IconButton(onClick = { refresh() }) {
                    WatchIcon(WatchIcons.Refresh01, contentDescription = "Refresh friends")
                }
            }
        }

        if (bannerMessage != null) {
            item { WatchBanner(message = bannerMessage!!, isError = bannerIsError) }
        }

        item {
            FriendSearchCard(
                query = searchQuery,
                searching = searching,
                hasSearched = hasSearched,
                hasError = bannerIsError,
                results = searchResults,
                photoBaseUrl = photoBaseUrl,
                busyIds = busyIds,
                onQueryChange = {
                    searchQuery = it
                    if (it.isBlank()) {
                        hasSearched = false
                        searchResults = emptyList()
                    }
                },
                onSearch = { runSearch() },
                onSendRequest = { user ->
                    withBusy(user.id) {
                        repository.sendFriendRequest(user.username)
                        searchResults = emptyList()
                        hasSearched = false
                        searchQuery = ""
                        setStatus("Friend request sent to @${user.username}.")
                        refresh()
                    }
                },
            )
        }

        item {
            Row(
                modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                val chipColors = FilterChipDefaults.filterChipColors(
                    selectedContainerColor = WatchTokens.colorAction,
                    selectedLabelColor = WatchTokens.colorActionText,
                    containerColor = WatchTokens.colorSurface,
                    labelColor = WatchColors.textSecondary,
                )
                FilterChip(
                    selected = activeTab == FriendsTab.FRIENDS,
                    onClick = { activeTab = FriendsTab.FRIENDS },
                    label = { Text("Friends (${friends.size})") },
                    colors = chipColors,
                )
                FilterChip(
                    selected = activeTab == FriendsTab.REQUESTS,
                    onClick = { activeTab = FriendsTab.REQUESTS },
                    label = { Text("Requests ($requestCount)") },
                    colors = chipColors,
                )
                FilterChip(
                    selected = activeTab == FriendsTab.RECENT,
                    onClick = { activeTab = FriendsTab.RECENT },
                    label = { Text("Recent") },
                    colors = chipColors,
                )
                FilterChip(
                    selected = activeTab == FriendsTab.BLOCKED,
                    onClick = { activeTab = FriendsTab.BLOCKED },
                    label = { Text("Blocked (${blocks.size})") },
                    colors = chipColors,
                )
            }
        }

        if (loading && book == null) {
            item {
                Box(Modifier.fillMaxWidth().padding(32.dp), contentAlignment = Alignment.Center) {
                    CircularProgressIndicator(color = WatchTokens.colorTextPrimary)
                }
            }
        } else {
            when (activeTab) {
                FriendsTab.FRIENDS -> {
                    val query = friendFilter.trim().removePrefix("@").trim()
                    val visibleFriends = friends.filter {
                        query.isEmpty() || it.username.contains(query, ignoreCase = true) ||
                            it.displayName.contains(query, ignoreCase = true)
                    }
                    if (incoming.isNotEmpty()) {
                        item {
                            WatchSurfaceCard(borderColor = WatchTokens.colorAccent) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                ) {
                                    Text(
                                        text = "${incoming.size} incoming friend request(s)",
                                        style = MaterialTheme.typography.titleSmall,
                                        modifier = Modifier.weight(1f),
                                    )
                                    WatchSecondaryButton(
                                        text = "Review",
                                        onClick = { activeTab = FriendsTab.REQUESTS },
                                    )
                                }
                            }
                        }
                    }
                    if (friends.isEmpty()) {
                        item {
                            WatchEmptyState(
                                title = "No friends yet",
                                description = "Search for a friend by exact username above to connect.",
                                icon = WatchIcons.UserGroup,
                            )
                        }
                    } else {
                        item {
                            WatchTextField(
                                value = friendFilter,
                                onValueChange = { friendFilter = it },
                                label = "Search friends",
                                placeholder = "Name or @username",
                                modifier = Modifier.fillMaxWidth(),
                            )
                        }
                        if (visibleFriends.isEmpty()) {
                            item {
                                Text("No matches. Try another name.", color = WatchColors.textSecondary)
                            }
                        }
                        items(visibleFriends, key = { it.id }) { friend ->
                            FriendRowCard(
                                friend = friend,
                                photoUrl = photoBaseUrl?.let { "$it/${friend.id}" },
                                busy = friend.id in busyIds,
                                onMessage = { onMessageFriend(friend.id) },
                                onRemove = { confirmRemoveFriend = friend },
                                onBlock = {
                                    confirmBlockFriend = PublicFriendProfile(friend.id, friend.username, friend.displayName)
                                },
                            )
                        }
                    }
                }

                FriendsTab.REQUESTS -> {
                    if (incoming.isEmpty() && outgoing.isEmpty()) {
                        item {
                            WatchEmptyState(
                                title = "No pending requests",
                                description = "Incoming and outgoing friend requests will appear here.",
                                icon = WatchIcons.UserAdd01,
                            )
                        }
                    } else {
                        if (incoming.isNotEmpty()) {
                            item {
                                Text("Incoming", style = MaterialTheme.typography.titleMedium, color = WatchColors.textSecondary)
                            }
                            items(incoming, key = { "in:${it.id}" }) { req ->
                                RequestRowCard(
                                    request = req,
                                    photoUrl = photoBaseUrl?.let { "$it/${req.user.id}" },
                                    incoming = true,
                                    busy = req.id in busyIds,
                                    onBlock = { confirmBlockFriend = req.user },
                                    onAccept = {
                                        withBusy(req.id) {
                                            repository.acceptRequest(req.id)
                                            setStatus("You are now friends with @${req.user.username}.")
                                            refresh()
                                        }
                                    },
                                    onRemove = {
                                        withBusy(req.id) {
                                            repository.deleteRequest(req.id)
                                            setStatus("Declined request from @${req.user.username}.")
                                            refresh()
                                        }
                                    },
                                )
                            }
                        }
                        if (outgoing.isNotEmpty()) {
                            item {
                                Text("Outgoing", style = MaterialTheme.typography.titleMedium, color = WatchColors.textSecondary)
                            }
                            items(outgoing, key = { "out:${it.id}" }) { req ->
                                RequestRowCard(
                                    request = req,
                                    photoUrl = photoBaseUrl?.let { "$it/${req.user.id}" },
                                    incoming = false,
                                    busy = req.id in busyIds,
                                    onBlock = { confirmBlockFriend = req.user },
                                    onAccept = {},
                                    onRemove = {
                                        withBusy(req.id) {
                                            repository.deleteRequest(req.id)
                                            setStatus("Canceled request to @${req.user.username}.")
                                            refresh()
                                        }
                                    },
                                )
                            }
                        }
                    }
                }

                FriendsTab.RECENT -> {
                    item { RecentParticipantsHeading { recentRevision++ } }
                    if (recent is RecentParticipantsState.Ready) {
                        items(recent.participants, key = { "recent:${it.id}" }) { participant ->
                            val currentBook = book
                            if (currentBook != null) {
                                RecentParticipantCard(
                                    participant = participant,
                                    book = currentBook,
                                    photoBaseUrl = photoBaseUrl,
                                    busy = participant.id in busyIds,
                                    onAdd = {
                                        withBusy(participant.id) {
                                            repository.sendFriendRequest(participant.username)
                                            setStatus("Friend request sent to @${participant.username}.")
                                            refresh()
                                        }
                                    },
                                )
                            }
                        }
                    }
                    if (recent !is RecentParticipantsState.Ready || recent.participants.isEmpty()) {
                        item { RecentParticipantsMessage(recent) }
                    }
                }

                FriendsTab.BLOCKED -> {
                    if (blocks.isEmpty()) {
                        item {
                            WatchEmptyState(
                                title = "No blocked accounts",
                                description = "Blocked users cannot send requests or message you.",
                                icon = WatchIcons.Unavailable,
                            )
                        }
                    } else {
                        items(blocks, key = { "blk:${it.id}" }) { blocked ->
                            BlockedRowCard(
                                blocked = blocked,
                                photoUrl = photoBaseUrl?.let { "$it/${blocked.id}" },
                                busy = blocked.id in busyIds,
                                onUnblock = {
                                    withBusy(blocked.id) {
                                        repository.unblockUser(blocked.id)
                                        setStatus("Unblocked @${blocked.username}.")
                                        refresh()
                                    }
                                },
                            )
                        }
                    }
                }
            }
        }
    }

    confirmRemoveFriend?.let { target ->
        ConfirmFriendActionDialog(
            title = "Remove friend?",
            body = "Remove ${target.displayName} (@${target.username}) from your friends list?",
            confirmLabel = "Remove",
            onConfirm = {
                confirmRemoveFriend = null
                withBusy(target.id) {
                    repository.removeFriend(target.id)
                    setStatus("Removed @${target.username} from friends.")
                    refresh()
                }
            },
            onDismiss = { confirmRemoveFriend = null },
        )
    }

    confirmBlockFriend?.let { target ->
        ConfirmFriendActionDialog(
            title = "Block ${target.displayName}?",
            body = "Blocking @${target.username} removes them from your friends list, clears pending invites, and blocks direct messages.",
            confirmLabel = "Block",
            onConfirm = {
                confirmBlockFriend = null
                withBusy(target.id) {
                    repository.blockUser(target.id)
                    setStatus("Blocked @${target.username}.")
                    refresh()
                }
            },
            onDismiss = { confirmBlockFriend = null },
        )
    }
}

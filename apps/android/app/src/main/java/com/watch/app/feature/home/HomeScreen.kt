package com.watch.app.feature.home

import com.watch.app.core.design.WatchColors

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.rememberLazyListState
import com.watch.app.feature.tours.TourScrollEffect
import com.watch.app.feature.tours.TourTarget
import com.watch.app.feature.tours.tourTarget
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
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.watch.app.core.contracts.Friend
import com.watch.app.core.contracts.FriendBookResponse
import com.watch.app.core.contracts.HealthResponse
import com.watch.app.core.contracts.RoomListResponse
import com.watch.app.core.contracts.RoomSummary
import com.watch.app.core.contracts.WatchHistoryItem
import com.watch.app.core.contracts.WatchHistoryResponse
import com.watch.app.core.design.WatchAvatar
import com.watch.app.core.design.WatchBanner
import com.watch.app.core.design.WatchIcon
import com.watch.app.core.design.WatchIcons
import com.watch.app.core.design.WatchPrimaryButton
import com.watch.app.core.design.WatchSecondaryButton
import com.watch.app.core.design.WatchSurfaceCard
import com.watch.app.core.design.WatchTokens
import com.watch.app.core.network.WatchHttpClient
import com.watch.app.core.network.rememberAndroidNetworkSnapshot
import com.watch.app.feature.library.historyResumePosition
import com.watch.app.feature.library.openExternalHistorySource
import com.watch.app.feature.library.privateMediaHistoryAssetId
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.launch
import kotlinx.coroutines.Job

data class HomeDashboardState(
    val loading: Boolean = true,
    val healthOk: Boolean? = null,
    val rooms: List<RoomSummary> = emptyList(),
    val recentHistory: List<WatchHistoryItem> = emptyList(),
    val onlineFriends: List<Friend> = emptyList(),
    val error: String? = null,
)

class HomeRepository(private val http: WatchHttpClient) {
    internal val cache = HomeDashboardCache()
    suspend fun loadDashboard(): HomeDashboardState = coroutineScope {
        val healthDeferred = async { runCatching { http.get<HealthResponse>("/health/ready") }.isSuccess }
        val roomsDeferred = async { runCatching { http.get<RoomListResponse>("/rooms").rooms } }
        val historyDeferred = async { runCatching { http.get<WatchHistoryResponse>("/watch-history").items } }
        val friendsDeferred = async { runCatching { http.get<FriendBookResponse>("/friends").friends } }

        val healthOk = healthDeferred.await()
        val roomsRes = roomsDeferred.await()
        val historyRes = historyDeferred.await()
        val friendsRes = friendsDeferred.await()

        HomeDashboardState(
            loading = false,
            healthOk = healthOk,
            rooms = roomsRes.getOrDefault(emptyList()).take(4),
            recentHistory = historyRes.getOrDefault(emptyList()).take(3),
            onlineFriends = friendsRes.getOrDefault(emptyList())
                .filter { it.presence.status == "online" }
                .take(4),
            error = (roomsRes.exceptionOrNull() ?: historyRes.exceptionOrNull() ?: friendsRes.exceptionOrNull())?.message,
        )
    }

    suspend fun photoUrlFor(userId: String): String = http.url("/profile-photos/$userId")
}

@Composable
fun HomeScreen(
    repository: HomeRepository,
    viewerId: String,
    onCreateRoom: () -> Unit,
    onJoinRoom: () -> Unit,
    onOpenRooms: () -> Unit,
    onOpenRoom: (String) -> Unit,
    onOpenDiscover: () -> Unit,
    onOpenLibrary: () -> Unit,
    onOpenFriends: () -> Unit,
    onOpenHistory: () -> Unit,
    onMessageFriend: (String) -> Unit,
    onPlayPrivateAsset: (assetId: String, title: String, positionMs: Long) -> Unit,
) {
    val context = LocalContext.current
    var state by remember(viewerId) { mutableStateOf(repository.cache.read(viewerId) ?: HomeDashboardState()) }
    var sourceError by remember(viewerId) { mutableStateOf(false) }
    var baseOrigin by remember { mutableStateOf<String?>(null) }
    var refreshJob by remember(viewerId) { mutableStateOf<Job?>(null) }
    val network = rememberAndroidNetworkSnapshot()
    val scope = rememberCoroutineScope()
    val listState = rememberLazyListState()
    TourScrollEffect { target ->
        val roomsIndex = (if (state.healthOk == false) 1 else 0) + 1 + (if (state.error != null) 1 else 0)
        val shortcutsIndex = roomsIndex + 1 + (if (state.recentHistory.isNotEmpty()) 1 else 0) +
            (if (state.onlineFriends.isNotEmpty()) 1 else 0)
        val index = when (target) {
            TourTarget.HOME_ACTIONS -> if (state.healthOk == false) 1 else 0
            TourTarget.HOME_ROOMS -> roomsIndex
            TourTarget.HOME_SHORTCUTS -> shortcutsIndex
            else -> null
        }
        if (index != null) listState.animateScrollToItem(index)
    }

    fun refresh() {
        refreshJob?.cancel()
        refreshJob = scope.launch {
            val previous = state
            val fresh = repository.loadDashboard()
            if (fresh.error == null) {
                repository.cache.write(viewerId, fresh)
                state = fresh
            } else if (previous.loading) {
                state = fresh
            } else {
                state = previous.copy(loading = false, healthOk = fresh.healthOk, error = fresh.error)
            }
            baseOrigin = runCatching { repository.photoUrlFor("") }.getOrNull()?.trimEnd('/')
        }
    }

    LaunchedEffect(network.online, viewerId) {
        if (network.online) {
            refresh()
        } else {
            refreshJob?.cancel()
            state = state.copy(loading = false, healthOk = false, error = null)
        }
    }

    LazyColumn(
        state = listState,
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(horizontal = 16.dp, vertical = 16.dp),
        verticalArrangement = Arrangement.spacedBy(20.dp),
    ) {
        if (state.healthOk == false) {
            item {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    WatchBanner(
                        message = "Watch API server is unreachable. Check your connection and try again.",
                        isError = true,
                    )
                    WatchSecondaryButton("Retry connection", onClick = ::refresh, enabled = !state.loading)
                }
            }
        }

        item {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Text("Home", style = MaterialTheme.typography.displayLarge)
                Row(
                    modifier = Modifier.fillMaxWidth().tourTarget(TourTarget.HOME_ACTIONS),
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    WatchPrimaryButton(
                        text = "Create room",
                        leadingIcon = WatchIcons.PlusSign,
                        onClick = onCreateRoom,
                        modifier = Modifier.weight(1f),
                    )
                    WatchSecondaryButton(
                        text = "Join room",
                        leadingIcon = WatchIcons.Link01,
                        onClick = onJoinRoom,
                        modifier = Modifier.weight(1f),
                    )
                }
            }
        }

        if (state.error != null) {
            item {
                WatchBanner(message = state.error!!, isError = true)
            }
        }
        if (sourceError) {
            item { WatchBanner(message = "Unable to open this source.", isError = true) }
        }

        item {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth().tourTarget(TourTarget.HOME_ROOMS),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text("Your rooms", style = MaterialTheme.typography.titleLarge)
                    TextButton(onClick = onOpenRooms) {
                        Text("View all", color = WatchColors.textSecondary)
                    }
                }
                if (state.rooms.isEmpty() && !state.loading) {
                    WatchSurfaceCard {
                        Text(
                            "No rooms yet. Create one or join with an invite link.",
                            color = WatchColors.textSecondary,
                        )
                    }
                } else {
                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        state.rooms.forEach { room ->
                            WatchSurfaceCard(
                                elevated = true,
                                modifier = Modifier.clickable { onOpenRoom(room.id) },
                            ) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                                ) {
                                    if (room.isFavorite) {
                                        WatchIcon(
                                            WatchIcons.Star,
                                            contentDescription = "Favorite",
                                            size = 18.dp,
                                            tint = WatchTokens.colorAccent,
                                        )
                                    } else {
                                        WatchIcon(
                                            WatchIcons.MeetingRoom,
                                            contentDescription = null,
                                            size = 18.dp,
                                            tint = WatchColors.textSecondary,
                                        )
                                    }
                                    Text(
                                        text = room.name,
                                        style = MaterialTheme.typography.titleMedium,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis,
                                        modifier = Modifier.weight(1f),
                                    )
                                    Text(
                                        text = "${room.memberCount}/${room.maxMembers}",
                                        style = MaterialTheme.typography.bodySmall,
                                        color = WatchColors.textSecondary,
                                    )
                                }
                            }
                        }
                    }
                }
            }
        }

        if (state.recentHistory.isNotEmpty()) {
            item {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text("Recent watch history", style = MaterialTheme.typography.titleLarge)
                        TextButton(onClick = onOpenHistory) {
                            Text("View all", color = WatchColors.textSecondary)
                        }
                    }
                    state.recentHistory.forEach { item ->
                        WatchSurfaceCard(modifier = Modifier.clickable {
                            val assetId = privateMediaHistoryAssetId(item.sourceUrl)
                            if (assetId != null) {
                                onPlayPrivateAsset(assetId, item.title, historyResumePosition(item.positionMs, item.durationMs ?: 0L))
                            } else {
                                sourceError = !openExternalHistorySource(context, item.sourceUrl)
                            }
                        }) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(12.dp),
                            ) {
                                WatchIcon(WatchIcons.TimeQuarter, null, size = 18.dp, tint = WatchColors.textSecondary)
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(item.title, maxLines = 1, overflow = TextOverflow.Ellipsis, fontWeight = FontWeight.Medium)
                                    Text(item.sourceUrl, maxLines = 1, overflow = TextOverflow.Ellipsis, style = MaterialTheme.typography.bodySmall, color = WatchColors.textMuted)
                                }
                            }
                        }
                    }
                }
            }
        }

        if (state.onlineFriends.isNotEmpty()) {
            item {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text("Online friends", style = MaterialTheme.typography.titleLarge)
                        TextButton(onClick = onOpenFriends) {
                            Text("View friends", color = WatchColors.textSecondary)
                        }
                    }
                    state.onlineFriends.forEach { friend ->
                        WatchSurfaceCard {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(12.dp),
                            ) {
                                WatchAvatar(
                                    displayName = friend.displayName,
                                    photoUrl = baseOrigin?.let { "$it/${friend.id}" },
                                    size = 36.dp,
                                )
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(friend.displayName, fontWeight = FontWeight.Medium, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                    Text("@${friend.username}", style = MaterialTheme.typography.bodySmall, color = WatchColors.textMuted)
                                }
                                WatchSecondaryButton(
                                    text = "Message",
                                    onClick = { onMessageFriend(friend.id) },
                                )
                            }
                        }
                    }
                }
            }
        }

        item {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text("Quick access", style = MaterialTheme.typography.titleLarge, modifier = Modifier.tourTarget(TourTarget.HOME_SHORTCUTS))
                QuickAccessRow(
                    icon = WatchIcons.Compass,
                    title = "Discover",
                    subtitle = "Browse movies and TV",
                    onClick = onOpenDiscover,
                )
                QuickAccessRow(
                    icon = WatchIcons.FolderVideo,
                    title = "Media library",
                    subtitle = "Upload and play videos",
                    onClick = onOpenLibrary,
                )
                QuickAccessRow(
                    icon = WatchIcons.UserGroup,
                    title = "Friends",
                    subtitle = "Find people by username",
                    onClick = onOpenFriends,
                )
            }
        }
    }
}

@Composable
private fun QuickAccessRow(
    icon: ImageVector,
    title: String,
    subtitle: String,
    onClick: () -> Unit,
) {
    WatchSurfaceCard(modifier = Modifier.clickable(onClick = onClick)) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            WatchIcon(icon = icon, contentDescription = null, size = 22.dp)
            Column(modifier = Modifier.weight(1f)) {
                Text(title, style = MaterialTheme.typography.titleMedium)
                Text(subtitle, style = MaterialTheme.typography.bodySmall, color = WatchColors.textMuted)
            }
            Spacer(Modifier.width(4.dp))
            WatchIcon(WatchIcons.ArrowRight01, contentDescription = null, size = 18.dp, tint = WatchColors.textMuted)
        }
    }
}

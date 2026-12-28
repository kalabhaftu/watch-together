package com.watch.app.feature.social

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.material3.VerticalDivider
import androidx.compose.material3.adaptive.currentWindowAdaptiveInfo
import androidx.compose.runtime.Composable
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.window.core.layout.WindowSizeClass
import com.watch.app.core.contracts.DirectMessageSummary
import com.watch.app.core.contracts.Friend
import com.watch.app.core.design.WatchEmptyState
import com.watch.app.core.design.WatchIcons
import com.watch.app.core.design.WatchTokens
import com.watch.app.core.network.ApiException
import com.watch.app.core.network.SseConnectionState
import com.watch.app.feature.shell.LocalWatchTabDataCache
import com.watch.app.feature.shell.TabDataKey
import com.watch.app.core.offline.MessageOutboxStore
import com.watch.app.feature.chat.WatchNotificationSound
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock

private data class ConversationSnapshot(
    val conversations: List<DirectMessageSummary>,
    val photoBaseUrl: String?,
)
private val conversationsCacheKey = TabDataKey<ConversationSnapshot>()

@Composable
fun DirectMessagesScreen(
    repository: DirectMessagesRepository,
    friendsRepository: FriendsRepository,
    outboxStore: MessageOutboxStore,
    currentUserId: String,
    initialUserId: String? = null,
    initialConversationId: String? = null,
    onViewingConversationChanged: (String?) -> Unit = {},
    onStartCall: (String, String, String) -> Unit = { _, _, _ -> },
) {
    val scope = rememberCoroutineScope()
    val context = LocalContext.current.applicationContext
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    val adaptiveInfo = currentWindowAdaptiveInfo()
    val isExpanded = adaptiveInfo.windowSizeClass.isWidthAtLeastBreakpoint(
        WindowSizeClass.WIDTH_DP_EXPANDED_LOWER_BOUND,
    )

    val cache = LocalWatchTabDataCache.current
    val cached = remember(cache) { cache.read(conversationsCacheKey) }
    var hasSnapshot by remember { mutableStateOf(cached != null) }
    var conversations by remember { mutableStateOf(cached?.conversations.orEmpty()) }
    var selectedConversationId by rememberSaveable { mutableStateOf<String?>(null) }
    var photoBaseUrl by remember { mutableStateOf(cached?.photoBaseUrl) }
    var loading by remember { mutableStateOf(cached == null) }
    var bannerMessage by remember { mutableStateOf<String?>(null) }
    var bannerIsError by remember { mutableStateOf(false) }
    var lastUnreadCounts by remember(currentUserId) { mutableStateOf<Map<String, Int>?>(null) }

    var showStartDmSheet by remember { mutableStateOf(false) }
    var friends by remember { mutableStateOf<List<Friend>>(emptyList()) }
    var loadingFriends by remember { mutableStateOf(false) }
    var openingFriendId by remember { mutableStateOf<String?>(null) }
    val refreshMutex = remember(currentUserId) { Mutex() }

    fun refreshConversations(silent: Boolean = false, changedConversationId: String? = null) {
        scope.launch {
            refreshMutex.withLock {
                if (!silent) loading = !hasSnapshot
                try {
                    val refreshed = repository.listConversations()
                    val previous = lastUnreadCounts
                    val changed = refreshed.firstOrNull { it.id.equals(changedConversationId, ignoreCase = true) }
                    val viewingChanged = changed != null && selectedConversationId.equals(changed.id, ignoreCase = true) &&
                        lifecycle.currentState.isAtLeast(Lifecycle.State.RESUMED)
                    if (changed != null && previous != null && changed.unreadCount > (previous[changed.id] ?: 0) && !viewingChanged) {
                        WatchNotificationSound.play(context)
                    }
                    lastUnreadCounts = refreshed.associate { it.id to it.unreadCount }
                    conversations = refreshed
                    if (photoBaseUrl == null) {
                        photoBaseUrl = runCatching { repository.photoBaseUrl() }.getOrNull()
                    }
                    hasSnapshot = true
                    cache.write(conversationsCacheKey, ConversationSnapshot(conversations, photoBaseUrl))
                    if (selectedConversationId != null && conversations.none { it.id == selectedConversationId }) {
                        selectedConversationId = null
                    }
                } catch (e: ApiException) {
                    if (e.status == 401 || e.status == 403) {
                        cache.remove(conversationsCacheKey)
                        conversations = emptyList()
                        selectedConversationId = null
                        hasSnapshot = false
                    }
                    bannerMessage = e.message
                    bannerIsError = true
                } finally {
                    loading = false
                }
            }
        }
    }

    fun openDmWithFriend(friendId: String) {
        if (openingFriendId != null) return
        scope.launch {
            openingFriendId = friendId
            try {
                val conv = repository.createOrOpenConversation(friendId)
                conversations = listOf(conv) + conversations.filterNot { it.id == conv.id }
                selectedConversationId = conv.id
                cache.write(conversationsCacheKey, ConversationSnapshot(conversations, photoBaseUrl))
                showStartDmSheet = false
                bannerMessage = null
            } catch (e: ApiException) {
                bannerMessage = e.message
                bannerIsError = true
            } finally {
                openingFriendId = null
            }
        }
    }

    LaunchedEffect(currentUserId) {
        refreshConversations()
    }

    LaunchedEffect(initialConversationId) {
        initialConversationId?.let { selectedConversationId = it }
    }

    LaunchedEffect(initialUserId) {
        val targetId = initialUserId?.trim()?.takeIf { it.isNotEmpty() } ?: return@LaunchedEffect
        openDmWithFriend(targetId)
    }

    DisposableEffect(currentUserId) {
        val job = repository.subscribeAccountEvents(
            scope = scope,
            onState = { state ->
                if (state == SseConnectionState.CONNECTED) refreshConversations(silent = true)
            },
            onEvent = { event ->
                when (event) {
                    is DmAccountEvent.CallChanged -> Unit
                    is DmAccountEvent.MessagesChanged -> refreshConversations(silent = true, changedConversationId = event.conversationId)
                    is DmAccountEvent.ReadPositionChanged -> refreshConversations(silent = true)
                    is DmAccountEvent.AccessRevoked -> {
                        bannerMessage = event.message
                        bannerIsError = true
                    }
                }
            },
        )
        onDispose { job.cancel() }
    }

    val selectedConversation = conversations.firstOrNull { it.id == selectedConversationId }

    LaunchedEffect(selectedConversation?.id) {
        onViewingConversationChanged(selectedConversation?.id)
    }
    DisposableEffect(Unit) {
        onDispose { onViewingConversationChanged(null) }
    }

    if (!isExpanded && selectedConversation != null) {
        BackHandler {
            selectedConversationId = null
            refreshConversations(silent = true)
        }
    }

    val openFriendsPicker = {
        showStartDmSheet = true
        scope.launch {
            loadingFriends = true
            friends = runCatching { friendsRepository.getFriendBook().friends }.getOrDefault(emptyList())
            loadingFriends = false
        }
        Unit
    }

    if (isExpanded) {
        Row(modifier = Modifier.fillMaxSize()) {
            ConversationListPane(
                modifier = Modifier.width(340.dp).fillMaxHeight(),
                conversations = conversations,
                selectedId = selectedConversationId,
                currentUserId = currentUserId,
                photoBaseUrl = photoBaseUrl,
                loading = loading,
                bannerMessage = bannerMessage,
                bannerIsError = bannerIsError,
                onRefresh = { refreshConversations() },
                onNewDm = openFriendsPicker,
                onSelect = { conv -> selectedConversationId = conv.id },
            )
            VerticalDivider(color = WatchTokens.colorBorder, thickness = 1.dp)
            Box(modifier = Modifier.weight(1f).fillMaxHeight()) {
                if (selectedConversation != null) {
                    DmThreadView(
                        conversation = selectedConversation,
                        onStartCall = { kind -> onStartCall(selectedConversation.id, selectedConversation.peer.displayName, kind) },
                        repository = repository,
                        outboxStore = outboxStore,
                        currentUserId = currentUserId,
                        showBackButton = false,
                        onBlockPeer = { peerId -> friendsRepository.blockUser(peerId) },
                        onPeerBlocked = {
                            selectedConversationId = null
                            refreshConversations(silent = true)
                        },
                        onMessagesRead = { refreshConversations(silent = true) },
                    )
                } else {
                    Box(
                        modifier = Modifier.fillMaxSize().padding(24.dp),
                        contentAlignment = Alignment.Center,
                    ) {
                        WatchEmptyState(
                            title = "Select a conversation",
                            description = "Pick a direct message thread on the left or start a new one with a friend.",
                            icon = WatchIcons.Message01,
                            actionLabel = "New message",
                            onAction = openFriendsPicker,
                        )
                    }
                }
            }
        }
    } else if (selectedConversation != null) {
        DmThreadView(
            conversation = selectedConversation,
            onStartCall = { kind -> onStartCall(selectedConversation.id, selectedConversation.peer.displayName, kind) },
            repository = repository,
            outboxStore = outboxStore,
            currentUserId = currentUserId,
            showBackButton = true,
            onBack = {
                selectedConversationId = null
                refreshConversations(silent = true)
            },
            onBlockPeer = { peerId -> friendsRepository.blockUser(peerId) },
            onPeerBlocked = {
                selectedConversationId = null
                refreshConversations(silent = true)
            },
            onMessagesRead = { refreshConversations(silent = true) },
        )
    } else {
        ConversationListPane(
            modifier = Modifier.fillMaxSize(),
            conversations = conversations,
            selectedId = null,
            currentUserId = currentUserId,
            photoBaseUrl = photoBaseUrl,
            loading = loading,
            bannerMessage = bannerMessage,
            bannerIsError = bannerIsError,
            onRefresh = { refreshConversations() },
            onNewDm = openFriendsPicker,
            onSelect = { conv -> selectedConversationId = conv.id },
        )
    }

    if (showStartDmSheet) {
        StartDmSheet(
            friends = friends,
            loading = loadingFriends,
            openingFriendId = openingFriendId,
            photoBaseUrl = photoBaseUrl,
            onSelectFriend = { friend -> openDmWithFriend(friend.id) },
            onDismiss = { showStartDmSheet = false },
        )
    }
}

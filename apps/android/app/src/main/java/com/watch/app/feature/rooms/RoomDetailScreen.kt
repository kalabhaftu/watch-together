package com.watch.app.feature.rooms

import android.net.Uri
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.relocation.BringIntoViewRequester
import androidx.compose.foundation.relocation.bringIntoViewRequester
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.IconButton
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.adaptive.currentWindowAdaptiveInfo
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveableStateHolder
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.boundsInWindow
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.Dp
import androidx.window.core.layout.WindowSizeClass
import com.watch.app.core.contracts.PlaybackResponse
import com.watch.app.core.contracts.PublicUser
import com.watch.app.core.contracts.RoomChatPermissions
import com.watch.app.core.contracts.RoomDetailsResponse
import com.watch.app.core.contracts.RoomPlaybackPermissions
import com.watch.app.core.contracts.RoomPresenceMember
import com.watch.app.core.contracts.RoomQueueResponse
import com.watch.app.core.contracts.TypingEvent
import com.watch.app.core.design.WatchIcon
import com.watch.app.core.design.WatchIcons
import com.watch.app.core.design.WatchBanner
import com.watch.app.core.design.WatchPrimaryButton
import com.watch.app.core.design.WatchSecondaryButton
import com.watch.app.core.design.WatchTokens
import com.watch.app.core.network.ApiException
import com.watch.app.core.network.SseConnectionState
import com.watch.app.core.network.WatchHttpClient
import com.watch.app.core.network.WatchSseClient
import com.watch.app.core.offline.MessageOutboxStore
import com.watch.app.feature.call.CallMediaStage
import com.watch.app.feature.call.CallPanel
import com.watch.app.feature.call.LiveKitCallManager
import com.watch.app.feature.catalog.CatalogSource
import com.watch.app.feature.catalog.RoomMediaCatalogScreen
import com.watch.app.feature.catalog.RoomPlayActivityScreen
import com.watch.app.feature.catalog.VideoDirectoryProvider
import com.watch.app.feature.catalog.VideoDirectoryScreen
import com.watch.app.feature.catalog.rememberRoomActivityAvailability
import com.watch.app.feature.tours.TourTarget
import com.watch.app.feature.tours.tourTarget
import com.watch.app.feature.chat.RoomChatPanel
import com.watch.app.feature.chat.rememberRoomChatSession
import com.watch.app.feature.chat.rememberRoomChatSoundCoordinator
import com.watch.app.feature.chat.RoomChatRepository
import com.watch.app.feature.library.MediaLibraryRepository
import com.watch.app.feature.player.ExoPlayerStage
import com.watch.app.feature.player.LocalRoomPlayerVisible
import com.watch.app.feature.player.LocalFileFingerprinter
import com.watch.app.feature.player.LocalFileSelectionDialog
import com.watch.app.feature.player.localFileQueueReference
import com.watch.app.feature.player.RoomPlaybackController
import com.watch.app.feature.player.RoomBufferingPauseMonitor
import com.watch.app.feature.player.RoomBufferingPauseRepository
import com.watch.app.feature.player.RoomViewerPlayheadsPanel
import com.watch.app.feature.player.SharedBrowserStage
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

internal enum class RoomSideTab(val label: String) {
    CHAT("Chat"),
    QUEUE("Queue"),
    PEOPLE("People"),
    CALL("Call"),
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun RoomDetailScreen(
    roomId: String,
    currentUser: PublicUser,
    youTubeControlsMode: String,
    onYouTubeControlsChanged: () -> Unit,
    dataSaverMode: String,
    isPipMode: Boolean,
    httpClient: WatchHttpClient,
    sseClient: WatchSseClient,
    outboxStore: MessageOutboxStore,
    roomsRepository: RoomsRepository,
    roomQueueRepository: RoomQueueRepository,
    mediaLibraryRepository: MediaLibraryRepository,
    queueSuggestionsRepository: QueueSuggestionsRepository,
    roomChatRepository: RoomChatRepository,
    onPipEligibleChanged: (Boolean) -> Unit,
    onEnterPip: () -> Unit,
    onBackToRooms: () -> Unit,
    onOpenSearch: () -> Unit,
    onOpenAccount: () -> Unit,
    onOpenLibrary: () -> Unit,
    onOpenConnection: () -> Unit,
) {
    val titleColorState = rememberRoomTitleColorState(roomId, httpClient)
    val context = LocalContext.current
    val scope = rememberCoroutineScope()

    val playbackController = remember(roomId, currentUser.id) {
        RoomPlaybackController(
            context = context,
            roomId = roomId,
            http = httpClient,
            scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate),
            accountIdProvider = { currentUser.id },
        )
    }

    val bufferingPause = remember(httpClient, roomId) { RoomBufferingPauseRepository(httpClient, roomId) }
    RoomBufferingPauseMonitor(playbackController, bufferingPause)

    val callManager = remember(roomId) {
        LiveKitCallManager(
            context = context,
            roomId = roomId,
            http = httpClient,
            scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate),
        )
    }

    LaunchedEffect(playbackController, callManager, dataSaverMode) {
        playbackController.setAccountQualityMode(dataSaverMode)
        callManager.setAccountQualityMode(dataSaverMode)
    }

    DisposableEffect(roomId) {
        callManager.startMonitoringCallState()
        onDispose {
            onPipEligibleChanged(false)
            playbackController.release()
            callManager.release()
        }
    }

    var details by remember(roomId) { mutableStateOf<RoomDetailsResponse?>(null) }
    var queue by remember(roomId) { mutableStateOf(RoomQueueResponse(items = emptyList(), revision = 0)) }
    var presence by remember(roomId) { mutableStateOf<List<RoomPresenceMember>>(emptyList()) }
    var rosterRefreshInFlight by remember(roomId) { mutableStateOf(false) }
    var lastRosterMismatch by remember(roomId) { mutableStateOf<Pair<Set<String>, Set<String>>?>(null) }
    var playbackPerms by remember(roomId) { mutableStateOf(RoomPlaybackPermissions()) }
    var chatPerms by remember(roomId) {
        mutableStateOf(RoomChatPermissions(chatEnabled = false, canSend = false))
    }
    var loading by remember(roomId) { mutableStateOf(true) }
    var fatalError by remember(roomId) { mutableStateOf<String?>(null) }
    var photoBaseUrl by remember { mutableStateOf<String?>(null) }

    var stageMode by remember(roomId) { mutableStateOf(RoomStageMode.PLAYER) }
    var browserOpened by remember(roomId) { mutableStateOf(false) }
    val stageStates = rememberSaveableStateHolder()
    var selectedActivity by remember(roomId) { mutableStateOf("current") }
    var initialYouTubeQuery by remember(roomId) { mutableStateOf<String?>(null) }
    var selectedDirectory by remember(roomId) { mutableStateOf<VideoDirectoryProvider?>(null) }
    val activeActivity = rememberRoomActivityAvailability(roomId, httpClient, isPipMode)
    var seenActivityId by remember(roomId) { mutableStateOf<String?>(null) }
    LaunchedEffect(activeActivity?.id) {
        val activity = activeActivity ?: return@LaunchedEffect
        if (seenActivityId == activity.id) return@LaunchedEffect
        seenActivityId = activity.id
        if (stageMode == RoomStageMode.PLAYER) {
            selectedActivity = "current"
            stageMode = RoomStageMode.ACTIVITY
        }
    }
    var activeTab by remember(roomId) { mutableStateOf(RoomSideTab.CHAT) }
    var isFullscreen by remember(roomId) { mutableStateOf(false) }
    var showToolsSheet by remember(roomId) { mutableStateOf(false) }
    var sseState by remember(roomId) { mutableStateOf(SseConnectionState.CONNECTING) }
    var accessEnded by remember(roomId) { mutableStateOf(false) }
    var chatRefreshSignal by remember(roomId) { mutableIntStateOf(0) }
    var chatMutationSignal by remember(roomId) { mutableIntStateOf(0) }
    var readRefreshSignal by remember(roomId) { mutableIntStateOf(0) }
    var moderationRevision by remember(roomId) { mutableIntStateOf(0) }
    val typingUsers = remember(roomId) { mutableStateMapOf<String, Pair<String, Long>>() }
    var typingLabel by remember(roomId) { mutableStateOf<String?>(null) }

    val playerState by playbackController.state.collectAsState()
    val chatSound = rememberRoomChatSoundCoordinator(roomId, currentUser.id, roomChatRepository)
    val chatSession = rememberRoomChatSession(roomId, currentUser.id, roomChatRepository)
    var chatInViewport by remember(roomId) { mutableStateOf(false) }
    val minimumChatHeightPx = with(LocalDensity.current) { 48.dp.toPx() }
    SideEffect {
        chatSound.onViewingChanged(activeTab == RoomSideTab.CHAT && chatInViewport && !isFullscreen && !isPipMode)
    }
    val callState by callManager.state.collectAsState()

    val isOwner = details?.room?.role.equals("owner", ignoreCase = true)
    val canControlPlayback = isOwner || playbackPerms.canControl || playbackPerms.memberPlaybackEnabled
    LaunchedEffect(playbackController, isOwner) { playbackController.setPlaybackOwner(isOwner) }
    LaunchedEffect(playbackController, details?.room?.ownerId) {
        playbackController.setPeerOwnerId(details?.room?.ownerId)
    }

    var chooseNewLocalFile by remember(roomId) { mutableStateOf(false) }
    var pendingLocalFile by remember(roomId) { mutableStateOf<LocalFileFingerprinter.FingerprintedFile?>(null) }
    var localFileBusy by remember(roomId) { mutableStateOf(false) }
    var localFileError by remember(roomId) { mutableStateOf<String?>(null) }
    val localFileLauncher = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri: Uri? ->
        if (uri == null) {
            chooseNewLocalFile = false
            return@rememberLauncherForActivityResult
        }
        scope.launch {
            runCatching {
                val fp = withContext(Dispatchers.IO) {
                    LocalFileFingerprinter.compute(context.contentResolver, uri)
                }
                if (isOwner && (chooseNewLocalFile || playerState.snapshot?.source?.kind != "local-file")) {
                    localFileError = null
                    pendingLocalFile = fp
                } else if (playerState.snapshot?.source?.kind == "local-file") {
                    playbackController.attachMatchedLocalFile(fp.uri, fp.displayName, fp.digestHex)
                }
                stageMode = RoomStageMode.PLAYER
            }.onFailure { playbackController.reportFileSelectionError(it.message ?: "Could not open this video.") }
            chooseNewLocalFile = false
        }
    }

    fun chooseLocalFile(newSource: Boolean) {
        chooseNewLocalFile = newSource
        isFullscreen = false
        localFileLauncher.launch(arrayOf("video/*"))
    }

    fun refreshRoomData() {
        scope.launch {
            val loaded = try {
                details = roomsRepository.getRoomDetails(roomId)
                fatalError = null
                true
            } catch (e: Exception) {
                if (e is kotlinx.coroutines.CancellationException) throw e
                fatalError = e.message ?: "Could not load this room."
                false
            } finally {
                loading = false
            }
            if (!loaded) return@launch

            // The room can render while its independent panels load.
            launch { queue = loadRoomSupplementOrKeep(queue) { roomQueueRepository.getQueue(roomId) } }
            launch { presence = loadRoomSupplementOrKeep(presence) { roomsRepository.getRoomPresence(roomId).members } }
            launch { playbackPerms = loadRoomSupplementOrKeep(playbackPerms) { roomsRepository.getPlaybackPermissions(roomId) } }
            launch { chatPerms = loadRoomSupplementOrKeep(chatPerms) { roomsRepository.getChatPermissions(roomId) } }
        }
    }

    LaunchedEffect(roomId) {
        try {
            photoBaseUrl = httpClient.url("/profile-photos")
        } catch (_: ApiException) {
            photoBaseUrl = null
        }
        refreshRoomData()
        playbackController.loadInitialPlayback()
    }

    RoomPresenceHeartbeat(roomId, roomsRepository) { members ->
        presence = members
        val roster = details?.members
        if (roster != null && !rosterRefreshInFlight) {
            val ids = roster.map { it.userId.lowercase() }.toSet()
            val liveIds = members.map { it.id.lowercase() }.toSet()
            val mismatch = ids to liveIds
            if (ids != liveIds && lastRosterMismatch != mismatch) {
                lastRosterMismatch = mismatch
                rosterRefreshInFlight = true
                scope.launch {
                    try {
                        details = roomsRepository.getRoomDetails(roomId)
                    } catch (cancel: kotlinx.coroutines.CancellationException) {
                        throw cancel
                    } catch (_: Exception) {
                        lastRosterMismatch = null // Retry on the next presence heartbeat.
                    } finally {
                        rosterRefreshInFlight = false
                    }
                }
            }
        }
    }

    LaunchedEffect(roomId) {
        while (isActive) {
            val cutoff = System.currentTimeMillis() - 4_500L
            typingUsers.entries.removeAll { it.value.second < cutoff }
            val names = typingUsers.values.map { it.first }
            typingLabel = when (names.size) {
                0 -> null
                1 -> "${names[0]} is typing…"
                else -> "${names.take(2).joinToString(", ")} typing…"
            }
            delay(1_000L)
        }
    }

    LaunchedEffect(callState.remoteSpeakingActive) {
        playbackController.setRemoteSpeakingActive(callState.remoteSpeakingActive)
    }

    LaunchedEffect(playerState.userLoadedCurrentSource, playerState.youTubeVideoId, playerState.embeddedUrl, stageMode, loading, fatalError) {
        val eligible = !loading &&
            fatalError == null &&
            stageMode == RoomStageMode.PLAYER &&
            playerState.userLoadedCurrentSource &&
            playerState.youTubeVideoId == null && playerState.embeddedUrl == null
        onPipEligibleChanged(eligible)
    }

    DisposableEffect(roomId) {
        fun endRoomAccess() {
            scope.launch(Dispatchers.Main.immediate) {
                if (accessEnded) return@launch
                accessEnded = true
                playbackController.unloadSourceOnDevice()
                callManager.leaveCall()
                android.widget.Toast.makeText(context, "Room access has ended.", android.widget.Toast.LENGTH_LONG).show()
                onBackToRooms()
            }
        }
        val job = sseClient.subscribe(
            scope = CoroutineScope(SupervisorJob() + Dispatchers.IO),
            path = "/rooms/$roomId/playback/events",
            onState = { state ->
                scope.launch(Dispatchers.Main.immediate) {
                    sseState = state
                    if (state == SseConnectionState.CONNECTED) {
                        readRefreshSignal++
                        chatRefreshSignal++
                        chatMutationSignal++
                        if (!accessEnded) {
                            refreshRoomData()
                            playbackController.loadInitialPlayback()
                        }
                    }
                    chatSound.onConnectionChanged(state == SseConnectionState.CONNECTED)
                }
            },
            onAccessDenied = ::endRoomAccess,
            onEvent = { ev ->
                when (ev.event) {
                    "access-revoked" -> endRoomAccess()
                    "snapshot" -> {
                        runCatching { httpClient.json.decodeFromString<PlaybackResponse>(ev.data) }
                            .onSuccess { res ->
                                scope.launch(Dispatchers.Main.immediate) {
                                    playbackController.applySnapshotResponse(res)
                                }
                            }
                    }
                    "queue" -> {
                        runCatching { httpClient.json.decodeFromString<RoomQueueResponse>(ev.data) }
                            .onSuccess { q ->
                                scope.launch(Dispatchers.Main.immediate) { queue = q }
                            }
                    }
                    "messages", "message-change", "message-reactions" -> {
                        scope.launch(Dispatchers.Main.immediate) {
                            chatRefreshSignal += 1
                            if (ev.event == "message-change") chatMutationSignal++
                            if (ev.event == "messages") chatSound.onMessagesChanged()
                        }
                    }
                    "message-reads" -> {
                        scope.launch(Dispatchers.Main.immediate) { readRefreshSignal++ }
                    }
                    "members" -> {
                        scope.launch(Dispatchers.Main.immediate) { moderationRevision++ }
                        refreshRoomData()
                    }
                    "typing" -> {
                        runCatching { httpClient.json.decodeFromString<TypingEvent>(ev.data) }
                            .onSuccess { evTyping ->
                                if (!evTyping.userId.equals(currentUser.id, ignoreCase = true)) {
                                    scope.launch(Dispatchers.Main.immediate) {
                                        if (evTyping.isTyping) {
                                            typingUsers[evTyping.userId] = evTyping.displayName to System.currentTimeMillis()
                                        } else {
                                            typingUsers.remove(evTyping.userId)
                                        }
                                        val names = typingUsers.values.map { it.first }
                                        typingLabel = when (names.size) {
                                            0 -> null
                                            1 -> "${names[0]} is typing…"
                                            else -> "${names.take(2).joinToString(", ")} typing…"
                                        }
                                    }
                                }
                            }
                    }
                }
            },
        )
        onDispose { job.cancel() }
    }

    fun searchYouTube(query: String) {
        initialYouTubeQuery = query
        isFullscreen = false
        stageMode = RoomStageMode.CATALOG
    }

    if (isPipMode) {
        Box(modifier = Modifier.fillMaxSize().background(WatchTokens.colorBackground)) {
            ExoPlayerStage(
                controller = playbackController,
                isOwner = isOwner,
                canControlPlayback = canControlPlayback,
                youTubeControlsMode = youTubeControlsMode,
                onYouTubeControlsChanged = onYouTubeControlsChanged,
                isPipMode = true,
                onEnterPip = onEnterPip,
                onToggleFullscreen = { },
                onChooseLocalFile = ::chooseLocalFile,
                onSearchYouTube = ::searchYouTube,
                modifier = Modifier.fillMaxSize(),
            )
        }
        return
    }

    if (isFullscreen) {
        BackHandler { isFullscreen = false }
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(WatchTokens.colorBackground)
                .padding(8.dp),
            contentAlignment = Alignment.Center,
        ) {
            ExoPlayerStage(
                controller = playbackController,
                isOwner = isOwner,
                canControlPlayback = canControlPlayback,
                youTubeControlsMode = youTubeControlsMode,
                onYouTubeControlsChanged = onYouTubeControlsChanged,
                isPipMode = false,
                onEnterPip = onEnterPip,
                onToggleFullscreen = { isFullscreen = false },
                onChooseLocalFile = ::chooseLocalFile,
                onSearchYouTube = ::searchYouTube,
                modifier = Modifier.fillMaxWidth(),
            )
        }
        return
    }

    if (loading) {
        Box(modifier = Modifier.fillMaxSize().background(WatchTokens.colorBackground), contentAlignment = Alignment.Center) {
            CircularProgressIndicator(color = WatchTokens.colorTextPrimary)
        }
        return
    }

    if (fatalError != null && details == null) {
        Column(
            modifier = Modifier.fillMaxSize().background(WatchTokens.colorBackground).padding(20.dp),
            verticalArrangement = Arrangement.Center,
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            WatchBanner(message = fatalError!!, isError = true)
            Row(modifier = Modifier.padding(top = 12.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                WatchPrimaryButton(text = "Retry", onClick = { loading = true; refreshRoomData() })
                WatchSecondaryButton(text = "Back to rooms", onClick = onBackToRooms)
            }
        }
        return
    }

    val adaptiveInfo = currentWindowAdaptiveInfo()
    val isExpanded = adaptiveInfo.windowSizeClass.isWidthAtLeastBreakpoint(WindowSizeClass.WIDTH_DP_EXPANDED_LOWER_BOUND)

    fun playCatalogMedia(url: String, title: String) {
        scope.launch {
            runCatching {
                val response = playbackController.sendLoadUrlCommand(url, title)
                initialYouTubeQuery = null
                stageMode = RoomStageMode.PLAYER
                playbackController.playChosenMedia(response)
            }.onFailure { playbackController.reportFileSelectionError(it.message ?: "Could not play this source.") }
        }
    }
    val chatPosition = remember { BringIntoViewRequester() }
    val stageContent: @Composable (Modifier) -> Unit = { mod ->
        Column(modifier = mod, verticalArrangement = Arrangement.spacedBy(8.dp)) {
            RoomStageNavigation(
                mode = stageMode,
                onSelect = { mode ->
                    if (mode == RoomStageMode.ACTIVITY) selectedActivity = "current"
                    if (mode == RoomStageMode.SHARED_BROWSER) browserOpened = true
                    stageMode = mode
                },
                onOpenTools = { showToolsSheet = true },
                modifier = Modifier.fillMaxWidth().tourTarget(TourTarget.ROOM_STAGE),
            )

            Box(Modifier.fillMaxWidth()) {
                Column(
                    Modifier.fillMaxWidth().roomStageVisibility(stageMode == RoomStageMode.PLAYER),
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    stageStates.SaveableStateProvider("$roomId:PLAYER") {
                        CompositionLocalProvider(LocalRoomPlayerVisible provides (stageMode == RoomStageMode.PLAYER)) {
                            ExoPlayerStage(
                                controller = playbackController,
                                isOwner = isOwner,
                                canControlPlayback = canControlPlayback,
                                youTubeControlsMode = youTubeControlsMode,
                                onYouTubeControlsChanged = onYouTubeControlsChanged,
                                isPipMode = false,
                                onEnterPip = onEnterPip,
                                onToggleFullscreen = { isFullscreen = true },
                                onChooseLocalFile = ::chooseLocalFile,
                                onSearchYouTube = ::searchYouTube,
                                onAddMedia = { stageMode = RoomStageMode.CATALOG },
                                onInvite = { showToolsSheet = true },
                                modifier = Modifier.fillMaxWidth().tourTarget(TourTarget.ROOM_PLAYER),
                            )
                            RoomViewerPlayheadsPanel(roomId, playerState, httpClient)
                        }
                    }
                }
                if (stageMode != RoomStageMode.SHARED_BROWSER && stageMode != RoomStageMode.PLAYER) {
                    stageStates.SaveableStateProvider("$roomId:${stageMode.name}") {
                        when (stageMode) {
                            RoomStageMode.PLAYER -> Unit
                            RoomStageMode.CATALOG -> RoomMediaCatalogScreen(
                                roomId = roomId,
                                owner = isOwner,
                                http = httpClient,
                                currentActivity = activeActivity?.kind,
                                initialYouTubeQuery = initialYouTubeQuery,
                                queueRevision = queue.revision,
                                queueSize = queue.items.size,
                                onQueueUpdated = ::refreshRoomData,
                                onSource = { source ->
                                    when (source) {
                                        CatalogSource.LINK -> { initialYouTubeQuery = null; activeTab = RoomSideTab.QUEUE; stageMode = RoomStageMode.PLAYER }
                                        CatalogSource.FILE -> chooseLocalFile(true)
                                        CatalogSource.LIBRARY -> { activeTab = RoomSideTab.QUEUE; stageMode = RoomStageMode.PLAYER }
                                    }
                                },
                                onPick = ::playCatalogMedia,
                                onOpenActivity = { selectedActivity = it; stageMode = RoomStageMode.ACTIVITY },
                                onOpenDirectory = { selectedDirectory = it; stageMode = RoomStageMode.DIRECTORY },
                                onOpenCall = { activeTab = RoomSideTab.CALL; stageMode = RoomStageMode.CALL_MEDIA },
                                onOpenBrowser = { browserOpened = true; stageMode = RoomStageMode.SHARED_BROWSER },
                                onClose = { initialYouTubeQuery = null; stageMode = RoomStageMode.PLAYER },
                            )
                            RoomStageMode.DIRECTORY -> selectedDirectory?.let { provider ->
                                VideoDirectoryScreen(provider, onBack = { stageMode = RoomStageMode.CATALOG }, onPick = ::playCatalogMedia)
                            }
                            RoomStageMode.ACTIVITY -> RoomPlayActivityScreen(
                                roomId = roomId,
                                http = httpClient,
                                initialKind = selectedActivity,
                                roomOwner = isOwner,
                                onClose = { stageMode = RoomStageMode.PLAYER },
                            )
                            RoomStageMode.CALL_MEDIA -> CallMediaStage(
                                callManager = callManager,
                                onRequestJoinCall = { callManager.joinCall(joinMuted = true) },
                                modifier = Modifier.fillMaxWidth(),
                            )
                            RoomStageMode.SHARED_BROWSER -> Unit
                        }
                    }
                }
                if (browserOpened || stageMode == RoomStageMode.SHARED_BROWSER) {
                    Box(Modifier.fillMaxWidth().roomStageVisibility(stageMode == RoomStageMode.SHARED_BROWSER)) {
                        SharedBrowserStage(
                            roomId = roomId,
                            isOwner = isOwner,
                            currentUserId = currentUser.id,
                            http = httpClient,
                            members = details?.members.orEmpty().map { it.userId to it.displayName },
                        )
                    }
                }
            }
        }
    }

    val panelContent: @Composable (Modifier, Dp?) -> Unit = { mod, chatHistoryHeight ->
        Column(modifier = mod.bringIntoViewRequester(chatPosition), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            RoomSideNavigation(
                selectedTab = activeTab,
                counts = mapOf(
                    RoomSideTab.CHAT to chatSound.unreadCount,
                    RoomSideTab.QUEUE to queue.items.size,
                    RoomSideTab.PEOPLE to presence.count { it.inRoom },
                    RoomSideTab.CALL to (callState.participants.size.takeIf { it > 0 }
                        ?: callState.roomCallState?.participants?.size ?: 0),
                ),
                onSelect = { activeTab = it },
                modifier = Modifier.fillMaxWidth().tourTarget(TourTarget.ROOM_SIDE),
            )

            Box(modifier = (if (chatHistoryHeight == null) Modifier.weight(1f) else Modifier).fillMaxWidth()) {
                when (activeTab) {
                    RoomSideTab.CHAT -> RoomChatPanel(
                        roomId = roomId,
                        currentUserId = currentUser.id,
                        mentionMembers = details?.members.orEmpty(),
                        isOwner = isOwner,
                        chatEnabled = isOwner || (chatPerms.chatEnabled && chatPerms.canSend),
                        playbackAvailable = playerState.snapshot != null,
                        sseState = sseState,
                        refreshSignal = chatRefreshSignal,
                        typingLabel = typingLabel,
                        photoBaseUrl = photoBaseUrl,
                        repository = roomChatRepository,
                        session = chatSession,
                        outboxStore = outboxStore,
                        historyHeight = chatHistoryHeight,
                        viewing = chatInViewport && !isFullscreen && !isPipMode,
                        readRefreshSignal = readRefreshSignal,
                        mutationRefreshSignal = chatMutationSignal,
                        modifier = (if (chatHistoryHeight == null) Modifier.fillMaxSize() else Modifier.fillMaxWidth()).onGloballyPositioned { coordinates ->
                            val visible = coordinates.boundsInWindow().height >= minimumChatHeightPx
                            if (chatInViewport != visible) chatInViewport = visible
                        },
                    )
                    RoomSideTab.QUEUE -> Column(modifier = Modifier.fillMaxSize().verticalScroll(rememberScrollState())) {
                        RoomQueueSection(
                            roomId = roomId,
                            isOwner = isOwner,
                            currentUserId = currentUser.id,
                            queue = queue,
                            playbackRevision = playerState.snapshot?.revision ?: 0,
                            repository = roomQueueRepository,
                            mediaLibraryRepository = mediaLibraryRepository,
                            suggestionsRepository = queueSuggestionsRepository,
                            onPlayNowUrl = { url, title ->
                                val response = playbackController.sendLoadUrlCommand(url, title)
                                playbackController.playChosenMedia(response)
                                stageMode = RoomStageMode.PLAYER
                            },
                            onQueueSelected = { response ->
                                stageMode = RoomStageMode.PLAYER
                                playbackController.playChosenMedia(response)
                            },
                            onPickLocalFile = { chooseLocalFile(false) },
                            onChooseNewLocalFile = { chooseLocalFile(true) },
                            onQueueUpdated = { refreshRoomData() },
                        )
                    }
                    RoomSideTab.PEOPLE -> RoomPeoplePanel(
                        roomId = roomId,
                        isOwner = isOwner,
                        currentUserId = currentUser.id,
                        members = details?.members.orEmpty(),
                        presence = presence,
                        photoBaseUrl = photoBaseUrl,
                        repository = roomsRepository,
                        onRefreshRoom = ::refreshRoomData,
                    )
                    RoomSideTab.CALL -> CallPanel(
                        callManager = callManager,
                        onSwitchToCallMediaStage = { stageMode = RoomStageMode.CALL_MEDIA },
                        modifier = Modifier.fillMaxSize(),
                    )
                }
            }
        }
    }

    Scaffold(
        containerColor = WatchTokens.colorBackground,
        topBar = {
            RoomHeader(
                room = details?.room,
                titleColor = readableRoomTitleColor(titleColorState.snapshot?.color),
                currentUser = currentUser,
                avatarUrl = photoBaseUrl?.let { "$it/${currentUser.id}" },
                onBack = onBackToRooms,
                onOpenSearch = onOpenSearch,
                onOpenConnection = onOpenConnection,
                onOpenAccount = onOpenAccount,
                onJumpToChat = {
                    activeTab = RoomSideTab.CHAT
                    if (!isExpanded) scope.launch { chatPosition.bringIntoView() }
                },
            )
        },
    ) { padding ->
        if (isExpanded) {
            RoomSplitPane(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(padding)
                    .navigationBarsPadding()
                    .padding(horizontal = 16.dp, vertical = 8.dp),
                stage = { mod -> stageContent(mod.verticalScroll(rememberScrollState())) },
                conversation = { mod -> panelContent(mod, null) },
            )
        } else {
            BoxWithConstraints(
                modifier = Modifier.fillMaxSize().padding(padding).navigationBarsPadding(),
            ) {
                val contentHeight = rememberRoomContentHeight(maxHeight)
                val stageMaxHeight = (contentHeight - 12.dp).coerceAtLeast(320.dp)
                val panelHeight = (maxHeight - 12.dp).coerceAtLeast(0.dp)
                val historyHeight = (contentHeight * .34f).coerceIn(210.dp, 460.dp)
                Column(
                    modifier = Modifier.fillMaxSize().verticalScroll(rememberScrollState())
                        .padding(horizontal = 12.dp, vertical = 6.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    stageContent(Modifier.fillMaxWidth().heightIn(max = stageMaxHeight))
                    if (activeTab == RoomSideTab.CHAT) {
                        panelContent(Modifier.fillMaxWidth(), historyHeight)
                    } else {
                        panelContent(Modifier.fillMaxWidth().height(panelHeight), null)
                    }
                }
            }
        }
    }

    if (showToolsSheet && details != null) {
        RoomToolsSheet(
            details = details!!,
            titleColorState = titleColorState,
            moderationRevision = moderationRevision,
            currentUserId = currentUser.id,
            repository = roomsRepository,
            httpClient = httpClient,
            queueRepository = roomQueueRepository,
            suggestionsRepository = queueSuggestionsRepository,
            bufferingPause = bufferingPause,
            onRefreshRoom = ::refreshRoomData,
            onLeftRoom = {
                showToolsSheet = false
                onBackToRooms()
            },
            onAddWatchlistItemToQueue = { url, title ->
                scope.launch {
                    runCatching { roomQueueRepository.addQueueItem(roomId, url, title) }
                        .onSuccess { refreshRoomData() }
                }
            },
            onDismiss = { showToolsSheet = false },
        )
    }
    val selectedFile = pendingLocalFile
    if (selectedFile != null && isOwner) {
        fun submitLocalFile(title: String, queueOnly: Boolean) {
            if (localFileBusy) return
            localFileBusy = true
            localFileError = null
            scope.launch {
                try {
                    if (queueOnly) {
                        roomQueueRepository.addQueueItem(roomId, localFileQueueReference(selectedFile.digestHex), title,
                            com.watch.app.core.contracts.readLocalFileName(selectedFile.displayName))
                        playbackController.rememberLocalFile(selectedFile.uri, selectedFile.displayName, selectedFile.digestHex)
                        refreshRoomData()
                        activeTab = RoomSideTab.QUEUE
                    } else {
                        playbackController.loadLocalFileAsOwner(selectedFile.uri, selectedFile.displayName, selectedFile.digestHex, title)
                    }
                    stageMode = RoomStageMode.PLAYER
                    pendingLocalFile = null
                } catch (cancel: kotlinx.coroutines.CancellationException) {
                    throw cancel
                } catch (e: Exception) {
                    localFileError = e.message ?: "Could not share this local video."
                } finally { localFileBusy = false }
            }
        }
        LocalFileSelectionDialog(selectedFile, localFileBusy, localFileError,
            onDismiss = { pendingLocalFile = null; localFileError = null },
            onPlay = { submitLocalFile(it, false) }, onQueue = { submitLocalFile(it, true) })
    }
}

private suspend fun <T> loadRoomSupplementOrKeep(current: T, load: suspend () -> T): T =
    try {
        load()
    } catch (cancelled: kotlinx.coroutines.CancellationException) {
        throw cancelled
    } catch (_: Exception) {
        current
    }

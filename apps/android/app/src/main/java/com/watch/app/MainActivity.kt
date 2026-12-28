package com.watch.app

import android.content.Intent
import android.content.res.Configuration
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.key
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.saveable.rememberSaveableStateHolder
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.navigation3.runtime.NavKey
import androidx.navigation3.runtime.entryProvider
import androidx.navigation3.runtime.rememberNavBackStack
import androidx.navigation3.runtime.rememberSaveableStateHolderNavEntryDecorator
import androidx.navigation3.ui.NavDisplay
import com.watch.app.core.design.WatchBanner
import com.watch.app.core.design.WatchBrandLockup
import com.watch.app.core.design.WatchPrimaryButton
import com.watch.app.core.design.WatchSecondaryButton
import com.watch.app.core.design.WatchTheme
import com.watch.app.core.design.WatchTokens
import com.watch.app.core.offline.OutboxRetryWorker
import com.watch.app.core.performance.DevicePerformancePreferences
import com.watch.app.core.performance.LocalDevicePerformancePreferences
import com.watch.app.feature.account.AccountSettingsScreen
import com.watch.app.feature.account.ConfirmEmailChangeScreen
import com.watch.app.feature.auth.AuthViewModel
import com.watch.app.feature.tours.ProductTourHost
import com.watch.app.feature.tours.TourKind
import com.watch.app.feature.auth.WatchLinkParser
import com.watch.app.feature.auth.JoinInviteScreen
import com.watch.app.feature.auth.LandingScreen
import com.watch.app.feature.auth.LoginScreen
import com.watch.app.feature.auth.RegisterScreen
import com.watch.app.feature.auth.ResetPasswordScreen
import com.watch.app.feature.auth.VerifyEmailScreen
import com.watch.app.feature.auth.ViewerState
import com.watch.app.feature.discover.DiscoverScreen
import com.watch.app.feature.home.HomeScreen
import com.watch.app.feature.library.PrivateMediaPlayerScreen
import com.watch.app.feature.library.MediaLibraryScreen
import com.watch.app.feature.library.MediaProcessingScreen
import com.watch.app.feature.library.WatchHistoryScreen
import com.watch.app.feature.library.WatchlistScreen
import com.watch.app.feature.notifications.NotificationPollWorker
import com.watch.app.feature.notifications.push.PushWork
import com.watch.app.feature.social.AccountPresenceHeartbeat
import com.watch.app.feature.notifications.NotificationsScreen
import com.watch.app.feature.notifications.ForegroundNotificationHost
import com.watch.app.feature.notifications.ApiNotificationItem
import com.watch.app.feature.notifications.NotificationDestination
import com.watch.app.feature.notifications.NotificationNavigation
import com.watch.app.feature.player.PipHelper
import com.watch.app.feature.rooms.GuestRoomScreen
import com.watch.app.feature.rooms.RoomDetailScreen
import com.watch.app.feature.rooms.RoomsListScreen
import com.watch.app.feature.rooms.QueueSuggestionsScreen
import com.watch.app.feature.rooms.RoomScreeningsScreen
import com.watch.app.feature.rooms.RoomSlugRepository
import com.watch.app.feature.rooms.RoomSlugResolverScreen
import com.watch.app.feature.shell.CommandSearchSheet
import com.watch.app.feature.shell.ConnectionDiagnosticsScreen
import com.watch.app.feature.shell.HelpScreen
import com.watch.app.feature.shell.LegalDocumentScreen
import com.watch.app.feature.shell.WatchAppShell
import com.watch.app.feature.shell.WatchRoute
import com.watch.app.feature.shell.WatchTabDataCache
import com.watch.app.feature.shell.LocalWatchTabDataCache
import com.watch.app.feature.shell.tabStateKey
import com.watch.app.feature.social.DirectMessagesScreen
import com.watch.app.feature.social.FriendsScreen
import kotlinx.coroutines.launch

class MainActivity : ComponentActivity() {
    private val inPipMode = mutableStateOf(false)
    private val pipEligible = mutableStateOf(false)
    private val pendingDeepLinkRoute = mutableStateOf<WatchRoute?>(null)
    private val pendingNotification = mutableStateOf<NotificationDestination?>(null)

    override fun onCreate(savedInstanceState: Bundle?) {
        installSplashScreen()
        super.onCreate(savedInstanceState)
        WindowCompat.setDecorFitsSystemWindows(window, false)
        WindowCompat.getInsetsController(window, window.decorView).apply {
            isAppearanceLightStatusBars = false
            show(WindowInsetsCompat.Type.statusBars())
        }

        pendingDeepLinkRoute.value = WatchLinkParser.parse(intent)
        pendingNotification.value = NotificationNavigation.parse(intent)

        setContent {
            val app = application as WatchApplication
            val graph = app.graph
            val devicePerformance = remember { DevicePerformancePreferences(app) }
            val authViewModel: AuthViewModel = viewModel(
                factory = object : ViewModelProvider.Factory {
                    @Suppress("UNCHECKED_CAST")
                    override fun <T : ViewModel> create(modelClass: Class<T>): T {
                        return AuthViewModel(graph.authRepository) as T
                    }
                },
            )

            CompositionLocalProvider(LocalDevicePerformancePreferences provides devicePerformance) {
                WatchTheme {
                    Box(Modifier.fillMaxSize().background(WatchTokens.colorBackground)) {
                        Box(Modifier.fillMaxSize().windowInsetsPadding(WindowInsets.safeDrawing).imePadding()) {
                            WatchRootApp(
                                activity = this@MainActivity,
                                graph = graph,
                                authViewModel = authViewModel,
                                isPipMode = inPipMode.value,
                                pipEligible = pipEligible.value,
                                onPipEligibleChanged = { eligible ->
                                    pipEligible.value = eligible
                                    PipHelper.updateAutoEnter(this@MainActivity, eligible)
                                },
                                pendingDeepLinkRoute = pendingDeepLinkRoute.value,
                                onConsumeDeepLink = { pendingDeepLinkRoute.value = null },
                                pendingNotification = pendingNotification.value,
                                onConsumeNotification = { pendingNotification.value = null },
                            )
                        }
                    }
                }
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        pendingDeepLinkRoute.value = WatchLinkParser.parse(intent)
        pendingNotification.value = NotificationNavigation.parse(intent)
    }

    override fun onUserLeaveHint() {
        super.onUserLeaveHint()
        if (pipEligible.value && !inPipMode.value) {
            PipHelper.enterPip(this)
        }
    }

    override fun onPictureInPictureModeChanged(
        isInPictureInPictureMode: Boolean,
        newConfig: Configuration,
    ) {
        super.onPictureInPictureModeChanged(isInPictureInPictureMode, newConfig)
        inPipMode.value = isInPictureInPictureMode
    }

}

@Composable
private fun WatchRootApp(
    activity: ComponentActivity,
    graph: AppGraph,
    authViewModel: AuthViewModel,
    isPipMode: Boolean,
    pipEligible: Boolean,
    onPipEligibleChanged: (Boolean) -> Unit,
    pendingDeepLinkRoute: WatchRoute?,
    onConsumeDeepLink: () -> Unit,
    pendingNotification: NotificationDestination?,
    onConsumeNotification: () -> Unit,
) {
    val viewerState by authViewModel.viewerState.collectAsState()
    val apiOrigin = com.watch.app.BuildConfig.DEFAULT_API_ORIGIN
    (viewerState as? ViewerState.SignedIn)?.takeIf { it.verified }?.user?.id?.let { userId ->
        AccountPresenceHeartbeat(userId, graph.httpClient)
    }
    val backStack = rememberNavBackStack(WatchRoute.Home)
    var unreadNotifications by remember { mutableIntStateOf(0) }
    var showRoomCommandSearch by remember { mutableStateOf(false) }

    val currentRoute = (backStack.lastOrNull() as? WatchRoute) ?: WatchRoute.Landing

    fun replaceAll(vararg routes: WatchRoute) {
        backStack.clear()
        routes.forEach { backStack.add(it) }
    }

    fun navigateTo(route: WatchRoute) {
        if (route == WatchRoute.Home) {
            replaceAll(WatchRoute.Home)
            return
        }
        val top = backStack.lastOrNull() as? WatchRoute
        if (top == route) return
        backStack.add(route)
    }

    fun navigateTab(route: WatchRoute) {
        if (route == WatchRoute.Home) {
            replaceAll(WatchRoute.Home)
            return
        }
        replaceAll(WatchRoute.Home, route)
    }

    fun popBack() {
        if (backStack.size > 1) {
            backStack.removeAt(backStack.lastIndex)
        }
    }

    fun finishSignIn() {
        val invite = backStack.filterIsInstance<WatchRoute.JoinInvite>().lastOrNull()
        val slug = backStack.filterIsInstance<WatchRoute.RoomSlug>().lastOrNull()
        when {
            invite != null -> replaceAll(WatchRoute.Home, invite)
            slug != null -> replaceAll(WatchRoute.Home, slug)
            else -> replaceAll(WatchRoute.Home)
        }
    }

    LaunchedEffect(viewerState) {
        when (val viewer = viewerState) {
            is ViewerState.SignedIn -> {
                if (viewer.verified) {
                    OutboxRetryWorker.schedule(activity, viewer.user.id)
                    NotificationPollWorker.schedule(activity, viewer.user.id)
                    PushWork.enqueueRegistration(activity, viewer.user.id)
                }
                val top = backStack.lastOrNull() as? WatchRoute
                if (top == null || top == WatchRoute.Landing || top == WatchRoute.Login || top == WatchRoute.Register) {
                    finishSignIn()
                }
            }
            is ViewerState.SignedOut -> {
                NotificationPollWorker.cancel(activity)
                PushWork.cancel(activity)
                unreadNotifications = 0
                val top = backStack.lastOrNull() as? WatchRoute
                if (!top.isPublicRoute()) {
                    replaceAll(WatchRoute.Landing)
                }
            }
            is ViewerState.Unavailable -> {
                if (!((backStack.lastOrNull() as? WatchRoute).isPublicRoute())) {
                    replaceAll(WatchRoute.Landing)
                }
            }
            else -> Unit
        }
    }

    LaunchedEffect(pendingDeepLinkRoute, viewerState, currentRoute) {
        val target = pendingDeepLinkRoute ?: return@LaunchedEffect
        if (viewerState is ViewerState.Loading || (viewerState !is ViewerState.SignedIn && !currentRoute.isPublicRoute())) return@LaunchedEffect
        when (target) {
            is WatchRoute.RoomDetail -> {
                if (viewerState is ViewerState.SignedIn) {
                    replaceAll(WatchRoute.Home, target)
                } else {
                    navigateTo(WatchRoute.Login)
                }
            }
            else -> navigateTo(target)
        }
        onConsumeDeepLink()
    }

    val notificationScope = rememberCoroutineScope()
    LaunchedEffect(pendingNotification, viewerState) {
        val destination = pendingNotification ?: return@LaunchedEffect
        when (val viewer = viewerState) {
            is ViewerState.SignedIn -> {
                if (!viewer.verified) return@LaunchedEffect
                if (viewer.user.id.equals(destination.accountId, ignoreCase = true)) {
                    replaceAll(WatchRoute.Home, destination.route)
                    notificationScope.launch { runCatching { graph.notificationsRepository.markRead(destination.notificationId) } }
                }
                onConsumeNotification()
            }
            is ViewerState.SignedOut -> onConsumeNotification()
            else -> Unit
        }
    }

    LaunchedEffect(currentRoute) {
        if (currentRoute !is WatchRoute.RoomDetail && pipEligible) {
            onPipEligibleChanged(false)
        }
    }

    val isRedirecting = when (viewerState) {
        is ViewerState.SignedIn -> currentRoute == WatchRoute.Landing ||
            currentRoute == WatchRoute.Login || currentRoute == WatchRoute.Register
        is ViewerState.SignedOut, is ViewerState.Unavailable -> !currentRoute.isPublicRoute()
        else -> false
    }
    if (viewerState is ViewerState.Loading || isRedirecting) {
        Scaffold(containerColor = WatchTokens.colorBackground) { padding ->
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(padding),
                verticalArrangement = Arrangement.Center,
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                WatchBrandLockup(iconSize = 36.dp)
                Spacer(Modifier.height(16.dp))
                CircularProgressIndicator(color = WatchTokens.colorTextPrimary)
            }
        }
        return
    }

    val signedIn = viewerState as? ViewerState.SignedIn
    val signedInUser = signedIn?.user
    val verifiedUser = signedIn?.takeIf { it.verified }?.user
    val directCalls = remember(verifiedUser?.id, graph.httpClient) {
        verifiedUser?.let { com.watch.app.feature.directcall.DirectCallController(activity, it.id, graph.httpClient, graph.directMessagesRepository) }
    }
    DisposableEffect(directCalls) {
        directCalls?.monitor()
        onDispose { directCalls?.release() }
    }
    var avatarUrl by remember(signedInUser?.id) { mutableStateOf<String?>(null) }
    LaunchedEffect(signedInUser?.id, graph.httpClient) {
        val id = signedInUser?.id ?: return@LaunchedEffect
        try {
            avatarUrl = graph.httpClient.url("/profile-photos/$id")
        } catch (_: com.watch.app.core.network.ApiException) {
            // The next session refresh can resolve the photo when the API is available.
        }
    }

    fun openNotification(item: ApiNotificationItem) {
        val route = NotificationNavigation.route(item.kind, item.resourceId) ?: return
        if (route is WatchRoute.RoomDetail || route is WatchRoute.Screenings || route is WatchRoute.MediaProcessing) {
            navigateTo(route)
        } else navigateTab(route)
    }

    val navDisplayContent: @Composable (Modifier) -> Unit = { contentModifier ->
        Box(modifier = contentModifier) {
            if (viewerState is ViewerState.Unavailable) {
                val err = (viewerState as ViewerState.Unavailable).message
                if (currentRoute == WatchRoute.Landing) {
                    Column(
                        modifier = Modifier
                            .fillMaxSize()
                            .padding(20.dp),
                        verticalArrangement = Arrangement.Center,
                        horizontalAlignment = Alignment.CenterHorizontally,
                    ) {
                        WatchBrandLockup(iconSize = 32.dp)
                        Spacer(Modifier.height(16.dp))
                        WatchBanner(message = err, isError = true)
                        Spacer(Modifier.height(16.dp))
                        WatchPrimaryButton(
                            text = "Retry connection",
                            onClick = { authViewModel.refreshSession() },
                        )
                        Spacer(Modifier.height(8.dp))
                        WatchSecondaryButton(
                            text = "Connection diagnostics",
                            onClick = { navigateTo(WatchRoute.Connection) },
                        )
                    }
                }
            }

            NavDisplay(
                backStack = backStack,
                onBack = { popBack() },
                entryDecorators = listOf(
                    rememberSaveableStateHolderNavEntryDecorator(),
                ),
                entryProvider = entryProvider<NavKey> {
                    entry<WatchRoute.Landing> {
                        LandingScreen(
                            viewModel = authViewModel,
                            onOpenHome = { replaceAll(WatchRoute.Home) },
                            onOpenLogin = { navigateTo(WatchRoute.Login) },
                            onOpenRegister = { navigateTo(WatchRoute.Register) },
                            onOpenJoin = { navigateTo(WatchRoute.JoinInvite()) },
                            onOpenHelp = { navigateTo(WatchRoute.Help) },
                            onOpenTerms = { navigateTo(WatchRoute.Terms) },
                            onOpenPrivacy = { navigateTo(WatchRoute.Privacy) },
                        )
                    }
                    entry<WatchRoute.Login> {
                        LoginScreen(
                            viewModel = authViewModel,
                            onBack = { popBack() },
                            onSignedIn = { finishSignIn() },
                            onOpenRegister = { navigateTo(WatchRoute.Register) },
                            onOpenResetPassword = { navigateTo(WatchRoute.ResetPassword()) },
                            onOpenJoin = { navigateTo(WatchRoute.JoinInvite()) },
                        )
                    }
                    entry<WatchRoute.Register> {
                        RegisterScreen(
                            viewModel = authViewModel,
                            onBack = { popBack() },
                            onOpenLogin = { navigateTo(WatchRoute.Login) },
                            onOpenVerifyWithToken = { token -> navigateTo(WatchRoute.VerifyEmail(token)) },
                        )
                    }
                    entry<WatchRoute.VerifyEmail> { key ->
                        VerifyEmailScreen(
                            viewModel = authViewModel,
                            initialToken = key.token,
                            onBack = { popBack() },
                            onVerified = { finishSignIn() },
                        )
                    }
                    entry<WatchRoute.ResetPassword> { key ->
                        ResetPasswordScreen(
                            viewModel = authViewModel,
                            initialToken = key.token,
                            onBack = { popBack() },
                            onPasswordReset = { navigateTo(WatchRoute.Login) },
                        )
                    }
                    entry<WatchRoute.JoinInvite> { key ->
                        JoinInviteScreen(
                            authRepository = graph.authRepository,
                            authViewModel = authViewModel,
                            initialToken = key.token,
                            onBack = { popBack() },
                            onJoinedRoom = { roomId ->
                                if (signedInUser != null) {
                                    replaceAll(WatchRoute.Home, WatchRoute.RoomDetail(roomId))
                                } else {
                                    navigateTo(WatchRoute.RoomDetail(roomId))
                                }
                            },
                            onJoinedGuestRoom = { roomId ->
                                navigateTo(WatchRoute.GuestRoom(roomId))
                            },
                            onOpenLogin = { navigateTo(WatchRoute.Login) },
                        )
                    }
                    entry<WatchRoute.ConfirmEmailChange> { key ->
                        ConfirmEmailChangeScreen(
                            initialToken = key.token,
                            repository = graph.accountRepository,
                            onBack = { popBack() },
                            onConfirmed = {
                                authViewModel.markSignedOutLocal()
                                replaceAll(WatchRoute.Landing, WatchRoute.Login)
                            },
                        )
                    }
                    entry<WatchRoute.GuestRoom> { key ->
                        GuestRoomScreen(
                            roomId = key.roomId,
                            authRepository = graph.authRepository,
                            httpClient = graph.httpClient,
                            onBackToLanding = { replaceAll(WatchRoute.Landing) },
                            onPromotedToRoom = { roomId ->
                                authViewModel.refreshSession()
                                replaceAll(WatchRoute.Home, WatchRoute.RoomDetail(roomId))
                            },
                            onOpenLogin = { navigateTo(WatchRoute.Login) },
                        )
                    }
                    entry<WatchRoute.Home> {
                        if (signedInUser != null) {
                            ProductTourHost(TourKind.HOME, signedInUser.id) {
                            HomeScreen(
                                repository = graph.homeRepository,
                                viewerId = signedInUser.id,
                                onCreateRoom = { navigateTab(WatchRoute.Rooms(openCreate = true)) },
                                onJoinRoom = { navigateTo(WatchRoute.JoinInvite()) },
                                onOpenRooms = { navigateTab(WatchRoute.Rooms()) },
                                onOpenRoom = { roomId -> navigateTo(WatchRoute.RoomDetail(roomId)) },
                                onOpenDiscover = { navigateTab(WatchRoute.Discover) },
                                onOpenLibrary = { navigateTab(WatchRoute.MediaLibrary) },
                                onOpenFriends = { navigateTab(WatchRoute.Friends) },
                                onOpenHistory = { navigateTab(WatchRoute.WatchHistory) },
                                onMessageFriend = { friendId -> navigateTab(WatchRoute.Messages(initialUserId = friendId)) },
                                onPlayPrivateAsset = { id, title, position ->
                                    navigateTo(WatchRoute.PrivateMedia(id, title, position))
                                },
                            )
                            }
                        }
                    }
                    entry<WatchRoute.Discover> {
                        if (signedInUser != null) {
                            DiscoverScreen(
                                repository = graph.discoverRepository,
                                viewerId = signedInUser.id,
                                onCreateRoomFromTitle = { title ->
                                    navigateTab(WatchRoute.Rooms(openCreate = true, prefillTitle = title))
                                },
                            )
                        }
                    }
                    entry<WatchRoute.Rooms> { key ->
                        if (signedInUser != null) {
                            RoomsListScreen(
                                repository = graph.roomsRepository,
                                viewerId = signedInUser.id,
                                openCreateInitially = key.openCreate,
                                scheduleInitially = key.scheduleInitially,
                                prefillTitle = key.prefillTitle,
                                prefillUrl = key.prefillUrl,
                                onOpenRoom = { roomId -> navigateTo(WatchRoute.RoomDetail(roomId)) },
                                onOpenJoinInvite = { navigateTo(WatchRoute.JoinInvite()) },
                            )
                        }
                    }
                    entry<WatchRoute.RoomSlug> { key ->
                        if (signedInUser != null) {
                            val repository = remember(graph.httpClient) { RoomSlugRepository(graph.httpClient) }
                            RoomSlugResolverScreen(
                                slug = key.slug,
                                linkOrigin = key.linkOrigin,
                                repository = repository,
                                onOpenRoom = { id -> replaceAll(WatchRoute.Home, WatchRoute.RoomDetail(id)) },
                                onBack = { popBack() },
                            )
                        } else {
                            Column(
                                Modifier.fillMaxSize().padding(20.dp),
                                verticalArrangement = Arrangement.Center,
                                horizontalAlignment = Alignment.CenterHorizontally,
                            ) {
                                Text("Sign in to open this private room link.")
                                Spacer(Modifier.height(12.dp))
                                WatchPrimaryButton(text = "Sign in", onClick = { navigateTo(WatchRoute.Login) })
                                WatchSecondaryButton(text = "Back", onClick = { popBack() })
                            }
                        }
                    }
                    entry<WatchRoute.RoomDetail> { key ->
                        if (signedInUser != null) {
                            ProductTourHost(TourKind.ROOM, signedInUser.id, roomId = key.roomId, enabled = !isPipMode) {
                            RoomDetailScreen(
                                roomId = key.roomId,
                                currentUser = signedInUser,
                                youTubeControlsMode = signedIn.settings?.youtubeControlsMode ?: "watch",
                                onYouTubeControlsChanged = { authViewModel.refreshSession() },
                                dataSaverMode = signedIn.settings?.dataSaverMode ?: "auto",
                                isPipMode = isPipMode,
                                httpClient = graph.httpClient,
                                sseClient = graph.sseClient,
                                outboxStore = graph.outboxStore,
                                roomsRepository = graph.roomsRepository,
                                roomQueueRepository = graph.roomQueueRepository,
                                queueSuggestionsRepository = graph.queueSuggestionsRepository,
                                roomChatRepository = graph.roomChatRepository,
                                onPipEligibleChanged = onPipEligibleChanged,
                                onEnterPip = { PipHelper.enterPip(activity) },
                                onBackToRooms = { popBack() },
                                onOpenSearch = { showRoomCommandSearch = true },
                                onOpenAccount = { navigateTab(WatchRoute.Account) },
                                onOpenLibrary = { navigateTo(WatchRoute.MediaLibrary) },
                                onOpenConnection = { navigateTo(WatchRoute.Connection) },
                            )
                            }
                        }
                    }
                    entry<WatchRoute.QueueSuggestions> { key ->
                        if (signedInUser != null) {
                            QueueSuggestionsScreen(
                                roomId = key.roomId,
                                roomsRepository = graph.roomsRepository,
                                repository = graph.queueSuggestionsRepository,
                                currentUserId = signedInUser.id,
                                onSelectRoom = { id -> navigateTo(WatchRoute.QueueSuggestions(id)) },
                                onOpenRoom = { id -> navigateTo(WatchRoute.RoomDetail(id)) },
                                onBrowseRooms = { navigateTo(WatchRoute.Rooms()) },
                                onBack = { popBack() },
                            )
                        }
                    }
                    entry<WatchRoute.Screenings> { key ->
                        if (signedInUser != null) {
                            RoomScreeningsScreen(
                                roomId = key.roomId,
                                repository = graph.roomsRepository,
                                onSelectRoom = { id -> navigateTo(WatchRoute.Screenings(id)) },
                                onOpenRoom = { id -> navigateTo(WatchRoute.RoomDetail(id)) },
                                onCreateRoom = { navigateTo(WatchRoute.Rooms(openCreate = true, scheduleInitially = true)) },
                                onBack = { popBack() },
                            )
                        }
                    }
                    entry<WatchRoute.Friends> {
                        if (signedInUser != null) {
                            FriendsScreen(
                                repository = graph.friendsRepository,
                                onMessageFriend = { friendId -> navigateTab(WatchRoute.Messages(initialUserId = friendId)) },
                            )
                        }
                    }
                    entry<WatchRoute.Messages> { key ->
                        if (signedInUser != null) {
                            DirectMessagesScreen(
                                repository = graph.directMessagesRepository,
                                friendsRepository = graph.friendsRepository,
                                outboxStore = graph.outboxStore,
                                currentUserId = signedInUser.id,
                                initialUserId = key.initialUserId,
                                initialConversationId = key.conversationId,
                                onStartCall = { id, name, kind -> directCalls?.start(id, name, kind) },
                            )
                        }
                    }
                    entry<WatchRoute.Notifications> {
                        if (signedInUser != null) {
                            NotificationsScreen(
                                accountId = signedInUser.id,
                                repository = graph.notificationsRepository,
                                onOpenNotification = ::openNotification,
                                onUnreadCountChanged = { unreadNotifications = it },
                            )
                        }
                    }
                    entry<WatchRoute.MediaProcessing> { key ->
                        if (signedInUser != null) {
                            MediaProcessingScreen(key.assetId, graph.mediaLibraryRepository) { popBack() }
                        }
                    }
                    entry<WatchRoute.MediaLibrary> {
                        if (signedInUser != null) {
                            MediaLibraryScreen(
                                accountId = signedInUser.id,
                                repository = graph.mediaLibraryRepository,
                                onPlayAsset = { id, title, position ->
                                    navigateTo(WatchRoute.PrivateMedia(id, title, position))
                                },
                                onSharedToRoom = { roomId ->
                                    navigateTo(WatchRoute.RoomDetail(roomId))
                                },
                            )
                        }
                    }
                    entry<WatchRoute.PrivateMedia> { key ->
                        if (signedInUser != null) {
                            PrivateMediaPlayerScreen(
                                assetId = key.assetId,
                                title = key.title,
                                initialPositionMs = key.positionMs,
                                accountId = signedInUser.id,
                                http = graph.httpClient,
                                repository = graph.mediaLibraryRepository,
                                onBack = { popBack() },
                            )
                        }
                    }
                    entry<WatchRoute.Watchlist> {
                        if (signedInUser != null) {
                            WatchlistScreen(
                                repository = graph.mediaLibraryRepository,
                                onCreateRoomFromItem = { title, url ->
                                    navigateTab(WatchRoute.Rooms(openCreate = true, prefillTitle = title, prefillUrl = url))
                                },
                            )
                        }
                    }
                    entry<WatchRoute.WatchHistory> {
                        if (signedInUser != null) {
                            WatchHistoryScreen(
                                repository = graph.mediaLibraryRepository,
                                onPlayPrivateAsset = { id, title, position ->
                                    navigateTo(WatchRoute.PrivateMedia(id, title, position))
                                },
                            )
                        }
                    }
                    entry<WatchRoute.Account> {
                        if (signedInUser != null) {
                            AccountSettingsScreen(
                                user = signedInUser,
                                initialSettings = signedIn.settings,
                                repository = graph.accountRepository,
                                onViewerUpdated = { authViewModel.refreshSession() },
                                onSignedOut = { authViewModel.refreshSession() },
                                onOpenHelp = { navigateTo(WatchRoute.Help) },
                                onOpenDiagnostics = { navigateTo(WatchRoute.Connection) },
                                onReplayHome = { navigateTab(WatchRoute.Home) },
                                onReplayRoom = { roomId ->
                                    if (roomId == null) navigateTab(WatchRoute.Rooms()) else navigateTo(WatchRoute.RoomDetail(roomId))
                                },
                            )
                        }
                    }
                    entry<WatchRoute.Help> {
                        HelpScreen(
                            onBack = { popBack() },
                            onOpenConnection = { navigateTo(WatchRoute.Connection) },
                        )
                    }
                    entry<WatchRoute.Connection> {
                        ConnectionDiagnosticsScreen(
                            authRepository = graph.authRepository,
                            apiOrigin = apiOrigin,
                            window = activity.window,
                            onBack = { popBack() },
                        )
                    }
                    entry<WatchRoute.Terms> {
                        LegalDocumentScreen(
                            title = "Terms of Service",
                            isPrivacy = false,
                            onBack = { popBack() },
                        )
                    }
                    entry<WatchRoute.Privacy> {
                        LegalDocumentScreen(
                            title = "Privacy Policy",
                            isPrivacy = true,
                            onBack = { popBack() },
                        )
                    }
                },
            )
        }
    }

    val accountId = signedInUser?.id
    val tabCache = remember(accountId) { WatchTabDataCache() }
    val tabStateHolder = key(accountId) { rememberSaveableStateHolder() }
    val cachedNavContent: @Composable (Modifier) -> Unit = { modifier ->
        CompositionLocalProvider(LocalWatchTabDataCache provides tabCache) {
            val stateKey = currentRoute.tabStateKey()
            if (accountId != null && stateKey != null) {
                tabStateHolder.SaveableStateProvider("$accountId:$stateKey") {
                    navDisplayContent(modifier)
                }
            } else {
                navDisplayContent(modifier)
            }
        }
    }

    val isAuthEntryRoute = currentRoute is WatchRoute.Landing ||
        currentRoute is WatchRoute.Login ||
        currentRoute is WatchRoute.Register ||
        currentRoute is WatchRoute.VerifyEmail ||
        currentRoute is WatchRoute.ResetPassword ||
        currentRoute is WatchRoute.JoinInvite ||
        currentRoute is WatchRoute.ConfirmEmailChange

    if (signedInUser != null && !isAuthEntryRoute) {
        WatchAppShell(
            currentRoute = currentRoute,
            currentUser = signedInUser,
            avatarUrl = avatarUrl,
            unreadNotifications = unreadNotifications,
            onNavigate = { route ->
                when (route) {
                    WatchRoute.Home,
                    WatchRoute.Discover,
                    is WatchRoute.Rooms,
                    WatchRoute.Friends,
                    is WatchRoute.Messages,
                    WatchRoute.Notifications,
                    WatchRoute.MediaLibrary,
                    WatchRoute.Watchlist,
                    WatchRoute.WatchHistory,
                    WatchRoute.Account -> navigateTab(route)
                    else -> navigateTo(route)
                }
            },
            content = { modifier ->
                if (signedIn.sessionError != null) {
                    Column(modifier) {
                        WatchBanner(message = "Your saved session could not be verified. ${signedIn.sessionError}", isError = true)
                        WatchSecondaryButton("Retry connection", { authViewModel.refreshSession() })
                        cachedNavContent(Modifier.weight(1f).fillMaxSize())
                    }
                } else cachedNavContent(modifier)
            },
        )
    } else {
        cachedNavContent(Modifier.fillMaxSize())
    }

    if (verifiedUser != null) {
        ForegroundNotificationHost(
            accountId = verifiedUser.id,
            route = currentRoute,
            notifications = graph.notificationsRepository,
            messages = graph.directMessagesRepository,
            onUnreadCount = { unreadNotifications = it },
            onOpen = ::openNotification,
            onSessionExpired = { authViewModel.refreshSession() },
        )
    }

    if (directCalls != null && signedInUser != null) {
        com.watch.app.feature.directcall.DirectCallHost(directCalls, signedInUser.id)
    }

    if (showRoomCommandSearch) {
        CommandSearchSheet(
            onDismiss = { showRoomCommandSearch = false },
            onNavigate = { route ->
                showRoomCommandSearch = false
                navigateTab(route)
            },
        )
    }
}


private fun WatchRoute?.isPublicRoute(): Boolean = when (this) {
    WatchRoute.Landing, WatchRoute.Login, WatchRoute.Register,
    is WatchRoute.VerifyEmail, is WatchRoute.ResetPassword, is WatchRoute.JoinInvite,
    is WatchRoute.RoomSlug, is WatchRoute.ConfirmEmailChange, is WatchRoute.GuestRoom,
    WatchRoute.Help, WatchRoute.Connection, WatchRoute.Terms, WatchRoute.Privacy -> true
    else -> false
}

package com.watch.app.feature.player

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import com.watch.app.core.contracts.SharedBrowserSession
import com.watch.app.core.contracts.SharedBrowserScreenPreset
import com.watch.app.core.contracts.SharedBrowserOptions
import com.watch.app.core.contracts.SharedBrowserCloudProfile
import com.watch.app.core.design.WatchBanner
import com.watch.app.core.design.WatchDangerButton
import com.watch.app.core.design.WatchEmptyState
import com.watch.app.core.design.WatchIcons
import com.watch.app.core.design.WatchPrimaryButton
import com.watch.app.core.design.WatchSecondaryButton
import com.watch.app.core.network.ApiException
import com.watch.app.core.network.WatchHttpClient
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch

@Composable
fun SharedBrowserStage(
    roomId: String,
    isOwner: Boolean,
    currentUserId: String,
    http: WatchHttpClient,
    members: List<Pair<String, String>> = emptyList(),
) {
    val gateway = remember(http, roomId) { SharedBrowserGateway(http, roomId) }
    val requests = remember(gateway) { SharedBrowserRequestCoordinator() }
    val startRequest = rememberSaveable(roomId, saver = SharedBrowserStartRequest.Saver) { SharedBrowserStartRequest() }
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    val scope = rememberCoroutineScope()
    var session by remember(roomId) { mutableStateOf<SharedBrowserSession?>(null) }
    var connection by remember(roomId) { mutableStateOf<BrowserConnection?>(null) }
    var availability by remember(roomId) { mutableStateOf<String?>(null) }
    var feedback by remember(roomId) { mutableStateOf<String?>(null) }
    var busy by remember(roomId) { mutableStateOf(false) }
    var loading by remember(roomId) { mutableStateOf(true) }
    var status by remember(roomId) { mutableStateOf("disconnected") }
    var mediaStatus by remember(roomId) { mutableStateOf("waiting") }
    var textRequest by remember(roomId) { mutableIntStateOf(0) }
    var audioRequest by remember(roomId) { mutableIntStateOf(0) }
    var audioMuted by remember(roomId) { mutableStateOf(true) }
    var audioBlocked by remember(roomId) { mutableStateOf(false) }
    var navigationSequence by remember(roomId) { mutableIntStateOf(0) }
    var navigationRequest by remember(roomId) { mutableStateOf<BrowserNavigationRequest?>(null) }
    var navigationBusy by remember(roomId) { mutableStateOf(false) }
    var actionJob by remember(roomId) { mutableStateOf<Job?>(null) }
    var attemptedJoin by remember(roomId) { mutableStateOf<String?>(null) }
    var foregroundGeneration by remember(roomId) { mutableIntStateOf(0) }
    var displayPreset by rememberSaveable(roomId) { mutableStateOf<SharedBrowserScreenPreset?>(null) }
    var durationMinutes by rememberSaveable(roomId) { mutableStateOf("") }
    var browserOptions by remember(gateway) { mutableStateOf<SharedBrowserOptions?>(null) }
    var screenPresets by remember(gateway) { mutableStateOf<List<SharedBrowserScreenPreset>?>(null) }
    LaunchedEffect(gateway, isOwner) {
        if (isOwner) {
            try {
                val available = gateway.screenPresets().screenPresets
                screenPresets = available
                if (displayPreset !in available) displayPreset = null
            } catch (cancel: CancellationException) {
                throw cancel
            } catch (_: Exception) {
                screenPresets = null
                if (displayPreset != SharedBrowserScreenPreset.LOW_BANDWIDTH) displayPreset = null
            }
        }
    }
    var cloudProfiles by remember(gateway) { mutableStateOf(emptyList<SharedBrowserCloudProfile>()) }
    var cloudProfileId by rememberSaveable(roomId) { mutableStateOf<String?>(null) }

    LaunchedEffect(gateway, isOwner) {
        if (isOwner) {
            try {
                cloudProfiles = gateway.cloudProfiles().profiles
                if (cloudProfiles.none { it.id == cloudProfileId }) cloudProfileId = null
            } catch (cancel: CancellationException) {
                throw cancel
            } catch (_: Exception) {
                cloudProfiles = emptyList()
                cloudProfileId = null
            }
        }
    }

    LaunchedEffect(gateway, isOwner) {
        if (isOwner) {
            try {
                browserOptions = gateway.options()
            } catch (cancel: CancellationException) {
                throw cancel
            } catch (_: Exception) {
                // Older or disabled servers may not offer custom durations.
                browserOptions = null
            }
        }
    }

    fun disconnect() {
        connection = null
        status = "disconnected"
        mediaStatus = "waiting"
        audioRequest = 0
        audioMuted = true
        audioBlocked = false
        navigationRequest = null
        navigationBusy = false
    }

    suspend fun refresh() {
        val request = requests.beginRefresh() ?: return
        try {
            val next = gateway.session()
            if (!requests.isCurrent(request)) return
            if (next?.id != session?.id || next?.status != "running") {
                disconnect()
                attemptedJoin = null
            }
            session = next
            if (next != null) startRequest.clear()
            availability = null
        } catch (cancel: CancellationException) {
            throw cancel
        } catch (e: Exception) {
            if (!requests.isCurrent(request)) return
            val accessLost = e is ApiException && e.status in setOf(401, 403, 404, 503)
            val message = if (e is ApiException && e.status in setOf(404, 503)) {
                "Shared cloud browser is currently disabled on this server."
            } else e.message ?: "Could not load the shared browser."
            if (accessLost || session == null) {
                availability = message
                session = null
                attemptedJoin = null
                disconnect()
            } else feedback = message
        } finally {
            requests.finishRefresh(request)
            if (requests.isCurrent(request)) loading = false
        }
    }

    fun action(refreshOnNotFound: Boolean = false, block: suspend () -> Unit) {
        val request = requests.beginMutation() ?: return
        busy = true
        loading = false
        feedback = null
        actionJob = scope.launch {
            var shouldRefresh = false
            try {
                block()
            } catch (cancel: CancellationException) {
                throw cancel
            } catch (e: Exception) {
                feedback = e.message ?: "The browser action failed."
                shouldRefresh = refreshOnNotFound && e is ApiException && e.status == 404
            } finally {
                requests.finishMutation(request)
                if (requests.isCurrent(request)) busy = false
            }
            if (shouldRefresh && requests.isCurrent(request)) refresh()
        }
    }

    fun connect(active: SharedBrowserSession) {
        action(refreshOnNotFound = true) {
            disconnect()
            status = "connecting"
            try {
                connection = gateway.join(active, currentUserId)
            } catch (cancel: CancellationException) {
                throw cancel
            } catch (error: Exception) {
                disconnect()
                throw error
            }
        }
    }

    DisposableEffect(lifecycle) {
        val observer = LifecycleEventObserver { _, event ->
            if (event == Lifecycle.Event.ON_START) foregroundGeneration++
            if (event == Lifecycle.Event.ON_STOP) {
                requests.invalidate()
                actionJob?.cancel()
                actionJob = null
                busy = false
                disconnect()
                attemptedJoin = null
            }
        }
        lifecycle.addObserver(observer)
        onDispose { lifecycle.removeObserver(observer) }
    }
    LaunchedEffect(gateway, lifecycle) {
        lifecycle.repeatOnLifecycle(Lifecycle.State.STARTED) {
            while (isActive) {
                refresh()
                delay(15_000)
            }
        }
    }
    LaunchedEffect(session?.id, session?.status, foregroundGeneration, busy, lifecycle) {
        val active = session?.takeIf { it.status == "running" } ?: return@LaunchedEffect
        if (lifecycle.currentState.isAtLeast(Lifecycle.State.STARTED) && !busy &&
            connection == null && attemptedJoin != active.id) {
            attemptedJoin = active.id
            connect(active)
        }
    }
    SharedBrowserCredentialRenewal(
        gateway = gateway, session = session, userId = currentUserId, connection = connection,
        onRenewed = { previous, next ->
            if (connection === previous) {
                disconnect()
                status = "connecting"
                connection = next
            }
        },
        onFailure = { previous ->
            if (connection === previous) {
                disconnect()
                feedback = "The shared browser connection could not be renewed. Join again to reconnect."
            }
        },
    )

    LaunchedEffect(session?.controllerUserId, status) {
        if (status != "connected" || !session?.controllerUserId.equals(currentUserId, ignoreCase = true)) {
            navigationRequest = null
            navigationBusy = false
        }
    }

    Column(modifier = Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        feedback?.let { WatchBanner(message = it) }
        val active = session
        val joined = connection
        when {
            loading -> Text("Checking virtual browser…")
            availability != null -> WatchEmptyState(
                title = "Virtual browser unavailable", description = availability!!,
                icon = WatchIcons.Browser, actionLabel = "Retry",
                onAction = { scope.launch { refresh() } },
            )
            active == null || active.status == "ended" || active.status == "failed" -> {
                if (isOwner) SharedBrowserDisplayPicker(displayPreset, screenPresets, !busy && !loading) { displayPreset = it }
                if (isOwner) browserOptions?.let { options ->
                    SharedBrowserDurationPicker(options, durationMinutes, !busy && !loading) { durationMinutes = it }
                }
                if (isOwner) SharedBrowserCloudPicker(cloudProfiles, cloudProfileId, !busy && !loading) { cloudProfileId = it }
                WatchEmptyState(
                    title = "No active virtual browser",
                    description = if (isOwner) "Start an isolated shared browser session for the room." else "Waiting for the room owner to start a shared browser.",
                    icon = WatchIcons.Browser,
                    actionLabel = if (isOwner) "Start virtual browser" else "Refresh",
                    onAction = {
                        if (isOwner && durationMinutes.isNotEmpty() && browserDurationSeconds(durationMinutes, browserOptions) == null) {
                            feedback = "Choose a duration within the server limit or leave it blank."
                        } else if (isOwner) action {
                            val started = startRequest.start(gateway, displayPreset, browserDurationSeconds(durationMinutes, browserOptions), cloudProfileId)
                            if (started.status in setOf("failed", "ended")) {
                                session = null
                                feedback = "The previous browser start did not complete. You can try starting it again."
                            } else {
                                session = started
                                feedback = if (started.status == "running") null else "The shared browser is starting."
                            }
                        } else scope.launch { refresh() }
                    },
                )
            }
            else -> {
                if (active.status != "running") Text("Browser ${active.status}", style = MaterialTheme.typography.titleMedium)
                if (joined != null) {
                    val authorized = active.status == "running" && joined.controller &&
                        active.controllerUserId.equals(currentUserId, ignoreCase = true)
                    Box(Modifier.fillMaxWidth().aspectRatio(16f / 9f)) {
                        key(joined) {
                        SharedBrowserWebView(
                            connection = joined, authorized = authorized, textEntryRequest = textRequest,
                            audioRequest = audioRequest, requestedMuted = audioMuted,
                            navigationRequest = navigationRequest,
                            modifier = Modifier.fillMaxSize(), onStatus = { if (connection === joined) status = it },
                            onMediaStatus = { if (connection === joined) mediaStatus = it },
                            onAudioStatus = {
                                if (connection === joined) {
                                    audioMuted = it != "audible"
                                    audioBlocked = it == "blocked"
                                }
                            },
                            onNavigationStatus = { sequence, result ->
                                if (navigationRequest?.sequence == sequence) {
                                    navigationBusy = false
                                    if (result == "failed") feedback = "Browser navigation could not be sent. Check control and try again."
                                }
                            },
                        )
                        }
                    }
                    Text("Browser connection: $status")
                    if (status == "connected" && mediaStatus != "playing") {
                        Text(when (mediaStatus) {
                            "stalled" -> "Browser video stopped progressing."
                            "failed" -> "Browser media connection failed."
                            else -> "Waiting for browser video…"
                        })
                        if (mediaStatus in setOf("stalled", "failed")) {
                            WatchSecondaryButton("Reconnect video", onClick = { if (!busy) connect(active) })
                        }
                    }
                    if (status == "connected") {
                        WatchSecondaryButton(if (audioMuted) "Unmute browser audio" else "Mute browser audio", {
                            audioMuted = !audioMuted
                            audioBlocked = false
                            audioRequest++
                        })
                        if (audioBlocked) Text("Browser audio could not be enabled. Try again.")
                    }
                    if (authorized && status == "connected" && mediaStatus == "playing") {
                        Text(
                            "Tap to click · Drag to select · Two fingers to scroll · Hold for right-click",
                            style = MaterialTheme.typography.bodySmall,
                        )
                        WatchSecondaryButton(text = "Type text", onClick = { textRequest++ })
                        SharedBrowserNavigationControls(busy = navigationBusy) { action, address ->
                            if (!navigationBusy) {
                                feedback = null
                                navigationBusy = true
                                navigationSequence++
                                navigationRequest = BrowserNavigationRequest(navigationSequence, action, address)
                            }
                        }
                    }

                }
                if (active.status == "running") {
                    if (joined == null) {
                        WatchPrimaryButton(text = "Retry connection", busy = busy, enabled = !busy, onClick = { connect(active) })
                    } else {
                        WatchSecondaryButton(text = "Reconnect", onClick = { if (!busy) connect(active) })
                    }
                }
                if (isOwner) {
                    if (joined != null) {
                        SharedBrowserPermissions(
                            currentUserId = currentUserId, controllerUserId = active.controllerUserId, members = members,
                            enabled = active.status == "running" && !busy,
                            onAssign = { userId -> action { session = gateway.assign(active, userId) } },
                        )
                    }
                    WatchDangerButton(text = "Stop browser", onClick = {
                        if (!busy) action {
                            gateway.stop(active)
                            disconnect()
                            attemptedJoin = null
                            session = null
                        }
                    })
                }
            }
        }
    }
}

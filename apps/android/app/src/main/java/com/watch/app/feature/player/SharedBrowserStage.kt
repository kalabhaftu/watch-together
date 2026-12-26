package com.watch.app.feature.player

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.watch.app.core.contracts.SharedBrowserSession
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
    val scope = rememberCoroutineScope()
    var session by remember(roomId) { mutableStateOf<SharedBrowserSession?>(null) }
    var connection by remember(roomId) { mutableStateOf<BrowserConnection?>(null) }
    var availability by remember(roomId) { mutableStateOf<String?>(null) }
    var feedback by remember(roomId) { mutableStateOf<String?>(null) }
    var busy by remember(roomId) { mutableStateOf(false) }
    var loading by remember(roomId) { mutableStateOf(true) }
    var status by remember(roomId) { mutableStateOf("disconnected") }
    var textRequest by remember(roomId) { mutableIntStateOf(0) }
    var pickerOpen by remember(roomId) { mutableStateOf(false) }

    suspend fun refresh() {
        try {
            val next = gateway.session()
            if (next?.id != session?.id || next?.status != "running") {
                connection = null
                status = "disconnected"
            }
            session = next
            availability = null
        } catch (cancel: CancellationException) {
            throw cancel
        } catch (e: Exception) {
            availability = if (e is ApiException && e.status in setOf(404, 503)) {
                "Shared cloud browser is currently disabled on this server."
            } else e.message ?: "Could not load the shared browser."
            connection = null
            status = "disconnected"
        } finally {
            loading = false
        }
    }

    fun action(block: suspend () -> Unit) {
        if (busy) return
        scope.launch {
            busy = true
            feedback = null
            try {
                block()
            } catch (cancel: CancellationException) {
                throw cancel
            } catch (e: Exception) {
                feedback = e.message ?: "The browser action failed."
            } finally {
                busy = false
            }
        }
    }

    LaunchedEffect(gateway) {
        while (true) {
            if (!busy) refresh()
            delay(10_000)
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
                onAction = { action { refresh() } },
            )
            active == null || active.status == "ended" || active.status == "failed" -> WatchEmptyState(
                title = "No active virtual browser",
                description = if (isOwner) "Start an isolated shared browser session for the room." else "Waiting for the room owner to start a shared browser.",
                icon = WatchIcons.Browser,
                actionLabel = if (isOwner) "Start virtual browser" else "Refresh",
                onAction = { action { if (isOwner) session = gateway.start() else refresh() } },
            )
            else -> {
                Text("Session status: ${active.status}", style = MaterialTheme.typography.titleMedium)
                if (isOwner) {
                    Box {
                        WatchSecondaryButton(text = "Assign control", onClick = { pickerOpen = true })
                        DropdownMenu(expanded = pickerOpen, onDismissRequest = { pickerOpen = false }) {
                            val candidates = (listOf(currentUserId to "Room owner") + members)
                                .distinctBy { it.first.lowercase() }
                            DropdownMenuItem(text = { Text("View only") }, onClick = {
                                pickerOpen = false
                                action { session = gateway.assign(active, null) }
                            })
                            candidates.forEach { (id, name) ->
                                DropdownMenuItem(text = { Text(name) }, onClick = {
                                    pickerOpen = false
                                    action { session = gateway.assign(active, id) }
                                })
                            }
                        }
                    }
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (active.status == "running") {
                        WatchPrimaryButton(
                            text = if (joined == null) "Join browser" else "Reconnect",
                            busy = busy, enabled = !busy,
                            onClick = { action {
                                connection = null
                                status = "connecting"
                                connection = gateway.join(active)
                            } },
                        )
                    }
                    if (isOwner) WatchDangerButton(text = "Stop", onClick = {
                        action {
                            gateway.stop(active)
                            connection = null
                            session = null
                            refresh()
                        }
                    })
                }
                if (joined != null) {
                    val authorized = active.status == "running" &&
                        active.controllerUserId.equals(currentUserId, ignoreCase = true)
                    Box(Modifier.fillMaxWidth().aspectRatio(16f / 9f)) {
                        SharedBrowserWebView(
                            connection = joined, authorized = authorized, textEntryRequest = textRequest,
                            modifier = Modifier.fillMaxSize(), onStatus = { status = it },
                        )
                    }
                    Text("Browser connection: $status")
                    if (authorized && status == "connected") {
                        WatchSecondaryButton(text = "Type text", onClick = { textRequest++ })
                    }
                    WatchSecondaryButton(text = "Disconnect", onClick = {
                        connection = null
                        status = "disconnected"
                    })
                }
            }
        }
    }
}

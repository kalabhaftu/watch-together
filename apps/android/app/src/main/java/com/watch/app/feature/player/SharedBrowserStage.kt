package com.watch.app.feature.player

import android.annotation.SuppressLint
import android.webkit.CookieManager
import android.webkit.WebChromeClient
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import com.watch.app.core.contracts.SharedBrowserControllerRequest
import com.watch.app.core.contracts.SharedBrowserJoinResponse
import com.watch.app.core.contracts.SharedBrowserSession
import com.watch.app.core.contracts.SharedBrowserSessionResponse
import com.watch.app.core.contracts.SharedBrowserStartRequest
import com.watch.app.core.design.WatchBanner
import com.watch.app.core.design.WatchDangerButton
import com.watch.app.core.design.WatchEmptyState
import com.watch.app.core.design.WatchIcons
import com.watch.app.core.design.WatchPrimaryButton
import com.watch.app.core.design.WatchSecondaryButton
import com.watch.app.core.design.WatchTokens
import com.watch.app.core.network.ApiException
import com.watch.app.core.network.WatchHttpClient
import kotlinx.coroutines.launch
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import java.util.UUID

@SuppressLint("SetJavaScriptEnabled")
@Composable
fun SharedBrowserStage(
    roomId: String,
    isOwner: Boolean,
    currentUserId: String,
    http: WatchHttpClient,
) {
    val scope = rememberCoroutineScope()
    var session by remember { mutableStateOf<SharedBrowserSession?>(null) }
    var joinInfo by remember { mutableStateOf<SharedBrowserJoinResponse?>(null) }
    var gatewayUrl by remember { mutableStateOf<String?>(null) }
    var unavailableReason by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }
    var feedback by remember { mutableStateOf<String?>(null) }

    fun refresh() {
        scope.launch {
            try {
                val res: SharedBrowserSessionResponse = http.get("/rooms/$roomId/shared-browser/session")
                session = res.session
                unavailableReason = null
            } catch (e: ApiException) {
                unavailableReason = if (e.status == 404 || e.status == 503) {
                    "Shared cloud browser is currently disabled on this server."
                } else {
                    e.message
                }
            }
        }
    }

    LaunchedEffect(roomId) { refresh() }

    Column(modifier = Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        if (feedback != null) WatchBanner(message = feedback!!)

        when {
            unavailableReason != null -> {
                WatchEmptyState(
                    title = "Virtual browser unavailable",
                    description = unavailableReason!!,
                    icon = WatchIcons.Browser,
                    actionLabel = "Retry",
                    onAction = ::refresh,
                )
            }
            session == null || session?.status == "ended" -> {
                WatchEmptyState(
                    title = "No active virtual browser",
                    description = if (isOwner) "Start an isolated shared browser session for the room." else "Waiting for the room owner to start a shared browser.",
                    icon = WatchIcons.Browser,
                    actionLabel = if (isOwner) "Start virtual browser" else "Refresh",
                    onAction = {
                        if (!isOwner) refresh() else scope.launch {
                            busy = true
                            runCatching {
                                http.putJson<SharedBrowserStartRequest, SharedBrowserSessionResponse>(
                                    "/rooms/$roomId/shared-browser/session",
                                    SharedBrowserStartRequest(UUID.randomUUID().toString()),
                                )
                            }.onSuccess { session = it.session }
                                .onFailure { feedback = it.message }
                            busy = false
                        }
                    },
                )
            }
            gatewayUrl != null -> {
                Box(modifier = Modifier.fillMaxWidth().aspectRatio(16f / 9f)) {
                    AndroidView(
                        factory = { ctx ->
                            WebView(ctx).apply {
                                settings.javaScriptEnabled = true
                                settings.domStorageEnabled = true
                                settings.mediaPlaybackRequiresUserGesture = false
                                webChromeClient = WebChromeClient()
                                webViewClient = WebViewClient()
                                loadUrl(gatewayUrl!!)
                            }
                        },
                        modifier = Modifier.fillMaxSize(),
                    )
                }
            }
            else -> {
                val active = session!!
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Session status: ${active.status}", style = MaterialTheme.typography.titleMedium)
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        WatchPrimaryButton(
                            text = if (busy) "Joining…" else "Connect to browser",
                            busy = busy,
                            enabled = active.status == "running",
                            onClick = {
                                scope.launch {
                                    busy = true
                                    try {
                                        val res: SharedBrowserJoinResponse = http.postEmpty(
                                            "/rooms/$roomId/shared-browser/session/${active.id}/join-credential",
                                        )
                                        joinInfo = res
                                        val target = http.url(res.gatewayPath)
                                        val parsed = target.toHttpUrlOrNull()
                                        if (parsed != null) {
                                            val cm = CookieManager.getInstance()
                                            cm.setAcceptCookie(true)
                                            http.cookieJar.loadForRequest(parsed).forEach { cookie ->
                                                cm.setCookie(target, "${cookie.name}=${cookie.value}")
                                            }
                                            cm.flush()
                                        }
                                        gatewayUrl = target
                                    } catch (e: ApiException) {
                                        feedback = e.message
                                    } finally {
                                        busy = false
                                    }
                                }
                            },
                        )
                        if (isOwner) {
                            if (active.controllerUserId != currentUserId.lowercase()) {
                                WatchSecondaryButton(text = "Take control", onClick = {
                                    scope.launch {
                                        runCatching {
                                            http.putJson<SharedBrowserControllerRequest, SharedBrowserSessionResponse>(
                                                "/rooms/$roomId/shared-browser/session/${active.id}/controller",
                                                SharedBrowserControllerRequest(currentUserId.lowercase(), active.revision),
                                            )
                                        }.onSuccess { session = it.session }
                                    }
                                })
                            }
                            WatchDangerButton(text = "Stop", onClick = {
                                scope.launch {
                                    runCatching { http.deleteNoContent("/rooms/$roomId/shared-browser/session/${active.id}") }
                                        .onSuccess { session = null; gatewayUrl = null; joinInfo = null }
                                }
                            })
                        }
                    }
                    joinInfo?.let {
                        Text("Session expires ${it.expiresAt}", style = MaterialTheme.typography.bodySmall, color = WatchTokens.colorTextMuted)
                    }
                }
            }
        }
    }
}

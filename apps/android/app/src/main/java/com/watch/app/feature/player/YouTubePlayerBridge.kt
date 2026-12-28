package com.watch.app.feature.player

import com.watch.app.core.design.WatchColors

import android.annotation.SuppressLint
import android.content.Intent
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.key
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import com.watch.app.core.contracts.PlaybackSnapshot
import com.watch.app.core.contracts.YouTubeEligibilityResponse
import com.watch.app.core.design.WatchIcon
import com.watch.app.core.design.WatchIcons
import com.watch.app.core.design.WatchPrimaryButton
import com.watch.app.core.design.WatchSecondaryButton
import com.watch.app.core.design.WatchTokens
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlin.math.abs

@SuppressLint("SetJavaScriptEnabled")
@Composable
fun YouTubePlayerStage(
    videoId: String,
    eligibility: YouTubeEligibilityResponse?,
    onRetryEligibility: () -> Unit,
    snapshot: PlaybackSnapshot,
    serverOffsetMs: Long,
    canControlPlayback: Boolean,
    nativeControls: Boolean,
    outputVolume: Float,
    onPlay: () -> Unit,
    onPause: () -> Unit,
    onSeek: (Long) -> Unit,
    onProgress: (Long, Long) -> Unit,
    onAvailableRates: (String, List<Double>) -> Unit = { _, _ -> },
    onEnded: (Long) -> Unit = {},
    onBuffering: (String, Boolean) -> Unit = { _, _ -> },
) {
    val stageVisible = LocalRoomPlayerVisible.current
    if (!Regex("^[A-Za-z0-9_-]{11}$").matches(videoId)) {
        Text("Invalid YouTube video ID.")
        return
    }
    val context = LocalContext.current
    var userLoaded by remember(videoId) { mutableStateOf(false) }
    var webViewRef by remember(videoId, nativeControls, canControlPlayback) { mutableStateOf<WebView?>(null) }
    var playerReady by remember(videoId, nativeControls, canControlPlayback) { mutableStateOf(false) }
    var apiUnavailable by remember(videoId, nativeControls, canControlPlayback) { mutableStateOf(false) }
    var localPlayback by remember(videoId) { mutableStateOf(false) }
    var attempt by remember(videoId) { mutableStateOf(0) }
    val latestSnapshot by rememberUpdatedState(snapshot)
    val latestOffset by rememberUpdatedState(serverOffsetMs)
    val latestPlay by rememberUpdatedState(onPlay)
    val latestPause by rememberUpdatedState(onPause)
    val latestSeek by rememberUpdatedState(onSeek)
    val latestProgress by rememberUpdatedState(onProgress)
    val latestRates by rememberUpdatedState(onAvailableRates)
    val latestEnded by rememberUpdatedState(onEnded)
    val latestBuffering by rememberUpdatedState(onBuffering)
    var lastDuration by remember(videoId) { mutableLongStateOf(0L) }

    DisposableEffect(videoId) {
        onDispose { latestBuffering(videoId, false) }
    }

    when {
        eligibility == null -> {
            Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                Text("Checking YouTube availability…", color = WatchColors.textSecondary)
            }
        }
        eligibility.status != "allowed" -> {
            Column(
                modifier = Modifier.fillMaxSize().padding(20.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(8.dp, Alignment.CenterVertically),
            ) {
                WatchIcon(WatchIcons.Unavailable, null, size = 32.dp, tint = WatchTokens.colorWarning)
                Text("YouTube embedding is unavailable (${eligibility.reason ?: "restricted"})", style = MaterialTheme.typography.titleSmall)
                if (eligibility.status != "blocked") {
                    WatchSecondaryButton(text = "Retry availability check", onClick = onRetryEligibility)
                }
                WatchSecondaryButton(
                    text = "Open on YouTube",
                    onClick = {
                        context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("https://www.youtube.com/watch?v=$videoId")))
                    },
                )
            }
        }
        !userLoaded -> {
            Column(
                modifier = Modifier.fillMaxSize().padding(20.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(10.dp, Alignment.CenterVertically),
            ) {
                WatchIcon(WatchIcons.WatchMark, null, size = 32.dp)
                Text(snapshot.title, style = MaterialTheme.typography.titleMedium)
                Text(
                    "Provided via YouTube's official privacy-enhanced player.",
                    style = MaterialTheme.typography.bodySmall,
                    color = WatchColors.textMuted,
                )
                WatchPrimaryButton(
                    text = "Load YouTube player",
                    onClick = { userLoaded = true },
                )
            }
        }
        localPlayback -> YouTubeDevicePlayback(videoId) { localPlayback = false }
        apiUnavailable -> {
            Column(
                Modifier.fillMaxSize().padding(20.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(8.dp, Alignment.CenterVertically),
            ) {
                Text("YouTube’s room player could not initialize.")
                WatchPrimaryButton("Play on this device only", onClick = { localPlayback = true })
                Text("Room synchronization is unavailable in local playback.", style = MaterialTheme.typography.bodySmall)
                WatchSecondaryButton("Retry room playback", onClick = {
                    playerReady = false
                    apiUnavailable = false
                    attempt++
                })
            }
        }
        else -> {
            LaunchedEffect(videoId, attempt, playerReady) {
                if (!playerReady) {
                    delay(15_000)
                    if (!playerReady) apiUnavailable = true
                }
            }
            key(attempt) {
            val bridge: YouTubeJsBridge = remember(videoId, nativeControls, canControlPlayback) {
                YouTubeJsBridge(
                    onReadyCallback = { playerReady = true },
                    onStateChangeCallback = { stateCode, currentSec, fromSync ->
                        latestBuffering(videoId, stateCode == 3)
                        if (stateCode == 0) {
                            latestEnded(lastDuration.takeIf { it > 0 } ?: (currentSec * 1000).toLong())
                        }
                        if (!canControlPlayback || fromSync) return@YouTubeJsBridge
                        when (stateCode) {
                            1 -> if (!latestSnapshot.isPlaying) { latestPlay(); return@YouTubeJsBridge }
                            2 -> if (latestSnapshot.isPlaying) { latestPause(); return@YouTubeJsBridge }
                        }
                        val expectedSec = PlaybackSyncClock.expectedPositionMs(latestSnapshot, latestOffset) / 1000.0
                        if (currentSec.isFinite() && currentSec >= 0 && abs(currentSec - expectedSec) > 2.0 && stateCode in listOf(1, 2, 3)) {
                            latestSeek((currentSec * 1000.0).toLong())
                        }
                    },
                    onProgressCallback = { position, duration -> lastDuration = duration; latestProgress(position, duration) },
                    onRatesCallback = { rates -> latestRates(videoId, rates) },
                )
            }

            LaunchedEffect(playerReady, videoId, nativeControls, canControlPlayback, snapshot.revision) {
                if (!playerReady) return@LaunchedEffect
                while (isActive) {
                    val current = latestSnapshot
                    val targetSec = PlaybackSyncClock.expectedPositionMs(current, latestOffset) / 1000.0
                    val js = """
                        (function() {
                          var p = window.watchPlayer;
                          if (!p || !p.getPlayerState) return;
                          var state = p.getPlayerState(), cur = p.getCurrentTime(), duration = p.getDuration();
                          var target = Math.min($targetSec, Math.max(0, duration - ${if (current.isPlaying) 0.25 else 0.0}));
                          var seek = Number.isFinite(cur) && Number.isFinite(duration) && duration > 0 &&
                            Math.abs(cur - target) > ${if (current.isPlaying) 2.0 else 0.5};
                          var play = ${current.isPlaying} && (state === -1 || state === 2 || state === 5);
                          var pause = !${current.isPlaying} && (state === 1 || state === 3);
                          if (seek || play || pause) window.watchSyncUntil = Date.now() + 1200;
                          if (seek) p.seekTo(target, true);
                          if (p.getPlaybackRate() !== ${current.playbackRate}) p.setPlaybackRate(${current.playbackRate});
                          if (play) p.playVideo();
                          if (pause) p.pauseVideo();
                        })();
                    """.trimIndent()
                    val view = webViewRef
                    if (view != null) view.post { view.evaluateJavascript(js, null) }
                    delay(1_500)
                }
            }

            LaunchedEffect(playerReady, outputVolume) {
                val wv = webViewRef ?: return@LaunchedEffect
                if (playerReady) {
                    val volume = (outputVolume.coerceIn(0f, 1f) * 100).toInt()
                    wv.post { wv.evaluateJavascript("window.watchPlayer?.setVolume($volume);", null) }
                }
            }

            key(videoId, nativeControls, canControlPlayback) { AndroidView(
                factory = { ctx ->
                    WebView(ctx).apply {
                        settings.javaScriptEnabled = true
                        settings.domStorageEnabled = true
                        settings.mediaPlaybackRequiresUserGesture = false
                        settings.mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
                        webChromeClient = WebChromeClient()
                        webViewClient = object : WebViewClient() {
                            override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
                                val navigation = request ?: return true
                                if (!navigation.isForMainFrame) return false
                                val uri = navigation.url
                                if (uri.scheme == "https" && uri.host in setOf("www.youtube.com", "youtube.com") && uri.path == "/watch") {
                                    try {
                                        ctx.startActivity(Intent(Intent.ACTION_VIEW, uri))
                                    } catch (_: android.content.ActivityNotFoundException) {
                                        // No external browser is installed.
                                    }
                                }
                                return true
                            }
                        }
                        installYouTubeBridge(bridge)
                        val html = buildYouTubeEmbedHtml(videoId, nativeControls)
                        loadDataWithBaseURL("https://www.youtube-nocookie.com", html, "text/html", "utf-8", null)
                        webViewRef = this
                    }
                },
                modifier = Modifier.fillMaxSize(),
                update = { view -> view.visibility = if (stageVisible) android.view.View.VISIBLE else android.view.View.INVISIBLE },
                onRelease = { view ->
                    bridge.close()
                    if (webViewRef === view) webViewRef = null
                    view.removeJavascriptInterface("WatchBridge")
                    view.stopLoading()
                    view.destroy()
                },
            ) }
            }
        }
    }
}

internal class YouTubeJsBridge(
    private val onReadyCallback: () -> Unit,
    private val onStateChangeCallback: (Int, Double, Boolean) -> Unit,
    private val onProgressCallback: (Long, Long) -> Unit,
    private val onRatesCallback: (List<Double>) -> Unit,
) {
    private val main = Handler(Looper.getMainLooper())
    @Volatile private var active = true
    fun close() { active = false }
    private fun dispatch(action: () -> Unit) { main.post { if (active) action() } }

    @JavascriptInterface
    fun onReady() {
        dispatch(onReadyCallback)
    }

    @JavascriptInterface
    fun onStateChange(stateCode: Int, currentSec: Double, fromSync: Boolean) {
        dispatch { onStateChangeCallback(stateCode, currentSec, fromSync) }
    }

    @JavascriptInterface
    fun onProgress(positionSec: Double, durationSec: Double) {
        if (positionSec.isFinite() && durationSec.isFinite() && positionSec >= 0 && durationSec > 0) {
            dispatch { onProgressCallback((positionSec * 1000).toLong(), (durationSec * 1000).toLong()) }
        }
    }

    @JavascriptInterface
    fun onRates(value: String) {
        val rates = PlaybackRateOptions.parseYouTube(value)
        if (rates.isNotEmpty()) dispatch { onRatesCallback(rates) }
    }
}

private fun WebView.installYouTubeBridge(bridge: YouTubeJsBridge) {
    addJavascriptInterface(bridge, "WatchBridge")
}

private fun buildYouTubeEmbedHtml(videoId: String, nativeControls: Boolean): String {
    return """
        <!DOCTYPE html>
        <html>
        <head>
          <meta name="viewport" content="width=device-width,initial-scale=1.0,maximum-scale=1.0,user-scalable=no"/>
          <style>html,body,#player{margin:0;padding:0;width:100%;height:100%;background:#000;overflow:hidden;}</style>
        </head>
        <body>
          <div id="player"></div>
          <script src="https://www.youtube.com/iframe_api"></script>
          <script>
            function onYouTubeIframeAPIReady() {
              window.watchPlayer = new YT.Player('player', {
                videoId: '$videoId',
                host: 'https://www.youtube-nocookie.com',
                playerVars: { playsinline: 1, rel: 0, controls: ${if (nativeControls) 1 else 0}, origin: 'https://www.youtube-nocookie.com' },
                events: {
                  onReady: function() {
                    WatchBridge.onReady();
                    WatchBridge.onRates((window.watchPlayer.getAvailablePlaybackRates() || []).join(','));
                    setInterval(function() {
                      if (window.watchPlayer?.getDuration) WatchBridge.onProgress(window.watchPlayer.getCurrentTime(), window.watchPlayer.getDuration());
                    }, 1000);
                  },
                  onStateChange: function(e) {
                    if (window.watchPlayer?.getAvailablePlaybackRates) WatchBridge.onRates((window.watchPlayer.getAvailablePlaybackRates() || []).join(','));
                    var t = window.watchPlayer && window.watchPlayer.getCurrentTime ? window.watchPlayer.getCurrentTime() : 0;
                    WatchBridge.onStateChange(e.data, t, Date.now() < (window.watchSyncUntil || 0));
                  }
                }
              });
            }
          </script>
        </body>
        </html>
    """.trimIndent()
}

package com.watch.app.feature.player

import com.watch.app.core.design.WatchColors

import android.annotation.SuppressLint
import android.content.Intent
import android.net.Uri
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
) {
    val context = LocalContext.current
    var userLoaded by remember(videoId) { mutableStateOf(false) }
    var webViewRef by remember { mutableStateOf<WebView?>(null) }
    var playerReady by remember(videoId) { mutableStateOf(false) }
    val latestSnapshot by rememberUpdatedState(snapshot)
    val latestOffset by rememberUpdatedState(serverOffsetMs)
    val latestPlay by rememberUpdatedState(onPlay)
    val latestPause by rememberUpdatedState(onPause)
    val latestSeek by rememberUpdatedState(onSeek)
    val latestProgress by rememberUpdatedState(onProgress)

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
        else -> {
            val bridge: YouTubeJsBridge = remember<YouTubeJsBridge>(videoId, canControlPlayback) {
                YouTubeJsBridge(
                    onReadyCallback = { playerReady = true },
                    onStateChangeCallback = { stateCode, currentSec ->
                        if (!canControlPlayback) return@YouTubeJsBridge
                        when (stateCode) {
                            1 -> if (!latestSnapshot.isPlaying) latestPlay()
                            2 -> if (latestSnapshot.isPlaying) latestPause()
                        }
                        val expectedSec = PlaybackSyncClock.expectedPositionMs(latestSnapshot, latestOffset) / 1000.0
                        if (abs(currentSec - expectedSec) > 2.0 && stateCode in listOf(1, 2, 3)) {
                            latestSeek((currentSec * 1000.0).toLong())
                        }
                    },
                    onProgressCallback = { position, duration -> latestProgress(position, duration) },
                )
            }

            LaunchedEffect(playerReady, snapshot.revision, snapshot.isPlaying, snapshot.playbackRate) {
                val wv = webViewRef ?: return@LaunchedEffect
                if (!playerReady) return@LaunchedEffect
                val targetSec = PlaybackSyncClock.expectedPositionMs(snapshot, serverOffsetMs) / 1000.0
                val js = """
                    if (window.watchPlayer) {
                      var cur = window.watchPlayer.getCurrentTime ? window.watchPlayer.getCurrentTime() : 0;
                      if (Math.abs(cur - $targetSec) > 1.5) window.watchPlayer.seekTo($targetSec, true);
                      window.watchPlayer.setPlaybackRate(${snapshot.playbackRate});
                      if (${snapshot.isPlaying}) window.watchPlayer.playVideo(); else window.watchPlayer.pauseVideo();
                    }
                """.trimIndent()
                wv.post { wv.evaluateJavascript(js, null) }
            }

            LaunchedEffect(playerReady, outputVolume) {
                val wv = webViewRef ?: return@LaunchedEffect
                if (playerReady) {
                    val volume = (outputVolume.coerceIn(0f, 1f) * 100).toInt()
                    wv.post { wv.evaluateJavascript("window.watchPlayer?.setVolume($volume);", null) }
                }
            }

            DisposableEffect(videoId) {
                onDispose {
                    webViewRef?.destroy()
                    webViewRef = null
                }
            }

            key(videoId, nativeControls) { AndroidView(
                factory = { ctx ->
                    WebView(ctx).apply {
                        settings.javaScriptEnabled = true
                        settings.domStorageEnabled = true
                        settings.mediaPlaybackRequiresUserGesture = false
                        settings.mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
                        webChromeClient = WebChromeClient()
                        webViewClient = object : WebViewClient() {
                            override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
                                val u = request?.url?.toString() ?: return true
                                if (u.startsWith("https://www.youtube.com/watch")) {
                                    ctx.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(u)))
                                    return true
                                }
                                return false
                            }
                        }
                        installYouTubeBridge(bridge)
                        val html = buildYouTubeEmbedHtml(videoId, nativeControls)
                        loadDataWithBaseURL("https://www.youtube-nocookie.com", html, "text/html", "utf-8", null)
                        webViewRef = this
                    }
                },
                modifier = Modifier.fillMaxSize(),
            ) }
        }
    }
}

internal class YouTubeJsBridge(
    private val onReadyCallback: () -> Unit,
    private val onStateChangeCallback: (Int, Double) -> Unit,
    private val onProgressCallback: (Long, Long) -> Unit,
) {
    @JavascriptInterface
    fun onReady() {
        onReadyCallback()
    }

    @JavascriptInterface
    fun onStateChange(stateCode: Int, currentSec: Double) {
        onStateChangeCallback(stateCode, currentSec)
    }

    @JavascriptInterface
    fun onProgress(positionSec: Double, durationSec: Double) {
        if (positionSec.isFinite() && durationSec.isFinite() && positionSec >= 0 && durationSec > 0) {
            onProgressCallback((positionSec * 1000).toLong(), (durationSec * 1000).toLong())
        }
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
                    setInterval(function() {
                      if (window.watchPlayer?.getDuration) WatchBridge.onProgress(window.watchPlayer.getCurrentTime(), window.watchPlayer.getDuration());
                    }, 1000);
                  },
                  onStateChange: function(e) {
                    var t = window.watchPlayer && window.watchPlayer.getCurrentTime ? window.watchPlayer.getCurrentTime() : 0;
                    WatchBridge.onStateChange(e.data, t);
                  }
                }
              });
            }
          </script>
        </body>
        </html>
    """.trimIndent()
}

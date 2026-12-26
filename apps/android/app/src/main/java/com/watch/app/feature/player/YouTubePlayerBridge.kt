package com.watch.app.feature.player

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
    snapshot: PlaybackSnapshot,
    serverOffsetMs: Long,
    canControlPlayback: Boolean,
    nativeControls: Boolean,
    onPlay: () -> Unit,
    onPause: () -> Unit,
    onSeek: (Long) -> Unit,
) {
    val context = LocalContext.current
    var userLoaded by remember(videoId) { mutableStateOf(false) }
    var webViewRef by remember { mutableStateOf<WebView?>(null) }
    var playerReady by remember(videoId) { mutableStateOf(false) }

    when {
        eligibility == null -> {
            Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                Text("Checking YouTube availability…", color = WatchTokens.colorTextSecondary)
            }
        }
        eligibility.status == "blocked" -> {
            Column(
                modifier = Modifier.fillMaxSize().padding(20.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(8.dp, Alignment.CenterVertically),
            ) {
                WatchIcon(WatchIcons.Unavailable, null, size = 32.dp, tint = WatchTokens.colorWarning)
                Text("Video cannot be embedded (${eligibility.reason ?: "restricted"})", style = MaterialTheme.typography.titleSmall)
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
                    color = WatchTokens.colorTextMuted,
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
                            1 -> if (!snapshot.isPlaying) onPlay()
                            2 -> if (snapshot.isPlaying) onPause()
                        }
                        val expectedSec = PlaybackSyncClock.expectedPositionMs(snapshot, serverOffsetMs) / 1000.0
                        if (abs(currentSec - expectedSec) > 2.0 && stateCode in listOf(1, 2, 3)) {
                            onSeek((currentSec * 1000.0).toLong())
                        }
                    },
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

            DisposableEffect(videoId) {
                onDispose {
                    webViewRef?.destroy()
                    webViewRef = null
                }
            }

            AndroidView(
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
                        addJavascriptInterface(bridge, "WatchBridge")
                        val html = buildYouTubeEmbedHtml(videoId)
                        loadDataWithBaseURL("https://www.youtube-nocookie.com", html, "text/html", "utf-8", null)
                        webViewRef = this
                    }
                },
                modifier = Modifier.fillMaxSize(),
            )
        }
    }
}

internal class YouTubeJsBridge(
    private val onReadyCallback: () -> Unit,
    private val onStateChangeCallback: (Int, Double) -> Unit,
) {
    @JavascriptInterface
    fun onReady() {
        onReadyCallback()
    }

    @JavascriptInterface
    fun onStateChange(stateCode: Int, currentSec: Double) {
        onStateChangeCallback(stateCode, currentSec)
    }
}

private fun buildYouTubeEmbedHtml(videoId: String): String {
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
                playerVars: { playsinline: 1, rel: 0, controls: 1, origin: 'https://www.youtube-nocookie.com' },
                events: {
                  onReady: function() { WatchBridge.onReady(); },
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

package com.watch.app.feature.player

import android.annotation.SuppressLint
import android.content.Intent
import android.net.Uri
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.viewinterop.AndroidView

/** An explicit local-only fallback when the iframe control API cannot initialize. */
@SuppressLint("SetJavaScriptEnabled")
@Composable
internal fun YouTubeDevicePlayback(videoId: String, onClose: () -> Unit) {
    require(Regex("^[A-Za-z0-9_-]{11}$").matches(videoId))
    Column(Modifier.fillMaxSize()) {
        AndroidView(
            factory = { context ->
                WebView(context).apply {
                    settings.javaScriptEnabled = true
                    settings.domStorageEnabled = true
                    settings.mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
                    webViewClient = object : WebViewClient() {
                        override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
                            val navigation = request ?: return true
                            if (!navigation.isForMainFrame) return false
                            val uri = navigation.url
                            if (uri.scheme == "https" && uri.host in setOf("www.youtube.com", "youtube.com") && uri.path == "/watch") {
                                runCatching { context.startActivity(Intent(Intent.ACTION_VIEW, uri)) }
                            }
                            return true
                        }
                    }
                    val html = """<html><head><meta name="viewport" content="width=device-width,initial-scale=1">
                        <style>html,body,iframe{margin:0;width:100%;height:100%;border:0;background:#000}</style></head>
                        <body><iframe src="https://www.youtube-nocookie.com/embed/$videoId?autoplay=1&amp;playsinline=1&amp;controls=1"
                        allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe></body></html>"""
                    loadDataWithBaseURL("https://www.youtube-nocookie.com", html, "text/html", "utf-8", null)
                }
            },
            modifier = Modifier.fillMaxWidth().weight(1f),
            onRelease = { it.stopLoading(); it.destroy() },
        )
        Text("Device-only player · Room synchronization is unavailable", style = MaterialTheme.typography.bodySmall)
        TextButton(onClick = onClose) { Text("Close local playback") }
    }
}

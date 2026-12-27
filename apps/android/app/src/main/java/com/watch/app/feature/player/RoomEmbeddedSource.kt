package com.watch.app.feature.player

import android.annotation.SuppressLint
import android.content.Intent
import android.net.Uri
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.text.htmlEncode

/** A third-party frame has its own controls and cannot participate in room synchronization. */
@SuppressLint("SetJavaScriptEnabled")
@Composable
internal fun RoomEmbeddedPlayer(url: String, modifier: Modifier = Modifier) {
    require(canEmbedRoomSource(url))
    AndroidView(
        factory = { context ->
            WebView(context).apply {
                settings.javaScriptEnabled = true
                settings.domStorageEnabled = true
                settings.allowFileAccess = false
                settings.allowContentAccess = false
                settings.mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
                webViewClient = object : WebViewClient() {
                    override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                        if (!request.isForMainFrame) return request.url.scheme != "https"
                        if (request.hasGesture() && request.url.scheme == "https") {
                            runCatching { context.startActivity(Intent(Intent.ACTION_VIEW, request.url)) }
                        }
                        return true
                    }
                }
                val escaped = url.htmlEncode()
                val html = """<html><head><meta name="viewport" content="width=device-width,initial-scale=1">
                    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; frame-src https:; style-src 'unsafe-inline'">
                    <style>html,body,iframe{margin:0;width:100%;height:100%;border:0;background:#000}</style></head>
                    <body><iframe src="$escaped" allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
                    allowfullscreen></iframe></body></html>"""
                loadDataWithBaseURL("https://watch-player.invalid/", html, "text/html", "utf-8", null)
            }
        },
        modifier = modifier,
        onRelease = { it.stopLoading(); it.destroy() },
    )
}

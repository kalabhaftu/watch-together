package com.watch.app.feature.catalog

import android.text.TextUtils
import android.webkit.CookieManager
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.border
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.key
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import com.watch.app.core.design.WatchTokens
import java.io.ByteArrayInputStream

/** Displays the same restricted frame as the Web activity. Sites may refuse framing. */
@Composable
internal fun SharedLinkPreview(url: String) {
    val safeUrl = safeSharedActivityUrl(url) ?: return
    val height = (LocalConfiguration.current.screenHeightDp * 0.55f).coerceIn(300f, 720f).dp
    val shape = RoundedCornerShape(10.dp)
    key(safeUrl) {
        AndroidView(
            modifier = Modifier.fillMaxWidth().height(height).clip(shape).border(1.dp, WatchTokens.colorBorder, shape),
            factory = { context ->
                WebView(context).apply {
                    settings.javaScriptEnabled = true
                    settings.allowFileAccess = false
                    settings.allowContentAccess = false
                    settings.mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
                    settings.safeBrowsingEnabled = true
                    settings.setSupportMultipleWindows(false)
                    CookieManager.getInstance().setAcceptThirdPartyCookies(this, false)
                    webViewClient = object : WebViewClient() {
                        override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean =
                            request.isForMainFrame || safeSharedActivityUrl(request.url.toString()) == null

                        override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? {
                            if (safeSharedActivityUrl(request.url.toString()) != null) return null
                            return WebResourceResponse("text/plain", "utf-8", 403, "Forbidden", emptyMap(),
                                ByteArrayInputStream(ByteArray(0)))
                        }
                    }
                    val frameUrl = TextUtils.htmlEncode(safeUrl)
                    val html = """<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1">
                        <style>html,body,iframe{margin:0;width:100%;height:100%;border:0;display:block}body{background:#171717}</style>
                        </head><body><iframe title="Shared page" sandbox="allow-scripts allow-forms" referrerpolicy="no-referrer" src="$frameUrl"></iframe></body></html>"""
                    loadDataWithBaseURL(null, html, "text/html", "utf-8", null)
                }
            },
            onRelease = { view ->
                view.stopLoading()
                view.removeAllViews()
                view.destroy()
            },
        )
    }
}

package com.watch.app.feature.player

import android.annotation.SuppressLint
import android.content.Context
import android.webkit.CookieManager
import android.webkit.JavascriptInterface
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.compose.runtime.Composable
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.Modifier
import androidx.compose.ui.viewinterop.AndroidView
import okhttp3.Cookie
import org.json.JSONObject

/** A validated gateway connection. Only the scoped gateway grant enters WebView. */
internal class BrowserConnection(
    val url: String,
    val grant: Cookie,
    val expiresAtMillis: Long,
    val controller: Boolean,
)

private class NekoWebView(context: Context) : WebView(context) {
    var lastTextRequest = 0
    var lastAudioRequest = 0
    var lastNavigationRequest = 0
}

@SuppressLint("SetJavaScriptEnabled")
@Composable
internal fun SharedBrowserWebView(
    connection: BrowserConnection,
    authorized: Boolean,
    textEntryRequest: Int,
    audioRequest: Int,
    requestedMuted: Boolean,
    navigationRequest: BrowserNavigationRequest?,
    modifier: Modifier = Modifier,
    onStatus: (String) -> Unit,
    onMediaStatus: (String) -> Unit,
    onAudioStatus: (String) -> Unit,
    onNavigationStatus: (Int, String) -> Unit,
) {
    val statusCallback = rememberUpdatedState(onStatus)
    val mediaCallback = rememberUpdatedState(onMediaStatus)
    val audioCallback = rememberUpdatedState(onAudioStatus)
    val navigationCallback = rememberUpdatedState(onNavigationStatus)
    AndroidView(
        factory = { context ->
            NekoWebView(context).apply {
                settings.javaScriptEnabled = true
                settings.allowFileAccess = false
                settings.allowContentAccess = false
                settings.domStorageEnabled = false
                settings.mediaPlaybackRequiresUserGesture = false
                settings.mixedContentMode = android.webkit.WebSettings.MIXED_CONTENT_NEVER_ALLOW
                webViewClient = object : WebViewClient() {
                    override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean = true
                    @Deprecated("Deprecated in Android")
                    override fun shouldOverrideUrlLoading(view: WebView, url: String): Boolean = true
                }
                addJavascriptInterface(object {
                    @JavascriptInterface
                    fun status(value: String) {
                        if (value in setOf("connected", "connecting", "disconnected")) {
                            post { statusCallback.value(value) }
                        }
                    }
                    @JavascriptInterface
                    fun mediaStatus(value: String) {
                        if (value in setOf("waiting", "playing", "stalled", "failed")) {
                            post { mediaCallback.value(value) }
                        }
                    }
                    @JavascriptInterface
                    fun audioStatus(value: String) {
                        if (value in setOf("muted", "audible", "blocked", "unavailable")) {
                            post { audioCallback.value(value) }
                        }
                    }
                    @JavascriptInterface
                    fun navigationStatus(sequence: Int, value: String) {
                        if (value in setOf("sent", "failed")) {
                            post { navigationCallback.value(sequence, value) }
                        }
                    }
                }, "WatchNekoHost")
                installGatewayPage(context, connection, this, authorized)
            }
        },
        modifier = modifier,
        update = { view ->
            view.evaluateJavascript("window.watchNekoSetControl?.(${authorized});", null)
            if (textEntryRequest > 0 && view.lastTextRequest != textEntryRequest) {
                view.lastTextRequest = textEntryRequest
                view.evaluateJavascript("window.watchNekoText?.();", null)
            }
            if (audioRequest > 0 && view.lastAudioRequest != audioRequest) {
                view.lastAudioRequest = audioRequest
                view.evaluateJavascript("window.watchNekoSetMuted?.(${requestedMuted});", null)
            }
            if (navigationRequest != null && view.lastNavigationRequest != navigationRequest.sequence) {
                view.lastNavigationRequest = navigationRequest.sequence
                val action = JSONObject.quote(navigationRequest.action.name.lowercase(java.util.Locale.ROOT))
                val address = navigationRequest.address?.let(JSONObject::quote) ?: "null"
                view.evaluateJavascript("window.watchNekoNavigate?.(${navigationRequest.sequence},$action,$address);", null)
            }
        },
        onRelease = { view ->
            view.evaluateJavascript("window.watchNekoDispose?.();", null)
            view.removeJavascriptInterface("WatchNekoHost")
            view.stopLoading()
            view.destroy()
        },
    )
}

private fun installGatewayPage(context: Context, connection: BrowserConnection, view: WebView, authorized: Boolean) {
    val grant = connection.grant
    val cookie = buildString {
        append("${grant.name}=${grant.value}; Path=${grant.path}; HttpOnly; SameSite=Strict")
        if (grant.secure) append("; Secure")
        val seconds = ((grant.expiresAt - System.currentTimeMillis()) / 1000).coerceAtLeast(1)
        append("; Max-Age=$seconds")
    }
    val sdk = context.assets.open("neko-viewer.js").bufferedReader().use { it.readText() }
        .replace("</script", "<\\/script", ignoreCase = true)
    val config = JSONObject.quote(connection.url).replace("<", "\\u003c")
    val html = """<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1,user-scalable=no">
        <style>html,body,#screen{margin:0;width:100%;height:100%;overflow:hidden;background:#09090b;touch-action:none}#screen{position:absolute;inset:0}#text-entry{position:absolute;bottom:0;left:0;width:1px;height:1px;opacity:0}</style></head>
        <body><div id="screen"></div><input id="text-entry" aria-label="Remote text entry" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false">
        <script>window.watchNekoConfig={gatewayUrl:$config};</script><script>$sdk</script>
        <script>window.watchNekoSetControl?.($authorized);</script></body></html>""".trimIndent()
    CookieManager.getInstance().apply {
        setAcceptCookie(true)
        setCookie(connection.url, cookie) { accepted ->
            if (accepted) view.loadDataWithBaseURL("${connection.url}/", html, "text/html", "utf-8", null)
            else view.post { /* Cookie rejection leaves the connection unavailable. */ }
        }
    }
}

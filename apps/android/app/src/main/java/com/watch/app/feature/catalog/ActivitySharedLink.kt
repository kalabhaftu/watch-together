package com.watch.app.feature.catalog

import androidx.compose.runtime.Composable
import androidx.compose.material3.Text
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import com.watch.app.core.design.WatchPrimaryButton
import com.watch.app.core.design.WatchSecondaryButton
import com.watch.app.core.design.WatchTextField
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.put
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull

@Composable
internal fun SharedLinkBoard(state: JsonObject, disabled: Boolean, command: (JsonObject) -> Unit) {
    var url by remember { mutableStateOf("") }
    val validUrl = safeSharedActivityUrl(url.trim())
    WatchTextField(url, { url = it.take(2048) }, "HTTPS link")
    WatchPrimaryButton("Share link", { validUrl?.let { command(activityCommand("navigate") { put("url", it) }) } }, enabled = !disabled && validUrl != null)
    val rawShared = state.text("url")
    val shared = rawShared?.let(::safeSharedActivityUrl)
    var openError by remember(shared) { mutableStateOf(false) }
    if (rawShared != null && shared == null) Text("The shared link is invalid.")
    if (shared != null) {
        SharedLinkPreview(shared)
        androidx.compose.material3.Text("Some sites do not allow embedding.")
        val context = androidx.compose.ui.platform.LocalContext.current
        WatchSecondaryButton("Open shared link", {
            try {
                context.startActivity(android.content.Intent(android.content.Intent.ACTION_VIEW, android.net.Uri.parse(shared)))
                openError = false
            } catch (_: android.content.ActivityNotFoundException) {
                openError = true
            } catch (_: SecurityException) {
                openError = true
            }
        })
        if (openError) Text("No application could open this link.")
    }
}

/** Matches the room activity contract's public HTTPS URL restrictions. */
internal fun safeSharedActivityUrl(value: String): String? {
    if (value.isEmpty() || value.length > 2048 || value.any { it.code < 32 || it.code == 127 }) return null
    val url = value.toHttpUrlOrNull() ?: return null
    val host = url.host.lowercase()
    val numericHost = Regex("(?:0x[0-9a-f]+|[0-9]+)(?:\\.(?:0x[0-9a-f]+|[0-9]+))*", RegexOption.IGNORE_CASE)
    if (!url.isHttps || url.username.isNotEmpty() || url.password.isNotEmpty() || url.port != 443 ||
        '.' !in host || ':' in host || numericHost.matches(host) ||
        listOf(".localhost", ".local", ".internal", ".test", ".invalid").any { host.endsWith(it) }) return null
    return url.toString()
}

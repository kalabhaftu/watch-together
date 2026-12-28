package com.watch.app.feature.player

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.unit.dp
import androidx.compose.ui.platform.LocalContext
import android.content.Context
import com.watch.app.core.design.WatchSecondaryButton
import com.watch.app.core.design.WatchTextField
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull

internal enum class BrowserNavigationAction { BACK, FORWARD, REFRESH, ADDRESS }

internal data class BrowserNavigationRequest(
    val sequence: Int,
    val action: BrowserNavigationAction,
    val address: String? = null,
)

internal fun normalizeBrowserAddress(value: String): String? {
    val trimmed = value.trim()
    if (!trimmed.startsWith("https://", true) && !trimmed.startsWith("http://", true)) return null
    if (trimmed.length > 2048 || trimmed.any { it.code < 32 || it.code == 127 }) return null
    val authority = trimmed.substringAfter("://").takeWhile { it !in "/?#" }
    if (authority.isEmpty() || '@' in authority) return null
    val url = trimmed.toHttpUrlOrNull() ?: return null
    if (url.username.isNotEmpty() || url.password.isNotEmpty()) return null
    if (url.port != if (url.scheme == "https") 443 else 80) return null
    return url.toString().takeIf { it.length <= 2048 && it.all { c -> c.code in 33..126 } }
}

@Composable
internal fun SharedBrowserNavigationControls(
    busy: Boolean,
    onNavigate: (BrowserNavigationAction, String?) -> Unit,
) {
    val context = LocalContext.current
    val preferences = remember(context) { context.getSharedPreferences("shared_browser", Context.MODE_PRIVATE) }
    var provider by remember(preferences) {
        mutableStateOf(BrowserSearchProvider.entries.firstOrNull { it.name == preferences.getString("search_provider", null) }
            ?: BrowserSearchProvider.DUCKDUCKGO)
    }
    var providerMenu by remember { mutableStateOf(false) }
    var address by remember { mutableStateOf("") }
    var invalid by remember { mutableStateOf(false) }
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            WatchSecondaryButton("Back", { onNavigate(BrowserNavigationAction.BACK, null) }, enabled = !busy)
            WatchSecondaryButton("Forward", { onNavigate(BrowserNavigationAction.FORWARD, null) }, enabled = !busy)
            WatchSecondaryButton("Refresh", { onNavigate(BrowserNavigationAction.REFRESH, null) }, enabled = !busy)
        }
        WatchTextField(
            value = address,
            onValueChange = { address = it.take(2048); invalid = false },
            label = "Address or search",
            enabled = !busy,
            isError = invalid,
            supportingText = if (invalid) "Enter a valid HTTP or HTTPS address or search term." else null,
        )
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Column {
                WatchSecondaryButton(provider.label, { providerMenu = true }, enabled = !busy)
                DropdownMenu(expanded = providerMenu, onDismissRequest = { providerMenu = false }) {
                    BrowserSearchProvider.entries.forEach { option ->
                        DropdownMenuItem(text = { Text(option.label) }, onClick = {
                            provider = option
                            preferences.edit().putString("search_provider", option.name).apply()
                            providerMenu = false
                        })
                    }
                }
            }
            WatchSecondaryButton("Go", {
                val destination = browserDestination(address, provider)
                invalid = destination == null
                if (destination != null) onNavigate(BrowserNavigationAction.ADDRESS, destination)
            }, enabled = !busy && address.isNotBlank())
        }
    }
}

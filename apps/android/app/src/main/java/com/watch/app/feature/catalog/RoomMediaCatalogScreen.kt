package com.watch.app.feature.catalog

import android.content.ActivityNotFoundException
import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import com.watch.app.core.design.WatchBanner
import com.watch.app.core.design.WatchIcons
import com.watch.app.core.design.WatchPrimaryButton
import com.watch.app.core.design.WatchSecondaryButton
import com.watch.app.core.design.WatchTextField
import com.watch.app.core.network.WatchHttpClient

/** Room-local catalog. Official sites open in their own application or browser. */
@Composable
internal fun RoomMediaCatalogScreen(
    roomId: String,
    owner: Boolean,
    http: WatchHttpClient,
    currentActivity: String?,
    onSource: (CatalogSource) -> Unit,
    onPick: (String, String) -> Unit,
    onOpenActivity: (String) -> Unit,
    onOpenDirectory: (VideoDirectoryProvider) -> Unit,
    onOpenCall: () -> Unit,
    onOpenBrowser: () -> Unit,
    onClose: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val context = LocalContext.current
    var category by remember(roomId) { mutableStateOf(if (owner) "Discover" else "Activities") }
    var search by remember(roomId) { mutableStateOf("") }
    var webQuery by remember(roomId) { mutableStateOf("") }
    var site by remember(roomId) { mutableStateOf<CatalogSite?>(null) }
    var siteOpened by remember(roomId, site) { mutableStateOf(false) }
    var youtubeSearchOpen by remember(roomId) { mutableStateOf(false) }
    var error by remember(roomId) { mutableStateOf<String?>(null) }
    if (youtubeSearchOpen) {
        YouTubeCatalogSearch(roomId, http, onBack = { youtubeSearchOpen = false },
            onLink = { onSource(CatalogSource.LINK) }, onPick = onPick)
        return
    }
    val currentSite = site
    Column(
        modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        if (currentSite != null) {
            WatchSecondaryButton("Back to media", { site = null; error = null })
            Text("Share from ${currentSite.name}", style = MaterialTheme.typography.titleLarge)
            Text(if (siteOpened) "1 · Official site opened" else "1 · Open the official site", style = MaterialTheme.typography.titleSmall)
            Text("Sign in if needed and choose what to watch.")
            Text("2 · Return to Watch", style = MaterialTheme.typography.titleSmall)
            Text("Join the room call and choose Share screen. Select the app or screen in the Android consent dialog.")
            Text("Screen sharing currently sends video only. Some services restrict screen capture. Follow their permissions and official playback options.")
            WatchPrimaryButton("Open ${currentSite.name}", {
                try {
                    context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(currentSite.url)))
                    siteOpened = true
                    error = null
                } catch (_: ActivityNotFoundException) {
                    error = "No application is available to open this site."
                }
            })
            WatchSecondaryButton("Open room call", onOpenCall)
            WatchSecondaryButton("Return to room", onClose)
        } else {
            Text("Media catalog", style = MaterialTheme.typography.titleLarge)
            if (owner) {
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    WatchSecondaryButton("Video link", { onSource(CatalogSource.LINK) }, Modifier.weight(1f))
                    WatchSecondaryButton("Local file", { onSource(CatalogSource.FILE) }, Modifier.weight(1f))
                    WatchSecondaryButton("Library", { onSource(CatalogSource.LIBRARY) }, Modifier.weight(1f))
                }
            }
            WatchSecondaryButton(
                currentActivity?.let { "Join ${it.replace('-', ' ')}" } ?: "Join current activity",
                { onOpenActivity("current") },
            )
            WatchTextField(search, { search = it }, "Search media and activities")
            Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                listOf("Discover", "Streaming", "Games", "Activities", "Web search").forEach { item ->
                    FilterChip(selected = category == item, onClick = { category = item }, label = { Text(item) })
                }
            }
            val query = search.trim().lowercase()
            if (category == "Discover" || category == "Streaming" || category == "Activities") {
                val services = buildList {
                    if (category != "Activities") {
                        streamingSites.filter { it.name.lowercase().contains(query) }.forEach { item ->
                            val archive = owner && item.name == "Internet Archive"
                            add(CatalogTile(item.name, if (archive) "Browse films" else "Open site and share") {
                                if (archive) onOpenDirectory(VideoDirectoryProvider.ARCHIVE) else site = item
                            })
                        }
                        if (owner && "iptv".contains(query)) {
                            add(CatalogTile("IPTV", "Browse channels") { onOpenDirectory(VideoDirectoryProvider.IPTV) })
                        }
                    }
                    if (owner && "youtube / video link".contains(query)) {
                        add(CatalogTile("YouTube", "Search or paste a link") { youtubeSearchOpen = true })
                    }
                }
                if (services.isNotEmpty()) {
                    Text(if (category == "Activities") "Video sources" else "Streaming services", style = MaterialTheme.typography.titleMedium)
                    CatalogArtworkGrid(services)
                }
                if (category == "Streaming" && query.isEmpty() && owner) {
                    WatchSecondaryButton("IPTV or direct stream link", { onSource(CatalogSource.LINK) })
                }
            }
            val tools = buildList {
                if (category in setOf("Discover", "Activities") && "virtual browser".contains(query)) {
                    add(CatalogTile("Virtual browser", "Open the shared browser stage", fallbackIcon = WatchIcons.Browser, onClick = onOpenBrowser))
                }
                if (category in setOf("Discover", "Activities", "Streaming") && "camera and screen share".contains(query)) {
                    add(CatalogTile("Camera and screen share", "Open call media controls", fallbackIcon = WatchIcons.Browser, onClick = onOpenCall))
                }
            }
            if (tools.isNotEmpty()) {
                Text("Room tools", style = MaterialTheme.typography.titleMedium)
                CatalogArtworkGrid(tools)
            }
            val activities = catalogActivities.filter {
                (category == "Discover" || category == it.category) && it.name.lowercase().contains(query)
            }
            if (activities.isNotEmpty()) {
                Text(if (category == "Discover") "Games and activities" else category, style = MaterialTheme.typography.titleMedium)
                CatalogArtworkGrid(activities.map { item ->
                    CatalogTile(item.name, item.category, item.kind) { onOpenActivity(item.kind) }
                })
            }
            if (category == "Web search") {
                WatchTextField(webQuery, { webQuery = it.take(200) }, "Search the web")
                WatchSecondaryButton("Open search guide", {
                    val url = Uri.Builder().scheme("https").authority("www.google.com").appendPath("search")
                        .appendQueryParameter("q", webQuery.trim()).build().toString()
                    site = CatalogSite("Web search", url)
                }, enabled = webQuery.isNotBlank())
                val news = newsSites.filter { it.name.lowercase().contains(query) }
                if (news.isNotEmpty()) {
                    CatalogArtworkGrid(news.map { item ->
                        CatalogTile(item.name, "Open website and share") { site = item }
                    })
                }
            }
            WatchSecondaryButton("Close catalog", onClose)
        }
        error?.let { WatchBanner(it, isError = true) }
    }
}

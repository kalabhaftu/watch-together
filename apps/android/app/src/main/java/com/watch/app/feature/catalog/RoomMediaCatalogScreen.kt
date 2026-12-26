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
import com.watch.app.core.design.WatchPrimaryButton
import com.watch.app.core.design.WatchSecondaryButton
import com.watch.app.core.design.WatchTextField
import com.watch.app.core.network.WatchHttpClient

/** Room-local catalog. Official sites open in their own application or browser. */
@Composable
fun RoomMediaCatalogScreen(
    roomId: String,
    owner: Boolean,
    http: WatchHttpClient,
    onSource: (CatalogSource) -> Unit,
    onOpenCall: () -> Unit,
    onClose: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val context = LocalContext.current
    var category by remember(roomId) { mutableStateOf(if (owner) "Discover" else "Activities") }
    var search by remember(roomId) { mutableStateOf("") }
    var webQuery by remember(roomId) { mutableStateOf("") }
    var site by remember(roomId) { mutableStateOf<CatalogSite?>(null) }
    var siteOpened by remember(roomId, site) { mutableStateOf(false) }
    var activity by remember(roomId) { mutableStateOf<String?>(null) }
    var error by remember(roomId) { mutableStateOf<String?>(null) }
    val currentActivity = activity
    if (currentActivity != null) {
        RoomPlayActivityScreen(roomId, http, currentActivity, owner) { activity = null }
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
            WatchSecondaryButton("Join current activity", { activity = "current" })
            WatchTextField(search, { search = it }, "Search media and activities")
            Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                listOf("Discover", "Streaming", "Games", "Activities", "Web search").forEach { item ->
                    FilterChip(selected = category == item, onClick = { category = item }, label = { Text(item) })
                }
            }
            val query = search.trim().lowercase()
            if (category == "Discover" || category == "Streaming") {
                val sites = streamingSites.filter { it.name.lowercase().contains(query) }
                if (sites.isNotEmpty()) Text("Streaming services", style = MaterialTheme.typography.titleMedium)
                sites.forEach { item -> WatchSecondaryButton(item.name, { site = item }, Modifier.fillMaxWidth()) }
                if (owner && query.isEmpty()) WatchSecondaryButton("YouTube or video link", { onSource(CatalogSource.LINK) })
            }
            val activities = catalogActivities.filter {
                (category == "Discover" || category == it.category) && it.name.lowercase().contains(query)
            }
            if (activities.isNotEmpty()) Text("Games and activities", style = MaterialTheme.typography.titleMedium)
            activities.forEach { item -> WatchSecondaryButton(item.name, { activity = item.kind }, Modifier.fillMaxWidth()) }
            if (category == "Web search") {
                WatchTextField(webQuery, { webQuery = it.take(200) }, "Search the web")
                WatchSecondaryButton("Open search guide", {
                    val url = Uri.Builder().scheme("https").authority("www.google.com").appendPath("search")
                        .appendQueryParameter("q", webQuery.trim()).build().toString()
                    site = CatalogSite("Web search", url)
                }, enabled = webQuery.isNotBlank())
                newsSites.filter { it.name.lowercase().contains(query) }.forEach { item ->
                    WatchSecondaryButton(item.name, { site = item }, Modifier.fillMaxWidth())
                }
            }
            WatchSecondaryButton("Close catalog", onClose)
        }
        error?.let { WatchBanner(it, isError = true) }
    }
}

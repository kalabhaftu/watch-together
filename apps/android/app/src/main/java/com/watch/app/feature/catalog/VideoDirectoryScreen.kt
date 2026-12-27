package com.watch.app.feature.catalog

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
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.watch.app.core.design.WatchBanner
import com.watch.app.core.design.WatchSecondaryButton
import com.watch.app.core.design.WatchTextField
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

@Composable
internal fun VideoDirectoryScreen(
    provider: VideoDirectoryProvider,
    onBack: () -> Unit,
    onPick: (String, String) -> Unit,
) {
    val repository = remember { VideoDirectoryRepository() }
    val scope = rememberCoroutineScope()
    val live = provider == VideoDirectoryProvider.IPTV
    var query by remember { mutableStateOf("") }
    var category by remember { mutableStateOf("All") }
    var page by remember { mutableIntStateOf(1) }
    var retry by remember { mutableIntStateOf(0) }
    var items by remember { mutableStateOf(featuredDirectoryVideos(provider, "", 1)) }
    var loading by remember { mutableStateOf(true) }
    var error by remember { mutableStateOf<String?>(null) }
    var opening by remember { mutableStateOf<String?>(null) }
    var selectionJob by remember { mutableStateOf<Job?>(null) }
    val term = if (live) "" else query
    val batch = if (live) 1 else page

    DisposableEffect(Unit) { onDispose { selectionJob?.cancel() } }
    LaunchedEffect(provider, term, batch, retry) {
        selectionJob?.cancel()
        opening = null
        loading = true
        error = null
        items = featuredDirectoryVideos(provider, term, batch)
        try {
            if (term.isNotBlank()) delay(350)
            val results = if (live) repository.channels() else repository.films(term, batch)
            items = if (live && results.isEmpty()) featuredDirectoryVideos(provider, term, batch) else results
        } catch (cancel: CancellationException) {
            throw cancel
        } catch (_: Exception) {
            error = "Could not load this directory."
        } finally {
            loading = false
        }
    }
    fun choose(item: DirectoryVideo) {
        if (opening != null) return
        opening = item.id
        error = null
        selectionJob = scope.launch {
            try {
                val url = item.url ?: repository.resolveFilm(item.id)
                onPick(url, item.title.take(100))
            } catch (cancel: CancellationException) {
                throw cancel
            } catch (_: Exception) {
                error = "Could not open a public MP4 for this title."
            } finally {
                opening = null
            }
        }
    }
    val filtered = if (live) items.filter {
        (category == "All" || category in it.categories || category == it.category) &&
            it.title.contains(query.trim(), ignoreCase = true)
    } else items
    val entries = if (live) filtered.drop((page - 1) * 24).take(24) else filtered
    Column(Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)) {
        WatchSecondaryButton("Back to catalog", onBack)
        Text(if (live) "IPTV" else "Internet Archive", style = MaterialTheme.typography.titleLarge)
        WatchTextField(query, { query = it.take(100); page = 1 }, if (live) "Search channels" else "Search feature films")
        if (live && items.isNotEmpty()) {
            Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                (listOf("All") + items.flatMap { it.categories.ifEmpty { listOf(it.category) } }.distinct().sorted()).forEach { option ->
                    FilterChip(selected = category == option, onClick = { category = option; page = 1 }, label = { Text(option) })
                }
            }
        }
        Text(if (live) "Public HLS links from IPTV-org. Availability varies by region."
            else "Choose an Internet Archive film to play in the room.", style = MaterialTheme.typography.bodySmall)
        if (loading) Text("Loading directory…")
        error?.let { message ->
            WatchBanner(message, isError = true)
            WatchSecondaryButton("Retry", { retry++ })
        }
        if (!loading && error == null && entries.isEmpty()) Text("No matches found.")
        entries.forEach { item ->
            CatalogArtworkCard(item.title, if (opening == item.id) "Opening…" else item.category,
                onClick = { choose(item) })
        }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            WatchSecondaryButton("Previous", { page-- }, enabled = !loading && opening == null && page > 1)
            Text("Page $page", Modifier.padding(8.dp))
            WatchSecondaryButton("Next", { page++ }, enabled = !loading && opening == null &&
                if (live) filtered.size > page * 24 else entries.size == 24)
        }
    }
}

package com.watch.app.feature.discover

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.watch.app.core.contracts.DiscoveryGenre
import com.watch.app.core.design.WatchBanner
import com.watch.app.core.design.WatchSecondaryButton
import kotlinx.coroutines.CancellationException

@Composable
internal fun DiscoveryGenreBrowser(
    repository: DiscoverRepository,
    viewerId: String,
    onBrowse: (String, DiscoveryGenre) -> Unit,
) {
    var open by rememberSaveable { mutableStateOf(false) }
    var mediaType by rememberSaveable { mutableStateOf("movie") }
    var selectedId by rememberSaveable { mutableStateOf<Int?>(null) }
    var menuOpen by remember { mutableStateOf(false) }
    var genres by remember(viewerId, mediaType) { mutableStateOf<List<DiscoveryGenre>>(emptyList()) }
    var loading by remember(viewerId, mediaType) { mutableStateOf(false) }
    var available by remember(viewerId, mediaType) { mutableStateOf(true) }
    var error by remember(viewerId, mediaType) { mutableStateOf<String?>(null) }
    var revision by remember { mutableIntStateOf(0) }

    LaunchedEffect(repository, viewerId, mediaType, open, revision) {
        if (!open) return@LaunchedEffect
        genres = repository.refreshCache.readGenres(viewerId, mediaType).orEmpty()
        loading = true
        available = true
        error = null
        try {
            val result = repository.genres(mediaType)
            available = result.available
            genres = if (result.available) result.genres else emptyList()
            if (result.available) repository.refreshCache.writeGenres(viewerId, mediaType, genres)
            if (genres.none { it.id == selectedId }) selectedId = null
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            error = e.message ?: "Genres could not be loaded."
        } finally {
            loading = false
        }
    }

    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        TextButton(onClick = { open = !open }) { Text(if (open) "Hide genre browser" else "Browse by genre") }
        if (open) {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                listOf("movie" to "Movies", "tv" to "TV shows").forEach { (type, label) ->
                    FilterChip(selected = mediaType == type, onClick = {
                        if (mediaType != type) {
                            mediaType = type
                            selectedId = null
                            menuOpen = false
                        }
                    }, label = { Text(label) })
                }
            }
            Box {
                val selected = genres.find { it.id == selectedId }
                WatchSecondaryButton(
                    text = selected?.name ?: "Choose a genre",
                    enabled = genres.isNotEmpty(),
                    onClick = { menuOpen = true },
                    modifier = Modifier.fillMaxWidth(),
                )
                DropdownMenu(expanded = menuOpen, onDismissRequest = { menuOpen = false }) {
                    genres.forEach { genre ->
                        DropdownMenuItem(text = { Text(genre.name) }, onClick = {
                            selectedId = genre.id
                            menuOpen = false
                        })
                    }
                }
            }
            when {
                loading -> Text("Loading genres…")
                error != null -> {
                    WatchBanner(message = error!!, isError = true)
                    TextButton(onClick = { revision++ }) { Text("Try again") }
                }
                !available -> Text("Discovery is unavailable.")
                genres.isEmpty() -> Text("No genres available.")
            }
            WatchSecondaryButton(
                text = "Browse",
                enabled = !loading && genres.any { it.id == selectedId },
                onClick = { genres.find { it.id == selectedId }?.let { onBrowse(mediaType, it) } },
            )
        }
    }
}

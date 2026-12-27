package com.watch.app.feature.discover

import com.watch.app.core.design.WatchColors

import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.GridItemSpan
import androidx.compose.foundation.lazy.grid.rememberLazyGridState
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import coil.compose.AsyncImage
import com.watch.app.core.contracts.DiscoveryDetail
import com.watch.app.core.contracts.DiscoveryGenre
import com.watch.app.core.contracts.DiscoveryItem
import com.watch.app.core.design.WatchBanner
import com.watch.app.core.design.WatchEmptyState
import com.watch.app.core.design.WatchIcon
import com.watch.app.core.design.WatchIcons
import com.watch.app.core.design.WatchPrimaryButton
import com.watch.app.core.design.WatchSecondaryButton
import com.watch.app.core.design.WatchSurfaceCard
import com.watch.app.core.design.WatchTextField
import com.watch.app.core.design.WatchTokens
import com.watch.app.core.network.ApiException
import kotlinx.coroutines.launch

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun DiscoverScreen(
    repository: DiscoverRepository,
    viewerId: String,
    onCreateRoomFromTitle: (String) -> Unit,
) {
    val scope = rememberCoroutineScope()
    var queryDraft by rememberSaveable { mutableStateOf("") }
    var activeQuery by rememberSaveable { mutableStateOf("") }
    var mode by rememberSaveable { mutableStateOf("trending") } // trending | search | genre
    var mediaFilter by rememberSaveable { mutableStateOf("all") } // all | movie | tv
    var window by rememberSaveable { mutableStateOf("week") } // day | week
    var page by rememberSaveable { mutableIntStateOf(1) }
    var genreMediaType by rememberSaveable { mutableStateOf("movie") }
    var selectedGenreId by rememberSaveable { mutableStateOf<Int?>(null) }
    val initialPage = remember(repository, viewerId) {
        repository.refreshCache.read(viewerId, DiscoveryViewKey(mode, activeQuery, mediaFilter, window, page, genreMediaType, selectedGenreId))
    }
    var totalPages by remember { mutableIntStateOf(initialPage?.totalPages?.coerceAtLeast(1) ?: 1) }
    var available by remember { mutableStateOf(initialPage?.available ?: true) }
    var loading by remember { mutableStateOf(initialPage == null) }
    var error by remember { mutableStateOf<String?>(null) }
    var items by remember { mutableStateOf(initialPage?.results.orEmpty()) }
    var genres by remember { mutableStateOf(repository.refreshCache.readGenres(viewerId, genreMediaType).orEmpty()) }

    var selectedItem by remember { mutableStateOf<DiscoveryItem?>(null) }
    var detail by remember { mutableStateOf<DiscoveryDetail?>(null) }
    var detailLoading by remember { mutableStateOf(false) }
    var refreshVersion by remember { mutableIntStateOf(0) }

    LaunchedEffect(viewerId, mode, activeQuery, mediaFilter, window, page, selectedGenreId, genreMediaType, refreshVersion) {
        val key = DiscoveryViewKey(mode, activeQuery, mediaFilter, window, page, genreMediaType, selectedGenreId)
        val cached = repository.refreshCache.read(viewerId, key)
        loading = cached == null
        error = null
        available = true
        items = cached?.results.orEmpty()
        totalPages = cached?.totalPages?.coerceAtLeast(1) ?: 1
        try {
            val res = when (mode) {
                "search" -> repository.search(activeQuery, mediaFilter, page)
                "genre" -> {
                    val genreId = selectedGenreId
                    if (genreId != null) repository.browseByGenre(genreMediaType, genreId, page)
                    else repository.trending(page, window)
                }
                else -> repository.trending(page, window)
            }
            repository.refreshCache.write(viewerId, key, res)
            available = res.available
            items = if (res.available) res.results else emptyList()
            totalPages = res.totalPages.coerceAtLeast(1)
        } catch (e: ApiException) {
            if (e.status == 401) {
                repository.refreshCache.clear(viewerId)
                items = emptyList()
                error = e.message
            } else if (cached == null) {
                error = e.message
            }
        }
        loading = false
    }

    LaunchedEffect(viewerId, genreMediaType) {
        genres = repository.refreshCache.readGenres(viewerId, genreMediaType).orEmpty()
        runCatching { repository.genres(genreMediaType) }.onSuccess {
            if (it.available) {
                genres = it.genres
                repository.refreshCache.writeGenres(viewerId, genreMediaType, it.genres)
            }
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(horizontal = 16.dp, vertical = 12.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Text("Discover", style = MaterialTheme.typography.headlineLarge)

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            WatchTextField(
                value = queryDraft,
                onValueChange = { queryDraft = it.take(120) },
                label = "Search movies and TV",
                modifier = Modifier.weight(1f),
            )
            WatchPrimaryButton(
                text = "Search",
                onClick = {
                    val q = queryDraft.trim()
                    if (q.isEmpty()) {
                        mode = "trending"
                        activeQuery = ""
                    } else {
                        mode = "search"
                        activeQuery = q
                    }
                    page = 1
                },
            )
        }

        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            listOf("all" to "Movies & TV", "movie" to "Movies", "tv" to "TV shows").forEach { (value, label) ->
                FilterChip(
                    selected = mediaFilter == value,
                    onClick = { mediaFilter = value; if (mode == "search") page = 1 },
                    label = { Text(label) },
                    colors = FilterChipDefaults.filterChipColors(
                        selectedContainerColor = WatchTokens.colorAction,
                        selectedLabelColor = WatchTokens.colorActionText,
                    ),
                )
            }
        }

        Row(
            modifier = Modifier.horizontalScroll(rememberScrollState()),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            val chipColors = FilterChipDefaults.filterChipColors(
                selectedContainerColor = WatchTokens.colorAction,
                selectedLabelColor = WatchTokens.colorActionText,
                containerColor = WatchTokens.colorSurface,
                labelColor = WatchColors.textSecondary,
            )
            FilterChip(
                selected = mode == "trending" && window == "week",
                onClick = { mode = "trending"; window = "week"; page = 1 },
                label = { Text("Trending week") },
                colors = chipColors,
            )
            FilterChip(
                selected = mode == "trending" && window == "day",
                onClick = { mode = "trending"; window = "day"; page = 1 },
                label = { Text("Trending today") },
                colors = chipColors,
            )
            FilterChip(
                selected = genreMediaType == "movie" && mode == "genre",
                onClick = { genreMediaType = "movie"; selectedGenreId = null; mode = "genre"; page = 1 },
                label = { Text("Movie genres") },
                colors = chipColors,
            )
            FilterChip(
                selected = genreMediaType == "tv" && mode == "genre",
                onClick = { genreMediaType = "tv"; selectedGenreId = null; mode = "genre"; page = 1 },
                label = { Text("TV genres") },
                colors = chipColors,
            )
        }

        if (mode == "genre" && genres.isNotEmpty()) {
            LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                items(genres, key = { it.id }) { genre ->
                    FilterChip(
                        selected = selectedGenreId == genre.id,
                        onClick = { selectedGenreId = genre.id; page = 1 },
                        label = { Text(genre.name) },
                    )
                }
            }
        }

        if (error != null) {
            WatchBanner(message = error!!, isError = true)
            WatchSecondaryButton(text = "Retry discovery", onClick = { refreshVersion += 1 })
        }

        when {
            loading -> Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                CircularProgressIndicator(color = WatchTokens.colorTextPrimary)
            }
            !available -> WatchEmptyState(
                title = "Discovery unavailable",
                description = "TMDB metadata discovery is not configured on this server yet.",
                icon = WatchIcons.Compass,
            )
            items.isEmpty() -> WatchEmptyState(
                title = "No titles found",
                description = "Try another title or browse trending releases.",
                icon = WatchIcons.Search01,
            )
            else -> {
                val gridState = rememberLazyGridState()
                LazyVerticalGrid(
                    columns = GridCells.Adaptive(148.dp),
                    state = gridState,
                    modifier = Modifier.weight(1f),
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                    contentPadding = PaddingValues(bottom = 12.dp),
                ) {
                    items(items, key = { "${it.mediaType}:${it.id}" }) { item ->
                        Surface(
                            shape = RoundedCornerShape(WatchTokens.radiusLarge),
                            color = WatchTokens.colorSurface,
                            border = BorderStroke(1.dp, WatchTokens.colorBorder),
                            modifier = Modifier.clickable {
                                selectedItem = item
                                detail = null
                                scope.launch {
                                    detailLoading = true
                                    runCatching { repository.detail(item.mediaType, item.id) }
                                        .onSuccess { detail = it.media }
                                    detailLoading = false
                                }
                            },
                        ) {
                            Column {
                                Box(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .aspectRatio(2f / 3f)
                                        .background(WatchTokens.colorElevated),
                                    contentAlignment = Alignment.Center,
                                ) {
                                    if (item.posterUrl != null) {
                                        AsyncImage(
                                            model = item.posterUrl,
                                            contentDescription = item.title,
                                            modifier = Modifier.fillMaxSize(),
                                            contentScale = ContentScale.Crop,
                                        )
                                    } else {
                                        WatchIcon(WatchIcons.Film01, null, size = 28.dp, tint = WatchColors.textMuted)
                                    }
                                }
                                Column(Modifier.padding(10.dp), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                                    Text(item.title, maxLines = 2, overflow = TextOverflow.Ellipsis, fontWeight = FontWeight.Medium)
                                    val year = item.releaseDate?.take(4) ?: ""
                                    val rating = item.rating?.let { String.format("%.1f ★", it) } ?: ""
                                    Text(
                                        listOf(item.mediaType.uppercase(), year, rating).filter { it.isNotEmpty() }.joinToString(" · "),
                                        style = MaterialTheme.typography.bodySmall,
                                        color = WatchColors.textMuted,
                                    )
                                }
                            }
                        }
                    }
                    if (totalPages > 1) {
                        item(span = { GridItemSpan(maxLineSpan) }) {
                            Row(
                                modifier = Modifier.fillMaxWidth().padding(vertical = 6.dp),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                WatchSecondaryButton(text = "Previous", enabled = page > 1, onClick = {
                                    page -= 1
                                    scope.launch { gridState.scrollToItem(0) }
                                })
                                Text("Page $page / $totalPages", style = MaterialTheme.typography.bodySmall, color = WatchColors.textSecondary)
                                WatchSecondaryButton(text = "Next", enabled = page < totalPages, onClick = {
                                    page += 1
                                    scope.launch { gridState.scrollToItem(0) }
                                })
                            }
                        }
                    }
                }
            }
        }
    }

    selectedItem?.let { item ->
        DiscoveryDetailSheet(
            item = item,
            detail = detail,
            loading = detailLoading,
            repository = repository,
            onDismiss = { selectedItem = null },
            onCreateRoom = onCreateRoomFromTitle,
        )
    }
}

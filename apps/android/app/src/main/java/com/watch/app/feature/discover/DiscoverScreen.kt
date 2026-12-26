package com.watch.app.feature.discover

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
import com.watch.app.core.contracts.AddWatchlistItemRequest
import com.watch.app.core.contracts.DiscoveryDetail
import com.watch.app.core.contracts.DiscoveryDetailResponse
import com.watch.app.core.contracts.DiscoveryGenre
import com.watch.app.core.contracts.DiscoveryGenresResponse
import com.watch.app.core.contracts.DiscoveryItem
import com.watch.app.core.contracts.DiscoveryPageResponse
import com.watch.app.core.contracts.PersonalWatchlistResponse
import com.watch.app.core.contracts.RoomListResponse
import com.watch.app.core.contracts.RoomSummary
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
import com.watch.app.core.network.WatchHttpClient
import kotlinx.coroutines.launch
import java.net.URLEncoder

class DiscoverRepository(private val http: WatchHttpClient) {
    suspend fun trending(page: Int, window: String): DiscoveryPageResponse =
        http.get("/discovery/trending?page=$page&window=$window")

    suspend fun search(query: String, mediaType: String, page: Int): DiscoveryPageResponse {
        val encoded = URLEncoder.encode(query, "UTF-8")
        return http.get("/discovery/search?q=$encoded&mediaType=$mediaType&page=$page")
    }

    suspend fun genres(mediaType: String): DiscoveryGenresResponse =
        http.get("/discovery/genres?mediaType=$mediaType")

    suspend fun browseByGenre(mediaType: String, genreId: Int, page: Int): DiscoveryPageResponse =
        http.get("/discovery/browse?mediaType=$mediaType&genreId=$genreId&page=$page")

    suspend fun detail(mediaType: String, id: Int): DiscoveryDetailResponse =
        http.get("/discovery/$mediaType/$id")

    suspend fun saveToPersonalWatchlist(title: String, catalogUrl: String) {
        http.postJson<AddWatchlistItemRequest, PersonalWatchlistResponse>(
            "/watchlist",
            AddWatchlistItemRequest(sourceUrl = catalogUrl, title = title),
        )
    }

    suspend fun listMyRooms(): List<RoomSummary> = http.get<RoomListResponse>("/rooms").rooms

    suspend fun saveToRoomWatchlist(roomId: String, title: String, catalogUrl: String) {
        http.postJson<AddWatchlistItemRequest, Any?>(
            "/rooms/$roomId/watchlist",
            AddWatchlistItemRequest(sourceUrl = catalogUrl, title = title),
        )
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun DiscoverScreen(
    repository: DiscoverRepository,
    onCreateRoomFromTitle: (String) -> Unit,
) {
    val scope = rememberCoroutineScope()
    var queryDraft by remember { mutableStateOf("") }
    var activeQuery by remember { mutableStateOf("") }
    var mode by remember { mutableStateOf("trending") } // trending | search | genre
    var mediaFilter by remember { mutableStateOf("all") } // all | movie | tv
    var window by remember { mutableStateOf("week") } // day | week
    var page by remember { mutableIntStateOf(1) }
    var totalPages by remember { mutableIntStateOf(1) }
    var available by remember { mutableStateOf(true) }
    var loading by remember { mutableStateOf(true) }
    var error by remember { mutableStateOf<String?>(null) }
    var items by remember { mutableStateOf<List<DiscoveryItem>>(emptyList()) }

    var genreMediaType by remember { mutableStateOf("movie") }
    var genres by remember { mutableStateOf<List<DiscoveryGenre>>(emptyList()) }
    var selectedGenre by remember { mutableStateOf<DiscoveryGenre?>(null) }

    var selectedItem by remember { mutableStateOf<DiscoveryItem?>(null) }
    var detail by remember { mutableStateOf<DiscoveryDetail?>(null) }
    var detailLoading by remember { mutableStateOf(false) }
    var detailNotice by remember { mutableStateOf<String?>(null) }

    fun loadPage() {
        scope.launch {
            loading = true
            error = null
            try {
                val res = when (mode) {
                    "search" -> repository.search(activeQuery, mediaFilter, page)
                    "genre" -> {
                        val g = selectedGenre
                        if (g != null) repository.browseByGenre(genreMediaType, g.id, page)
                        else repository.trending(page, window)
                    }
                    else -> repository.trending(page, window)
                }
                available = res.available
                items = res.results
                totalPages = res.totalPages.coerceAtLeast(1)
            } catch (e: ApiException) {
                error = e.message
            } finally {
                loading = false
            }
        }
    }

    LaunchedEffect(genreMediaType) {
        runCatching { repository.genres(genreMediaType) }.onSuccess {
            if (it.available) genres = it.genres
        }
    }

    LaunchedEffect(mode, activeQuery, mediaFilter, window, page, selectedGenre, genreMediaType) {
        loadPage()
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
                onValueChange = { queryDraft = it },
                label = "Search movies and TV",
                modifier = Modifier.weight(1f),
            )
            WatchPrimaryButton(
                text = "Go",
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

        Row(
            modifier = Modifier.horizontalScroll(rememberScrollState()),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            val chipColors = FilterChipDefaults.filterChipColors(
                selectedContainerColor = WatchTokens.colorAction,
                selectedLabelColor = WatchTokens.colorActionText,
                containerColor = WatchTokens.colorSurface,
                labelColor = WatchTokens.colorTextSecondary,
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
                onClick = { genreMediaType = "movie"; mode = "genre"; page = 1 },
                label = { Text("Movie genres") },
                colors = chipColors,
            )
            FilterChip(
                selected = genreMediaType == "tv" && mode == "genre",
                onClick = { genreMediaType = "tv"; mode = "genre"; page = 1 },
                label = { Text("TV genres") },
                colors = chipColors,
            )
        }

        if (mode == "genre" && genres.isNotEmpty()) {
            LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                items(genres, key = { it.id }) { genre ->
                    FilterChip(
                        selected = selectedGenre?.id == genre.id,
                        onClick = { selectedGenre = genre; page = 1 },
                        label = { Text(genre.name) },
                    )
                }
            }
        }

        if (error != null) {
            WatchBanner(message = error!!, isError = true)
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
                LazyVerticalGrid(
                    columns = GridCells.Adaptive(148.dp),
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
                                detailNotice = null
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
                                        WatchIcon(WatchIcons.Film01, null, size = 28.dp, tint = WatchTokens.colorTextMuted)
                                    }
                                }
                                Column(Modifier.padding(10.dp), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                                    Text(item.title, maxLines = 2, overflow = TextOverflow.Ellipsis, fontWeight = FontWeight.Medium)
                                    val year = item.releaseDate?.take(4) ?: ""
                                    val rating = item.rating?.let { String.format("%.1f ★", it) } ?: ""
                                    Text(
                                        listOf(item.mediaType.uppercase(), year, rating).filter { it.isNotEmpty() }.joinToString(" · "),
                                        style = MaterialTheme.typography.bodySmall,
                                        color = WatchTokens.colorTextMuted,
                                    )
                                }
                            }
                        }
                    }
                }

                if (totalPages > 1) {
                    Row(
                        modifier = Modifier.fillMaxWidth().padding(bottom = 6.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        WatchSecondaryButton(text = "Previous", enabled = page > 1, onClick = { page -= 1 })
                        Text("Page $page / $totalPages", style = MaterialTheme.typography.bodySmall, color = WatchTokens.colorTextSecondary)
                        WatchSecondaryButton(text = "Next", enabled = page < totalPages, onClick = { page += 1 })
                    }
                }
            }
        }
    }

    if (selectedItem != null) {
        val item = selectedItem!!
        val context = LocalContext.current
        var rooms by remember { mutableStateOf<List<RoomSummary>>(emptyList()) }
        var showRoomPicker by remember { mutableStateOf(false) }

        ModalBottomSheet(
            onDismissRequest = { selectedItem = null },
            sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
            containerColor = WatchTokens.colorSurface,
            contentColor = WatchTokens.colorTextPrimary,
        ) {
            LazyColumn(
                modifier = Modifier.fillMaxWidth().padding(horizontal = 20.dp),
                contentPadding = PaddingValues(bottom = 28.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                item {
                    Text(item.title, style = MaterialTheme.typography.headlineMedium)
                    val catalogUrl = "https://www.themoviedb.org/${item.mediaType}/${item.id}"
                    if (detailLoading) {
                        CircularProgressIndicator(modifier = Modifier.padding(top = 8.dp))
                    } else {
                        val d = detail
                        if (d != null) {
                            val meta = buildList {
                                add(d.mediaType.uppercase())
                                d.releaseDate?.take(4)?.let(::add)
                                d.runtimeMinutes?.let { add("${it}m") }
                                d.seasons?.let { add("$it seasons") }
                                d.rating?.let { add(String.format("%.1f ★", it)) }
                            }.joinToString(" · ")
                            Text(meta, style = MaterialTheme.typography.bodySmall, color = WatchTokens.colorTextSecondary)
                            if (d.overview.isNotBlank()) {
                                Text(d.overview, style = MaterialTheme.typography.bodyMedium)
                            }
                            if (d.cast.isNotEmpty()) {
                                Text("Cast", style = MaterialTheme.typography.titleMedium)
                                LazyRow(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                    items(d.cast.take(10), key = { it.id }) { member ->
                                        Surface(
                                            shape = RoundedCornerShape(8.dp),
                                            color = WatchTokens.colorElevated,
                                        ) {
                                            Column(Modifier.width(120.dp).padding(10.dp)) {
                                                Text(member.name, maxLines = 1, overflow = TextOverflow.Ellipsis, fontWeight = FontWeight.Medium)
                                                member.character?.let {
                                                    Text(it, maxLines = 1, overflow = TextOverflow.Ellipsis, style = MaterialTheme.typography.bodySmall, color = WatchTokens.colorTextMuted)
                                                }
                                            }
                                        }
                                    }
                                }
                            }
                            if (d.trailer != null) {
                                WatchSecondaryButton(
                                    text = "Watch trailer on YouTube",
                                    leadingIcon = WatchIcons.PlayCircle,
                                    onClick = {
                                        context.startActivity(
                                            Intent(Intent.ACTION_VIEW, Uri.parse("https://www.youtube.com/watch?v=${d.trailer.key}")),
                                        )
                                    },
                                    modifier = Modifier.fillMaxWidth(),
                                )
                            }
                        }
                        if (detailNotice != null) {
                            WatchBanner(message = detailNotice!!)
                        }
                        WatchPrimaryButton(
                            text = "Create room from title",
                            leadingIcon = WatchIcons.PlusSign,
                            onClick = {
                                selectedItem = null
                                onCreateRoomFromTitle(item.title)
                            },
                            modifier = Modifier.fillMaxWidth(),
                        )
                        WatchSecondaryButton(
                            text = "Save to personal watchlist",
                            leadingIcon = WatchIcons.Bookmark01,
                            onClick = {
                                scope.launch {
                                    runCatching { repository.saveToPersonalWatchlist(item.title, catalogUrl) }
                                        .onSuccess { detailNotice = "Saved to your watchlist (metadata only)." }
                                        .onFailure { detailNotice = it.message ?: "Could not save item." }
                                }
                            },
                            modifier = Modifier.fillMaxWidth(),
                        )
                        WatchSecondaryButton(
                            text = "Save to a room watchlist",
                            leadingIcon = WatchIcons.MeetingRoom,
                            onClick = {
                                scope.launch {
                                    rooms = runCatching { repository.listMyRooms() }.getOrDefault(emptyList())
                                    showRoomPicker = !showRoomPicker
                                }
                            },
                            modifier = Modifier.fillMaxWidth(),
                        )
                        if (showRoomPicker) {
                            rooms.forEach { room ->
                                TextButton(onClick = {
                                    scope.launch {
                                        runCatching { repository.saveToRoomWatchlist(room.id, item.title, catalogUrl) }
                                            .onSuccess {
                                                detailNotice = "Saved to ${room.name} watchlist."
                                                showRoomPicker = false
                                            }
                                            .onFailure { detailNotice = it.message ?: "Failed to save." }
                                    }
                                }) {
                                    Text("Save to ${room.name}", color = WatchTokens.colorTextPrimary)
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

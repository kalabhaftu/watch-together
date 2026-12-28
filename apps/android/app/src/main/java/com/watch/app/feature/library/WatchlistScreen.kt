package com.watch.app.feature.library

import com.watch.app.core.design.WatchColors

import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.watch.app.core.contracts.PersonalWatchlistItem
import com.watch.app.core.design.WatchBanner
import com.watch.app.core.design.WatchDangerButton
import com.watch.app.core.design.WatchEmptyState
import com.watch.app.core.design.WatchIcon
import com.watch.app.core.design.WatchIcons
import com.watch.app.core.design.WatchPrimaryButton
import com.watch.app.core.design.WatchSecondaryButton
import com.watch.app.core.design.WatchSurfaceCard
import com.watch.app.core.design.WatchTextField
import com.watch.app.core.design.WatchTokens
import com.watch.app.core.network.ApiException
import com.watch.app.feature.shell.LocalWatchTabDataCache
import com.watch.app.feature.shell.TabDataKey
import kotlinx.coroutines.launch

private val personalWatchlistCacheKey = TabDataKey<WatchlistRevalidationCache<com.watch.app.core.contracts.PersonalWatchlistResponse>>()

@Composable
fun WatchlistScreen(
    repository: MediaLibraryRepository,
    onCreateRoomFromItem: (title: String, sourceUrl: String) -> Unit,
    onOpenUrl: ((url: String, title: String) -> Unit)? = null,
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val artwork = remember(repository) { repository.watchlistArtworkLoader() }

    val accountScope = LocalWatchTabDataCache.current
    val cache = remember(accountScope, repository) {
        accountScope.read(personalWatchlistCacheKey)
            ?: WatchlistRevalidationCache<com.watch.app.core.contracts.PersonalWatchlistResponse>()
                .also { accountScope.write(personalWatchlistCacheKey, it) }
    }
    val snapshot = remember(cache) { cache.snapshot() }
    var hasSnapshot by remember(cache) { mutableStateOf(snapshot != null) }
    var loading by remember(cache) { mutableStateOf(snapshot == null) }
    var items by remember(cache) { mutableStateOf(snapshot?.items.orEmpty()) }
    var query by rememberSaveable { mutableStateOf("") }
    var showAddDialog by remember { mutableStateOf(false) }
    var queueItem by remember { mutableStateOf<PersonalWatchlistItem?>(null) }
    var banner by remember { mutableStateOf<String?>(null) }
    var bannerError by remember { mutableStateOf(false) }

    fun refresh() {
        scope.launch {
            loading = !hasSnapshot
            try {
                items = repository.listWatchlist(cache)
                hasSnapshot = true
            } catch (e: ApiException) {
                if (e.status == 401 || e.status == 403) {
                    cache.clear()
                    items = emptyList()
                    hasSnapshot = false
                }
                banner = e.message
                bannerError = true
            } finally {
                loading = false
            }
        }
    }

    LaunchedEffect(cache) { refresh() }

    val filtered = remember(items, query) {
        val needle = query.trim().lowercase()
        if (needle.isEmpty()) items
        else items.filter {
            it.title.lowercase().contains(needle) || it.sourceUrl.lowercase().contains(needle)
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(horizontal = 16.dp, vertical = 12.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text("Watchlist", style = MaterialTheme.typography.headlineLarge)
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                IconButton(onClick = ::refresh, enabled = !loading) {
                    WatchIcon(WatchIcons.Refresh01, "Refresh watchlist")
                }
                WatchPrimaryButton(
                    text = "Add",
                    leadingIcon = WatchIcons.PlusSign,
                    onClick = { showAddDialog = true },
                )
            }
        }

        if (banner != null) {
            WatchBanner(message = banner!!, isError = bannerError)
        }

        WatchTextField(
            value = query,
            onValueChange = { query = it },
            label = "Search watchlist",
            placeholder = "Title or URL…",
        )

        if (loading) {
            Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                CircularProgressIndicator(color = WatchTokens.colorTextPrimary)
            }
        } else if (filtered.isEmpty()) {
            WatchEmptyState(
                title = if (items.isEmpty()) "Your watchlist is empty" else "No matching items",
                description = if (items.isEmpty()) {
                    "Save videos or discovery links to revisit or start a watch room later."
                } else {
                    "Try a different search filter."
                },
                icon = WatchIcons.Bookmark01,
                actionLabel = if (items.isEmpty()) "Add URL" else null,
                onAction = if (items.isEmpty()) { { showAddDialog = true } } else null,
            )
        } else {
            LazyColumn(
                modifier = Modifier.fillMaxSize(),
                contentPadding = PaddingValues(bottom = 16.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                items(filtered, key = { it.id }) { item ->
                    WatchSurfaceCard(elevated = true) {
                        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                                WatchlistItemArtwork(item.sourceUrl, artwork)
                                Column(
                                    modifier = Modifier.weight(1f),
                                    verticalArrangement = Arrangement.spacedBy(4.dp),
                                ) {
                                    Text(
                                        item.title,
                                        style = MaterialTheme.typography.titleMedium,
                                        fontWeight = FontWeight.SemiBold,
                                        maxLines = 2,
                                        overflow = TextOverflow.Ellipsis,
                                    )
                                    Text(
                                        item.sourceUrl,
                                        style = MaterialTheme.typography.bodySmall,
                                        color = WatchColors.textMuted,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis,
                                    )
                                    Text(
                                        "Added ${item.addedAt.take(10)}",
                                        style = MaterialTheme.typography.labelSmall,
                                        color = WatchColors.textSecondary,
                                    )
                                }
                            }
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                            ) {
                                WatchPrimaryButton(
                                    text = "Create room",
                                    leadingIcon = WatchIcons.MeetingRoom,
                                    onClick = { onCreateRoomFromItem(item.title, item.sourceUrl) },
                                    modifier = Modifier.weight(1f),
                                )
                                WatchSecondaryButton(
                                    text = "Open",
                                    leadingIcon = WatchIcons.ArrowUpRight01,
                                    onClick = {
                                        if (onOpenUrl != null) {
                                            onOpenUrl(item.sourceUrl, item.title)
                                        } else {
                                            runCatching {
                                                context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(item.sourceUrl)))
                                            }.onFailure {
                                                banner = "Unable to open URL on this device."
                                                bannerError = true
                                            }
                                        }
                                    },
                                )
                                WatchDangerButton(
                                    text = "Remove",
                                    onClick = {
                                        scope.launch {
                                            try {
                                                repository.removeFromWatchlist(item.id)
                                                items = items.filterNot { it.id == item.id }
                                                cache.clear()
                                                refresh()
                                                banner = "Removed from watchlist."
                                                bannerError = false
                                            } catch (e: ApiException) {
                                                banner = e.message
                                                bannerError = true
                                            }
                                        }
                                    },
                                )
                            }
                            if (!isTmdbCatalogLink(item.sourceUrl)) {
                                WatchSecondaryButton(
                                    text = "Add to room queue",
                                    leadingIcon = WatchIcons.PlayList,
                                    onClick = { queueItem = item },
                                )
                            }
                        }
                    }
                }
            }
        }
    }

    if (showAddDialog) {
        AddWatchlistItemDialog(
            onDismiss = { showAddDialog = false },
            onAdd = { url, title ->
                scope.launch {
                    try {
                        val added = repository.addToWatchlist(url, title)
                        items = listOf(added) + items
                        cache.clear()
                        refresh()
                        showAddDialog = false
                        banner = "Saved ${added.title} to your watchlist."
                        bannerError = false
                    } catch (e: ApiException) {
                        banner = e.message
                        bannerError = true
                    }
                }
            },
        )
    }
    queueItem?.let { item ->
        WatchlistRoomQueueDialog(
            item = item,
            repository = repository,
            onDismiss = { queueItem = null },
            onAdded = { room ->
                queueItem = null
                banner = "Added ${item.title} to ${room.name}."
                bannerError = false
            },
        )
    }
}

@Composable
private fun AddWatchlistItemDialog(
    onDismiss: () -> Unit,
    onAdd: (sourceUrl: String, title: String?) -> Unit,
) {
    var sourceUrl by remember { mutableStateOf("") }
    var title by remember { mutableStateOf("") }

    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = WatchTokens.colorSurface,
        title = { Text("Add to watchlist") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                WatchTextField(
                    value = sourceUrl,
                    onValueChange = { sourceUrl = it },
                    label = "Video URL",
                    placeholder = "https://…",
                )
                WatchTextField(
                    value = title,
                    onValueChange = { title = it },
                    label = "Title (optional)",
                )
            }
        },
        confirmButton = {
            WatchPrimaryButton(
                text = "Save",
                enabled = sourceUrl.trim().isNotEmpty(),
                onClick = { onAdd(sourceUrl, title.takeIf { it.isNotBlank() }) },
            )
        },
        dismissButton = {
            TextButton(onClick = onDismiss) { Text("Cancel", color = WatchColors.textSecondary) }
        },
    )
}

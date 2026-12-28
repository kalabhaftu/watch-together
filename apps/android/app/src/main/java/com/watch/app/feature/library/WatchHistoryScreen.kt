package com.watch.app.feature.library

import com.watch.app.core.design.WatchColors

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
import androidx.compose.material3.LinearProgressIndicator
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
import com.watch.app.core.contracts.WatchHistoryItem
import com.watch.app.core.design.WatchBanner
import com.watch.app.core.design.WatchDangerButton
import com.watch.app.core.design.WatchEmptyState
import com.watch.app.core.design.WatchIcon
import com.watch.app.core.design.WatchIcons
import com.watch.app.core.design.WatchPrimaryButton
import com.watch.app.core.design.WatchSurfaceCard
import com.watch.app.core.design.WatchTextField
import com.watch.app.core.design.WatchTokens
import com.watch.app.core.network.ApiException
import com.watch.app.feature.shell.LocalWatchTabDataCache
import com.watch.app.feature.shell.TabDataKey
import kotlinx.coroutines.launch

private val historyCacheKey = TabDataKey<List<WatchHistoryItem>>()

@Composable
fun WatchHistoryScreen(
    repository: MediaLibraryRepository,
    onPlayPrivateAsset: (assetId: String, title: String, positionMs: Long) -> Unit,
) {
    val scope = rememberCoroutineScope()
    val context = LocalContext.current

    val cache = LocalWatchTabDataCache.current
    val cached = remember(cache) { cache.read(historyCacheKey) }
    var hasSnapshot by remember { mutableStateOf(cached != null) }
    var loading by remember { mutableStateOf(cached == null) }
    var items by remember { mutableStateOf(cached.orEmpty()) }
    var query by rememberSaveable { mutableStateOf("") }
    var confirmClear by remember { mutableStateOf(false) }
    var banner by remember { mutableStateOf<String?>(null) }
    var bannerError by remember { mutableStateOf(false) }

    fun refresh() {
        scope.launch {
            loading = !hasSnapshot
            try {
                items = repository.listWatchHistory()
                hasSnapshot = true
                cache.write(historyCacheKey, items)
            } catch (e: ApiException) {
                if (e.status == 401 || e.status == 403) {
                    cache.remove(historyCacheKey)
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

    LaunchedEffect(Unit) { refresh() }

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
            Text("Watch history", style = MaterialTheme.typography.headlineLarge)
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                IconButton(onClick = ::refresh, enabled = !loading) {
                    WatchIcon(WatchIcons.Refresh01, "Refresh watch history")
                }
                if (items.isNotEmpty()) {
                    WatchDangerButton(
                        text = "Clear all",
                        onClick = { confirmClear = true },
                    )
                }
            }
        }

        if (banner != null) {
            WatchBanner(message = banner!!, isError = bannerError)
        }

        WatchTextField(
            value = query,
            onValueChange = { query = it },
            label = "Filter history",
            placeholder = "Title or URL…",
        )

        if (loading) {
            Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                CircularProgressIndicator(color = WatchTokens.colorTextPrimary)
            }
        } else if (filtered.isEmpty()) {
            WatchEmptyState(
                title = if (items.isEmpty()) "No watch history" else "No matching history",
                description = if (items.isEmpty()) {
                    "Videos you watch in rooms or from your library will appear here."
                } else {
                    "Try a different search filter."
                },
                icon = WatchIcons.TimeQuarter,
            )
        } else {
            LazyColumn(
                modifier = Modifier.fillMaxSize(),
                contentPadding = PaddingValues(bottom = 16.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                items(filtered, key = { it.id }) { item ->
                    val assetId = privateMediaHistoryAssetId(item.sourceUrl)
                    val resumePosition = historyResumePosition(item.positionMs, item.durationMs ?: 0L)
                    WatchSurfaceCard(elevated = true) {
                        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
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
                            val duration = item.durationMs
                            if (duration != null && duration > 0L) {
                                val fraction = (item.positionMs.toFloat() / duration.toFloat()).coerceIn(0f, 1f)
                                LinearProgressIndicator(
                                    progress = { fraction },
                                    modifier = Modifier.fillMaxWidth(),
                                    color = WatchTokens.colorAction,
                                    trackColor = WatchTokens.colorBorder,
                                )
                                Text(
                                    "${formatDurationMs(item.positionMs)} / ${formatDurationMs(duration)} · ${item.lastWatchedAt.take(10)}",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = WatchColors.textSecondary,
                                )
                            } else {
                                Text(
                                    "${formatDurationMs(item.positionMs)} · ${item.lastWatchedAt.take(10)}",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = WatchColors.textSecondary,
                                )
                            }
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                            ) {
                                WatchPrimaryButton(
                                    text = when {
                                        assetId == null -> "Open source"
                                        resumePosition > 0L -> "Resume at ${formatDurationMs(resumePosition)}"
                                        item.positionMs > 0L && (item.durationMs ?: 0L) > 0L -> "Play again"
                                        else -> "Play video"
                                    },
                                    leadingIcon = WatchIcons.Play,
                                    onClick = {
                                        if (assetId != null) {
                                            onPlayPrivateAsset(assetId, item.title, resumePosition)
                                        } else if (!openExternalHistorySource(context, item.sourceUrl)) {
                                            banner = "Unable to open this source."
                                            bannerError = true
                                        }
                                    },
                                    modifier = Modifier.weight(1f),
                                )
                                WatchDangerButton(
                                    text = "Remove",
                                    onClick = {
                                        scope.launch {
                                            try {
                                                repository.removeWatchHistoryItem(item.id)
                                                items = items.filterNot { it.id == item.id }
                                                cache.write(historyCacheKey, items)
                                                banner = "Removed history entry."
                                                bannerError = false
                                            } catch (e: ApiException) {
                                                banner = e.message
                                                bannerError = true
                                            }
                                        }
                                    },
                                )
                            }
                        }
                    }
                }
            }
        }
    }

    if (confirmClear) {
        AlertDialog(
            onDismissRequest = { confirmClear = false },
            containerColor = WatchTokens.colorSurface,
            title = { Text("Clear watch history?") },
            text = { Text("Remove all saved watch history entries from your account?") },
            confirmButton = {
                WatchDangerButton(
                    text = "Clear all",
                    onClick = {
                        scope.launch {
                            try {
                                repository.clearWatchHistory()
                                items = emptyList()
                                cache.write(historyCacheKey, items)
                                confirmClear = false
                                banner = "Watch history cleared."
                                bannerError = false
                            } catch (e: ApiException) {
                                confirmClear = false
                                banner = e.message
                                bannerError = true
                            }
                        }
                    },
                )
            },
            dismissButton = {
                TextButton(onClick = { confirmClear = false }) {
                    Text("Cancel", color = WatchColors.textSecondary)
                }
            },
        )
    }
}

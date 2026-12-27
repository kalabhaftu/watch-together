package com.watch.app.feature.player

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import com.watch.app.core.design.WatchBanner
import com.watch.app.core.design.WatchSecondaryButton
import com.watch.app.core.design.WatchTextField
import com.watch.app.core.design.WatchTokens
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch

/** Search and download remain explicit actions. A download consumes the provider allowance. */
@Composable
internal fun SubtitleSearchDialog(
    repository: SubtitleSearchRepository,
    initialQuery: String,
    onLoaded: ((DownloadedSubtitle) -> Unit)? = null,
    onImport: (suspend (SubtitleSearchItem) -> Unit)? = null,
    onDismiss: () -> Unit,
) {
    val scope = rememberCoroutineScope()
    val listState = rememberLazyListState()
    val focusManager = LocalFocusManager.current
    var query by remember { mutableStateOf(initialQuery.take(120)) }
    var language by remember { mutableStateOf("en") }
    var submittedQuery by remember { mutableStateOf("") }
    var submittedLanguage by remember { mutableStateOf("en") }
    var results by remember { mutableStateOf<SubtitleSearchPage?>(null) }
    var selected by remember { mutableStateOf<SubtitleSearchItem?>(null) }
    var importing by remember { mutableStateOf(false) }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }

    fun search(searchQuery: String, searchLanguage: String, page: Int) {
        if (busy) return
        busy = true
        error = null
        focusManager.clearFocus()
        scope.launch {
            try {
                results = repository.search(searchQuery, searchLanguage, page)
                submittedQuery = searchQuery
                submittedLanguage = searchLanguage
                listState.scrollToItem(3)
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (e: Exception) {
                results = null
                error = e.message ?: "Subtitle search failed."
            } finally {
                busy = false
            }
        }
    }

    Dialog(onDismissRequest = { if (!busy) onDismiss() }) {
        Surface(
            modifier = Modifier.fillMaxWidth().heightIn(max = 640.dp),
            shape = MaterialTheme.shapes.extraLarge,
            color = WatchTokens.colorSurface,
            contentColor = WatchTokens.colorTextPrimary,
        ) {
            LazyColumn(
                state = listState,
                contentPadding = PaddingValues(20.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                item {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                        Text("Find subtitles", style = MaterialTheme.typography.titleLarge)
                        TextButton(onClick = onDismiss, enabled = !busy) { Text("Close") }
                    }
                }
                item {
                    WatchTextField(query, { query = it.take(120) }, label = "Title or release", singleLine = true, enabled = !busy)
                }
                item {
                    WatchTextField(language, { language = it.lowercase().take(5) }, label = "Language code", singleLine = true, enabled = !busy)
                }
                item {
                    WatchSecondaryButton("Search", enabled = !busy && query.trim().length >= 2, onClick = {
                        search(query.trim(), language.trim(), 1)
                    })
                }
                error?.let { message -> item { WatchBanner(message = message, isError = true) } }
                results?.let { page ->
                    if (page.items.isEmpty()) item { Text("No subtitles found.") }
                    items(page.items, key = { it.id }) { item ->
                        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            Text(item.title + (item.year?.let { " ($it)" } ?: ""), style = MaterialTheme.typography.titleSmall)
                            Text(item.release, style = MaterialTheme.typography.bodySmall)
                            Text(item.language + " · " + item.downloadCount + " downloads" +
                                if (item.hearingImpaired) " · Hearing impaired" else "", style = MaterialTheme.typography.bodySmall)
                            if (item.downloadToken != null) {
                                if (onLoaded != null) {
                                    TextButton(onClick = { importing = false; selected = item }, enabled = !busy) { Text("Download and load") }
                                }
                                if (onImport != null) {
                                    TextButton(onClick = { importing = true; selected = item }, enabled = !busy) { Text("Save subtitle") }
                                }
                            } else {
                                Text("Download unavailable", style = MaterialTheme.typography.bodySmall)
                            }
                        }
                    }
                    item {
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                            TextButton(onClick = { search(submittedQuery, submittedLanguage, page.page - 1) },
                                enabled = !busy && page.page > 1) { Text("Previous") }
                            Text(page.page.toString() + " / " + page.totalPages)
                            TextButton(onClick = { search(submittedQuery, submittedLanguage, page.page + 1) },
                                enabled = !busy && page.page < page.totalPages) { Text("Next") }
                        }
                    }
                }
            }
        }
    }

    selected?.let { item ->
        AlertDialog(
            onDismissRequest = { if (!busy) selected = null },
            title = { Text(if (importing) "Save subtitle?" else "Download subtitle?") },
            text = { Text((if (importing) "Save " else "Download ") + item.release +
                "? This uses one download from the available allowance.") },
            confirmButton = {
                TextButton(enabled = !busy, onClick = {
                    busy = true
                    error = null
                    scope.launch {
                        try {
                            if (importing) {
                                requireNotNull(onImport)(item)
                            } else {
                                val subtitle = repository.download(item)
                                requireNotNull(onLoaded)(subtitle)
                            }
                            onDismiss()
                        } catch (cancelled: CancellationException) {
                            throw cancelled
                        } catch (e: Exception) {
                            error = (e.message ?: "Download failed.") + " Search again before retrying."
                            selected = null
                            results = null
                        } finally {
                            busy = false
                        }
                    }
                }) { Text(if (importing) "Save" else "Download") }
            },
            dismissButton = { TextButton(onClick = { selected = null }, enabled = !busy) { Text("Cancel") } },
        )
    }
}

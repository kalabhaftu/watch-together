package com.watch.app.feature.rooms

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.unit.dp
import com.watch.app.core.contracts.AddQueueItemRequest
import com.watch.app.core.design.WatchBanner
import com.watch.app.core.design.WatchPrimaryButton
import com.watch.app.core.design.WatchSecondaryButton
import com.watch.app.core.design.WatchTextField
import com.watch.app.core.network.ApiException
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch
import java.net.URI
import java.nio.charset.StandardCharsets

private fun validQueueUrl(value: String): Boolean = runCatching {
    val uri = URI(value)
    val host = uri.host?.lowercase()?.trimEnd('.') ?: return@runCatching false
    value.toByteArray(StandardCharsets.UTF_8).size <= 2_048 && value.none { it.code < 32 || it.code == 127 } &&
        uri.scheme.equals("https", ignoreCase = true) && uri.rawUserInfo == null &&
        listOf("themoviedb.org", "tmdb.org").none { host == it || host.endsWith(".$it") } &&
        !uri.path.orEmpty().lowercase().startsWith("/api/room-media/")
}.getOrDefault(false)

/** Preview all links before sending a single revision-checked import. */
@Composable
fun QueueUrlImportPanel(roomId: String, revision: Int, repository: RoomQueueRepository, onImported: () -> Unit) {
    val scope = rememberCoroutineScope()
    val loader = remember { QueueUrlListLoader() }
    var text by remember(roomId) { mutableStateOf("") }
    var listUrl by remember(roomId) { mutableStateOf("") }
    var busy by remember(roomId) { mutableStateOf(false) }
    var message by remember(roomId) { mutableStateOf<String?>(null) }
    var failed by remember(roomId) { mutableStateOf(false) }
    val lines = remember(text) { text.lineSequence().map(String::trim).filter(String::isNotEmpty).toList() }
    val valid = text.length <= 41_000 && lines.size in 1..20 && lines.all(::validQueueUrl)

    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text("Import video links", style = MaterialTheme.typography.titleMedium)
        Text("Paste up to 20 HTTPS links, one per line, or load a public HTTPS text list.", style = MaterialTheme.typography.bodySmall)
        WatchTextField(value = listUrl, onValueChange = { listUrl = it.take(2_048) }, label = "Text-list URL", enabled = !busy)
        WatchSecondaryButton(text = "Load list", enabled = !busy && listUrl.isNotBlank(), onClick = {
            busy = true
            message = null
            scope.launch {
                try {
                    text = loader.load(listUrl)
                    listUrl = ""
                    failed = false
                    message = "List loaded. Review the links before importing."
                } catch (e: CancellationException) {
                    throw e
                } catch (e: Exception) {
                    failed = true
                    message = e.message ?: "Could not load the text list."
                } finally {
                    busy = false
                }
            }
        })
        WatchTextField(value = text, onValueChange = { text = it.take(41_000); message = null },
            label = "Video links", singleLine = false, maxLines = 5, enabled = !busy)
        if (lines.size > 20) Text("Import at most 20 links at once.")
        lines.take(20).forEachIndexed { index, line ->
            Text("${index + 1}. ${if (validQueueUrl(line)) line else "Use a valid HTTPS video link."}",
                style = MaterialTheme.typography.bodySmall)
        }
        WatchPrimaryButton(text = "Import links", enabled = !busy && valid, onClick = {
            if (!busy && valid) {
                val items = lines.map { AddQueueItemRequest(sourceUrl = it) }
                busy = true
                message = null
                scope.launch {
                    try {
                        repository.importQueue(roomId, revision, items)
                        text = ""
                        failed = false
                        message = "Links added to the queue."
                        onImported()
                    } catch (e: CancellationException) {
                        throw e
                    } catch (e: Exception) {
                        failed = true
                        message = if (e !is ApiException || e.status == null || e.status >= 500)
                            "The import outcome is uncertain. Check the queue before retrying."
                        else e.message
                    } finally {
                        busy = false
                    }
                }
            }
        })
        message?.let { WatchBanner(message = it, isError = failed) }
    }
}

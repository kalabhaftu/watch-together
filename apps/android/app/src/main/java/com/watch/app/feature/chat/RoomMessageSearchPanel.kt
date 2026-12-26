package com.watch.app.feature.chat

import com.watch.app.core.design.WatchColors

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.watch.app.core.contracts.RoomMessage
import com.watch.app.core.design.WatchSecondaryButton
import com.watch.app.core.design.WatchSurfaceCard
import com.watch.app.core.design.WatchTextField
import com.watch.app.core.design.WatchTokens
import kotlinx.coroutines.launch

@Composable
internal fun RoomMessageSearchPanel(
    roomId: String,
    repository: RoomChatRepository,
    onReply: (RoomMessage) -> Unit,
) {
    val scope = rememberCoroutineScope()
    var query by remember(roomId) { mutableStateOf("") }
    var results by remember(roomId) { mutableStateOf<List<RoomMessage>>(emptyList()) }
    var cursor by remember(roomId) { mutableStateOf<String?>(null) }
    var searched by remember(roomId) { mutableStateOf(false) }
    var loading by remember(roomId) { mutableStateOf(false) }
    var error by remember(roomId) { mutableStateOf<String?>(null) }

    fun search(nextCursor: String? = null) {
        val submitted = query.trim()
        if (submitted.isEmpty() || loading) return
        loading = true
        error = null
        scope.launch {
            try {
                val page = repository.searchMessages(roomId, submitted, nextCursor)
                if (query.trim() == submitted) {
                    results = if (nextCursor == null) page.messages else (results + page.messages).distinctBy { it.id }
                    cursor = page.nextCursor
                    searched = true
                }
            } catch (e: Exception) {
                if (query.trim() == submitted) error = e.message ?: "Search failed."
            } finally {
                loading = false
            }
        }
    }

    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            WatchTextField(
                value = query,
                onValueChange = {
                    query = it.take(120)
                    results = emptyList()
                    cursor = null
                    searched = false
                    error = null
                },
                label = "Search messages",
                modifier = Modifier.weight(1f),
            )
            WatchSecondaryButton(text = if (loading) "Searching…" else "Find", onClick = { search() })
        }
        error?.let { Text(it, color = WatchTokens.colorError, style = MaterialTheme.typography.bodySmall) }
        if (searched && results.isEmpty()) {
            Text("No matching messages.", color = WatchColors.textMuted, style = MaterialTheme.typography.bodySmall)
        }
        if (results.isNotEmpty()) {
            WatchSurfaceCard {
                Column(
                    modifier = Modifier.heightIn(max = 220.dp).verticalScroll(rememberScrollState()),
                    verticalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    Text("Matches (${results.size})", style = MaterialTheme.typography.labelMedium)
                    results.forEach { message ->
                        Column(
                            modifier = Modifier.fillMaxWidth().clickable { onReply(message) },
                            verticalArrangement = Arrangement.spacedBy(2.dp),
                        ) {
                            Text(message.sender.displayName, style = MaterialTheme.typography.labelMedium)
                            Text(message.content.ifBlank { "[Attachment]" }, style = MaterialTheme.typography.bodySmall)
                            Text("Reply", color = WatchTokens.colorAccent, style = MaterialTheme.typography.labelSmall)
                        }
                    }
                    if (cursor != null) {
                        WatchSecondaryButton(text = "More matches", onClick = { search(cursor) })
                    }
                }
            }
        }
    }
}

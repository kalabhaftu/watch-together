package com.watch.app.feature.rooms

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.watch.app.core.contracts.RoomMessage
import com.watch.app.core.design.WatchBanner
import com.watch.app.core.design.WatchSecondaryButton
import com.watch.app.feature.chat.RoomChatRepository
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch

internal class RoomModerationMessagesRepository(private val chat: RoomChatRepository) {
    suspend fun page(roomId: String, cursor: String?) = chat.loadMessages(roomId, cursor).also { page ->
        require(page.messages.all { it.roomId.equals(roomId, ignoreCase = true) }) { "Invalid room messages." }
    }
    suspend fun delete(roomId: String, messageId: String) = chat.deleteMessage(roomId, messageId)
}

@Composable
internal fun RoomModerationMessages(roomId: String, access: RoomModerators, repository: RoomModerationMessagesRepository) {
    val scope = rememberCoroutineScope()
    var messages by remember(roomId) { mutableStateOf<List<RoomMessage>?>(null) }
    var cursor by remember(roomId) { mutableStateOf<String?>(null) }
    var selected by remember(roomId) { mutableStateOf<RoomMessage?>(null) }
    var busy by remember(roomId) { mutableStateOf(false) }
    var error by remember(roomId) { mutableStateOf<String?>(null) }

    fun load(older: Boolean) {
        if (busy || (older && cursor == null)) return
        busy = true
        scope.launch {
            try {
                val page = repository.page(roomId, if (older) cursor else null)
                messages = if (older) (messages.orEmpty() + page.messages).distinctBy { it.id } else page.messages
                cursor = page.nextCursor
                error = null
            } catch (e: CancellationException) { throw e }
            catch (e: Exception) { error = e.message ?: "Could not load messages." }
            finally { busy = false }
        }
    }

    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        if (messages == null) {
            WatchSecondaryButton(text = "Review messages", enabled = !busy, onClick = { load(false) })
        } else {
            val visible = messages.orEmpty().filter { it.deletedAt == null }
            Column(Modifier.heightIn(max = 360.dp).verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                if (visible.isEmpty()) Text("No messages to review.")
                visible.forEach { message ->
                    Text("@${message.sender.username}", style = MaterialTheme.typography.titleSmall)
                    Text(message.content.ifBlank { "Attachment" }, style = MaterialTheme.typography.bodyMedium)
                    val allowed = access.canManage || access.members.any {
                        it.userId.equals(message.sender.userId, ignoreCase = true) && !it.isModerator
                    }
                    if (allowed) TextButton(enabled = !busy, onClick = { selected = message }) { Text("Delete message") }
                }
            }
            if (cursor != null) TextButton(enabled = !busy, onClick = { load(true) }) { Text("Older messages") }
            TextButton(enabled = !busy, onClick = { load(false) }) { Text("Refresh messages") }
        }
        error?.let { WatchBanner(message = it, isError = true) }
    }
    selected?.let { message ->
        AlertDialog(
            onDismissRequest = { if (!busy) selected = null },
            title = { Text("Delete message?") },
            text = { Text("Delete this message from @${message.sender.username}?") },
            confirmButton = {
                TextButton(enabled = !busy, onClick = {
                    busy = true
                    scope.launch {
                        try {
                            repository.delete(roomId, message.id)
                            messages = messages?.filterNot { it.id == message.id }
                            error = null
                        } catch (e: CancellationException) { throw e }
                        catch (e: Exception) { error = e.message ?: "Could not delete the message." }
                        finally { busy = false; selected = null }
                    }
                }) { Text("Delete") }
            },
            dismissButton = { TextButton(enabled = !busy, onClick = { selected = null }) { Text("Cancel") } },
        )
    }
}

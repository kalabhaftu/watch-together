package com.watch.app.feature.chat

import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import kotlinx.coroutines.CancellationException

@Stable
internal class RoomChatMessageActionState {
    var pendingIds by mutableStateOf<Set<String>>(emptySet())
        private set
    var error by mutableStateOf<String?>(null)
        private set

    fun clearError() { error = null }

    fun showError(message: String) { error = message }

    suspend fun run(
        messageId: String,
        fallback: String,
        action: suspend () -> Unit,
        onSuccess: () -> Unit,
    ) {
        val id = messageId.lowercase()
        if (id in pendingIds) return
        pendingIds = pendingIds + id
        error = null
        try {
            action()
            onSuccess()
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            error = e.message ?: fallback
        } finally {
            pendingIds = pendingIds - id
        }
    }
}

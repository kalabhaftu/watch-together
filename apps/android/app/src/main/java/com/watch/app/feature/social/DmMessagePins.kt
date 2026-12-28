package com.watch.app.feature.social

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch

internal class DmMessagePins(
    private val conversationId: String,
    private val repository: DirectMessagePinsRepository,
    private val scope: CoroutineScope,
    private val enabled: Boolean,
) {
    var pins by mutableStateOf<List<DirectMessagePin>>(emptyList())
        private set
    var loaded by mutableStateOf(false)
        private set
    var pending by mutableStateOf<String?>(null)
        private set
    var error by mutableStateOf<String?>(null)
        private set
    private var refreshJob: Job? = null
    private var generation = 0L
    private var revoked = false

    fun revoke(message: String) {
        revoked = true
        ++generation
        refreshJob?.cancel()
        pins = emptyList()
        loaded = false
        error = message
    }

    fun refresh() {
        if (!enabled || revoked || pending != null) return
        refreshJob?.cancel()
        val current = ++generation
        refreshJob = scope.launch {
            try {
                val next = repository.list(conversationId)
                if (current != generation) return@launch
                pins = next
                loaded = true
                error = null
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                if (current == generation) {
                    pins = emptyList()
                    loaded = false
                    error = e.message ?: "Pins could not be loaded."
                }
            }
        }
    }

    fun isPinned(messageId: String): Boolean = pins.any { it.message.id.equals(messageId, true) }

    fun toggle(message: com.watch.app.core.contracts.DirectMessage, pinned: Boolean) {
        if (!enabled || revoked || !loaded || pending != null || message.deletedAt != null ||
            !message.conversationId.equals(conversationId, true)) return
        if (pinned && pins.size >= MAX_DIRECT_MESSAGE_PINS) {
            error = "A conversation can have at most $MAX_DIRECT_MESSAGE_PINS pins."
            return
        }
        ++generation
        refreshJob?.cancel()
        pending = message.id
        error = null
        scope.launch {
            var failure: String? = null
            try {
                repository.set(conversationId, message.id, pinned)
            } catch (e: CancellationException) {
                pending = null
                throw e
            } catch (e: Exception) {
                failure = e.message ?: "The pin could not be saved."
            }
            if (revoked) {
                pending = null
                return@launch
            }
            // Reconcile even after an uncertain response.
            try {
                val next = repository.list(conversationId)
                if (!revoked) {
                    pins = next
                    loaded = true
                    error = failure
                }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                if (!revoked) {
                    pins = emptyList()
                    loaded = false
                    error = failure ?: e.message ?: "Pins could not be loaded."
                }
            } finally {
                pending = null
            }
        }
    }
}

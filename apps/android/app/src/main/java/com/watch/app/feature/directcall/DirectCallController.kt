package com.watch.app.feature.directcall

import android.content.Context
import com.watch.app.core.contracts.DirectMessageSummary
import com.watch.app.core.network.WatchHttpClient
import com.watch.app.feature.call.LiveKitCallManager
import com.watch.app.feature.call.CallConnectionStatus
import com.watch.app.feature.social.DirectMessagesRepository
import com.watch.app.feature.social.DmAccountEvent
import com.watch.app.core.network.SseConnectionState
import com.watch.app.feature.chat.WatchNotificationSound
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.withTimeoutOrNull
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch

data class DirectCallUiState(
    val call: DirectCall? = null,
    val peerName: String = "Contact",
    val busy: Boolean = false,
    val error: String? = null,
    val media: LiveKitCallManager? = null,
)

class DirectCallController(
    context: Context,
    private val userId: String,
    private val http: WatchHttpClient,
    private val messages: DirectMessagesRepository,
) {
    private val app = context.applicationContext
    private val repository = DirectCallRepository(http)
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private val mutableState = MutableStateFlow(DirectCallUiState())
    val state = mutableState.asStateFlow()
    private var conversations = emptyList<DirectMessageSummary>()
    private var poll: Job? = null
    private var revision = 0L
    private val wake = Channel<Unit>(Channel.CONFLATED)
    @Volatile private var eventsConnected = false

    fun updateConversations(items: List<DirectMessageSummary>) { conversations = items }

    fun monitor() {
        if (poll != null) return
        messages.subscribeAccountEvents(
            scope = scope,
            onState = { connection ->
                val wasConnected = eventsConnected
                eventsConnected = connection == SseConnectionState.CONNECTED
                if (eventsConnected || wasConnected) wake.trySend(Unit)
            },
            onEvent = { event ->
                if (event is DmAccountEvent.CallChanged || event is DmAccountEvent.AccessRevoked) wake.trySend(Unit)
            },
        )
        poll = scope.launch {
            while (isActive) {
                if (!state.value.busy) {
                    val observedRevision = revision
                    val calls = runCatching { repository.open() }.getOrNull()
                    if (calls != null && !state.value.busy && revision == observedRevision) {
                        val current = state.value.call
                        val next = calls.firstOrNull { it.id == current?.id } ?: calls.firstOrNull()
                        if (current != null && next?.id != current.id) clearMedia()
                        if (next == null) {
                            if (current != null) mutableState.value = DirectCallUiState()
                        } else {
                            if (current?.id != next.id && next.status == "ringing" && !next.callerId.equals(userId, true)) {
                                WatchNotificationSound.play(app)
                            }
                            if (conversations.none { it.id == next.conversationId }) {
                                conversations = runCatching { messages.listConversations() }.getOrDefault(conversations)
                            }
                            if (revision != observedRevision || state.value.busy) continue
                            val peerId = if (next.callerId.equals(userId, true)) next.calleeId else next.callerId
                            val name = conversations.firstOrNull { it.id == next.conversationId }?.peer?.displayName
                                ?: if (current?.id == next.id) state.value.peerName else "Contact"
                            mutableState.value = state.value.copy(call = next, peerName = name)
                        }
                    }
                }
                withTimeoutOrNull(if (eventsConnected) 15_000L else 5_000L) { wake.receive() }
            }
        }
    }

    fun start(conversationId: String, peerName: String, kind: String) {
        if (state.value.call != null || state.value.busy) return
        revision++
        mutableState.value = DirectCallUiState(peerName = peerName, busy = true)
        scope.launch {
            try {
                val call = repository.start(conversationId, kind)
                mutableState.value = DirectCallUiState(call, peerName)
            } catch (e: Exception) {
                mutableState.value = DirectCallUiState(peerName = peerName, error = e.message ?: "Unable to start call.")
            }
        }
    }

    fun join(enableCamera: Boolean = false) {
        val call = state.value.call ?: return
        if (state.value.busy || state.value.media != null) return
        revision++
        mutableState.value = state.value.copy(busy = true, error = null)
        scope.launch {
            try {
                val active = if (call.status == "ringing" && !call.callerId.equals(userId, true)) {
                    repository.act(call.id, "accept")
                } else {
                    call
                }
                require(active.status == "active") { "The other person has not accepted yet." }
                val mediaScope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
                val media = LiveKitCallManager(app, "", http, mediaScope) { repository.token(call.id) }
                mutableState.value = state.value.copy(call = active, busy = false, media = media)
                media.joinCall(joinMuted = false)
                if (enableCamera) {
                    val connection = media.state.first {
                        it.status == CallConnectionStatus.CONNECTED || it.status == CallConnectionStatus.ERROR
                    }
                    if (state.value.media === media && connection.status == CallConnectionStatus.CONNECTED) media.toggleCamera()
                }
            } catch (e: Exception) {
                mutableState.value = state.value.copy(busy = false, error = e.message ?: "Unable to join call.")
            }
        }
    }

    fun finish(decline: Boolean = false) {
        revision++
        val call = state.value.call ?: run { mutableState.value = DirectCallUiState(); return }
        if (state.value.busy) return
        mutableState.value = state.value.copy(busy = true, error = null)
        scope.launch {
            try {
                repository.act(call.id, if (decline) "decline" else "end")
                clearMedia()
                mutableState.value = DirectCallUiState()
            } catch (e: Exception) {
                mutableState.value = state.value.copy(busy = false, error = e.message ?: "Unable to end call.")
            }
        }
    }

    private fun clearMedia() { state.value.media?.release() }

    fun release() {
        clearMedia()
        scope.cancel()
    }
}

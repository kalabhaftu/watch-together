package com.watch.app.feature.chat

import android.content.Context
import android.content.SharedPreferences
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.LocalContext
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.launch

/** Tracks room attention and sound across tabs and while the app is in the background. */
class RoomChatSoundCoordinator(
    context: Context,
    private val roomId: String,
    private val userId: String,
    private val repository: RoomChatRepository,
    private val scope: CoroutineScope,
) {
    private val appContext = context.applicationContext
    private val sound = RoomChatSound(appContext, roomId, userId)
    private var connected = false
    private var foreground = true
    private var viewingChat = true
    private var latestSequence: Long? = null
    var unreadCount by mutableIntStateOf(0)
        private set

    fun onConnectionChanged(connected: Boolean) {
        this.connected = connected
        sound.onConnectionChanged(connected)
        if (connected) refreshBaseline()
    }

    fun onVisibilityChanged(visible: Boolean) {
        if (foreground == visible) return
        foreground = visible
        updateAttention()
    }

    fun onViewingChanged(viewing: Boolean) {
        if (viewingChat == viewing) return
        viewingChat = viewing
        updateAttention()
    }

    private fun updateAttention() {
        val reading = foreground && viewingChat
        if (reading) unreadCount = 0
        sound.onVisibilityChanged(reading)
        refreshBaseline()
    }

    fun onPreferenceChanged() {
        sound.onPreferenceChanged()
        refreshBaseline()
    }

    fun onMessagesChanged() = refreshBaseline()

    private fun refreshBaseline() {
        if (!connected) return
        val generation = sound.generation
        scope.launch {
            try {
                val page = repository.loadMessages(roomId)
                if (!connected || generation != sound.generation) return@launch
                val latest = page.messages.filter { it.roomId.equals(roomId, ignoreCase = true) }
                val highest = latest.maxOfOrNull { it.sequence } ?: 0L
                val previous = latestSequence
                latestSequence = maxOf(previous ?: 0L, highest)
                if (foreground && viewingChat) {
                    unreadCount = 0
                } else if (previous != null && highest > previous) {
                    val added = latest.count {
                        it.sequence > previous && it.deletedAt == null && !it.sender.userId.equals(userId, ignoreCase = true)
                    }
                    unreadCount = (unreadCount.toLong() + added).coerceAtMost(Int.MAX_VALUE.toLong()).toInt()
                }
                sound.onLatest(page.messages, generation)
            } catch (e: CancellationException) {
                throw e
            } catch (_: Exception) {
                // A subsequent event or reconnection can refresh the baseline.
            }
        }
    }

    fun release() {
        connected = false
        sound.release()
    }
}

@Composable
fun rememberRoomChatSoundCoordinator(
    roomId: String,
    userId: String,
    repository: RoomChatRepository,
): RoomChatSoundCoordinator {
    val context = LocalContext.current.applicationContext
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    val scope = rememberCoroutineScope()
    val coordinator = remember(context, roomId, userId, repository, scope) {
        RoomChatSoundCoordinator(context, roomId, userId, repository, scope)
    }
    DisposableEffect(coordinator, lifecycle) {
        val observer = LifecycleEventObserver { _, event ->
            when (event) {
                Lifecycle.Event.ON_START -> coordinator.onVisibilityChanged(true)
                Lifecycle.Event.ON_STOP -> coordinator.onVisibilityChanged(false)
                else -> Unit
            }
        }
        val preferences = NotificationSoundPreference.preferences(context)
        val listener = SharedPreferences.OnSharedPreferenceChangeListener { _, _ -> coordinator.onPreferenceChanged() }
        lifecycle.addObserver(observer)
        preferences.registerOnSharedPreferenceChangeListener(listener)
        onDispose {
            lifecycle.removeObserver(observer)
            preferences.unregisterOnSharedPreferenceChangeListener(listener)
            coordinator.release()
        }
    }
    return coordinator
}

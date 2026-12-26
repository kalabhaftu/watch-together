package com.watch.app.feature.chat

import android.content.Context
import android.content.SharedPreferences
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.platform.LocalContext
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.launch

/** Receives room events directly, including while Compose frames are suspended in the background. */
class RoomChatSoundCoordinator(
    context: Context,
    private val roomId: String,
    userId: String,
    private val repository: RoomChatRepository,
    private val scope: CoroutineScope,
) {
    private val appContext = context.applicationContext
    private val sound = RoomChatSound(appContext, roomId, userId)
    private var connected = false

    fun onConnectionChanged(connected: Boolean) {
        this.connected = connected
        sound.onConnectionChanged(connected)
        if (connected) refreshBaseline()
    }

    fun onVisibilityChanged(visible: Boolean) {
        sound.onVisibilityChanged(visible)
        refreshBaseline()
    }

    fun onPreferenceChanged() {
        sound.onPreferenceChanged()
        refreshBaseline()
    }

    fun onMessagesChanged() = refreshBaseline()

    private fun refreshBaseline() {
        if (!connected || !RoomChatSoundPreference.isEnabled(appContext)) return
        val generation = sound.generation
        scope.launch {
            try {
                val page = repository.loadMessages(roomId)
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
        val preferences = RoomChatSoundPreference.preferences(context)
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

package com.watch.app.feature.player

import androidx.annotation.OptIn
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import androidx.media3.common.Player
import androidx.media3.common.util.UnstableApi
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch

private data class BufferingState(val state: Int, val playWhenReady: Boolean)

private fun bufferingRevision(
    state: PlayerUiState,
    status: BufferingState,
    policy: RoomBufferingPausePolicy?,
): Int? {
    if (policy?.enabled != true || !state.userLoadedCurrentSource || state.embeddedUrl != null) return null
    val buffering = if (state.youTubeVideoId != null) state.youTubeBuffering
        else status.state == Player.STATE_BUFFERING && status.playWhenReady
    return state.snapshot?.takeIf { buffering && it.isPlaying && it.streamSessionId == null }?.revision
}

/** Reports sustained native or YouTube buffering while the room is foregrounded. */
@OptIn(UnstableApi::class)
@Composable
internal fun RoomBufferingPauseMonitor(controller: RoomPlaybackController, repository: RoomBufferingPauseRepository) {
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    LaunchedEffect(controller, repository, lifecycle) {
        lifecycle.repeatOnLifecycle(Lifecycle.State.STARTED) {
            coroutineScope {
                val player = controller.exoPlayer
                fun readPlayer() = BufferingState(player.playbackState, player.playWhenReady)
                val playerState = MutableStateFlow(readPlayer())
                val listener = object : Player.Listener {
                    override fun onEvents(player: Player, events: Player.Events) {
                        playerState.value = readPlayer()
                    }
                }
                player.addListener(listener)
                val refresh = launch {
                    while (isActive) {
                        try {
                            repository.refresh()
                        } catch (cancelled: CancellationException) {
                            throw cancelled
                        } catch (_: Exception) {
                            // Older servers and network failures leave the policy disabled.
                        }
                        delay(30_000)
                    }
                }
                var reportedRevision: Int? = null
                try {
                    combine(controller.state, playerState, repository.policy) { state, status, policy ->
                        bufferingRevision(state, status, policy)
                    }.distinctUntilChanged().collectLatest { revision ->
                        if (revision == null || revision == reportedRevision) return@collectLatest
                        delay(2_500)
                        if (bufferingRevision(controller.state.value, readPlayer(), repository.policy.value) != revision) {
                            return@collectLatest
                        }
                        reportedRevision = revision
                        try {
                            repository.report(revision)
                        } catch (cancelled: CancellationException) {
                            throw cancelled
                        } catch (_: Exception) {
                            reportedRevision = null
                        }
                    }
                } finally {
                    refresh.cancel()
                    player.removeListener(listener)
                }
            }
        }
    }
}

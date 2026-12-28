package com.watch.app.feature.player

import com.watch.app.core.contracts.PlaybackResponse
import com.watch.app.core.contracts.PlaybackSnapshot
import com.watch.app.core.network.ApiException
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.launch

/** Advances playback only for the owner and only for the revision that ended. */
internal class RoomPlaybackCompletionCoordinator(
    private val scope: CoroutineScope,
    private val completion: RoomPlaybackCompletion,
    private val snapshot: () -> PlaybackSnapshot?,
    private val accept: (PlaybackResponse) -> Unit,
    private val refresh: suspend () -> PlaybackResponse,
    private val pause: suspend () -> Unit,
    private val feedback: (String) -> Unit,
) {
    var owner = false
    private var pendingRevision: Int? = null

    fun ended(revision: Int, durationMs: Long) {
        val current = snapshot() ?: return
        if (!owner || current.revision != revision || !current.isPlaying || current.loop || current.streamSessionId != null ||
            durationMs !in 1L..604_800_000L || pendingRevision == revision) return
        pendingRevision = revision
        scope.launch {
            try {
                accept(completion.complete(revision, durationMs))
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (error: Exception) {
                if (error is ApiException && error.status in setOf(401, 403, 404)) {
                    feedback(error.message)
                    return@launch
                }
                try {
                    accept(refresh())
                    val latest = snapshot()
                    if (owner && latest?.revision == revision && latest.isPlaying && !latest.loop && latest.streamSessionId == null) {
                        pause()
                        feedback(error.message ?: "Could not advance playback.")
                    }
                } catch (cancelled: CancellationException) {
                    throw cancelled
                } catch (_: Exception) {
                    feedback("Could not confirm playback completion. Refresh the room before retrying.")
                }
            } finally {
                if (pendingRevision == revision) pendingRevision = null
            }
        }
    }
}

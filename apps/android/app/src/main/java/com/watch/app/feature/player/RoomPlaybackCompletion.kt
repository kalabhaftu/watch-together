package com.watch.app.feature.player

import com.watch.app.core.contracts.PlaybackResponse
import com.watch.app.core.network.WatchHttpClient
import kotlinx.serialization.Serializable

@Serializable
private data class PlaybackCompletionRequest(val expectedRevision: Int, val positionMs: Long)

/** Completes the current room revision using an idempotent playback request. */
internal class RoomPlaybackCompletion(private val http: WatchHttpClient, private val roomId: String) {
    suspend fun complete(revision: Int, durationMs: Long): PlaybackResponse {
        require(revision >= 0 && durationMs in 1L..604_800_000L)
        val response = http.sendPlaybackCommand("/rooms/$roomId/playback/complete", PlaybackCompletionRequest(revision, durationMs))
        require(response.playback?.roomId.equals(roomId, ignoreCase = true)) { "Unexpected playback response." }
        return response
    }
}

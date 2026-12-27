package com.watch.app.feature.rooms

import com.watch.app.core.contracts.PlaybackResponse
import com.watch.app.core.network.WatchHttpClient
import com.watch.app.feature.player.sendPlaybackCommand
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

sealed interface GuestPlaybackIntent {
    data object Play : GuestPlaybackIntent
    data object Pause : GuestPlaybackIntent
    data class Seek(val positionMs: Long) : GuestPlaybackIntent
    data class Rate(val value: Double) : GuestPlaybackIntent
}

/** Guest grants permit transport controls only. The API rechecks the grant and revision. */
class GuestPlaybackRepository(private val http: WatchHttpClient) {
    suspend fun send(roomId: String, revision: Int, intent: GuestPlaybackIntent): PlaybackResponse {
        require(revision >= 0)
        val body = buildJsonObject {
            put("expectedRevision", revision)
            when (intent) {
                GuestPlaybackIntent.Play -> put("command", "play")
                GuestPlaybackIntent.Pause -> put("command", "pause")
                is GuestPlaybackIntent.Seek -> {
                    require(intent.positionMs in 0..604_800_000L)
                    put("command", "seek")
                    put("positionMs", intent.positionMs)
                }
                is GuestPlaybackIntent.Rate -> {
                    require(intent.value.isFinite() && intent.value in 0.25..2.0)
                    put("command", "rate")
                    put("playbackRate", intent.value)
                }
            }
        }
        val response: PlaybackResponse = http.sendPlaybackCommand("/room-guest/$roomId/playback/command", body)
        require(response.playback?.roomId.equals(roomId, ignoreCase = true))
        return response
    }
}

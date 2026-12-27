package com.watch.app.feature.player

import java.time.Instant

/** Estimates server time from recent playback requests, with stream timestamps as a fallback. */
internal class PlaybackClockEstimate {
    private data class Sample(val offsetMs: Long, val roundTripMs: Long, val measuredAt: Long)

    private var samples = emptyList<Sample>()
    private var offsetMs = 0L

    fun recordRequest(serverTime: String, sentAt: Long, receivedAt: Long) {
        val serverMs = parseTime(serverTime) ?: return
        val roundTrip = receivedAt - sentAt
        if (roundTrip !in 0..30_000) return
        samples = (recentSamples(receivedAt) + Sample(serverMs - (sentAt + roundTrip / 2), roundTrip, receivedAt)).takeLast(8)
        offsetMs = bestOffset() ?: offsetMs
    }

    fun recordEvent(serverTime: String, receivedAt: Long = System.currentTimeMillis()): Long {
        val serverMs = parseTime(serverTime) ?: return offsetMs
        samples = recentSamples(receivedAt)
        offsetMs = bestOffset() ?: (serverMs - receivedAt)
        return offsetMs
    }

    private fun recentSamples(now: Long) = samples.filter { now >= it.measuredAt && now - it.measuredAt <= 60_000 }

    private fun bestOffset() = samples.asReversed().minByOrNull { it.roundTripMs }?.offsetMs

    private fun parseTime(value: String) = runCatching { Instant.parse(value).toEpochMilli() }.getOrNull()
}

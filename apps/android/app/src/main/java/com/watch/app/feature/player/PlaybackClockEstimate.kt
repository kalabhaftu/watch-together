package com.watch.app.feature.player

import java.time.Instant
import kotlin.math.abs
import kotlin.math.max

/** Estimates server time using a monotonic local clock and recent request samples. */
internal class PlaybackClockEstimate {
    private data class Sample(val offset: Long, val roundTrip: Long, val measuredAt: Long)

    private var samples = emptyList<Sample>()
    private var serverOffset = 0L

    fun nowMs(): Long = PlaybackSyncClock.nowMs()

    fun recordRequest(serverTime: String, sentAt: Long, receivedAt: Long): Long {
        val serverMs = parseTime(serverTime) ?: return serverOffset
        val roundTrip = receivedAt - sentAt
        if (roundTrip !in 0L..30_000L) return serverOffset
        val offset = serverMs - (sentAt + roundTrip / 2)
        val recent = recentSamples(receivedAt)
        val best = bestSample(recent)
        val stepped = best != null && abs(offset - best.offset) > max(2_000L, (roundTrip + best.roundTrip) / 2 + 250)
        samples = ((if (stepped) emptyList() else recent) + Sample(offset, roundTrip, receivedAt)).takeLast(8)
        serverOffset = bestSample(samples)?.offset ?: offset
        return serverOffset
    }

    fun recordEvent(serverTime: String, receivedAt: Long = nowMs()): Long {
        val serverMs = parseTime(serverTime) ?: return serverOffset
        samples = recentSamples(receivedAt)
        serverOffset = bestSample(samples)?.offset ?: (serverMs - receivedAt)
        return serverOffset
    }

    private fun recentSamples(now: Long) = samples.filter { now >= it.measuredAt && now - it.measuredAt <= 60_000 }
    private fun bestSample(values: List<Sample>) = values.asReversed().minByOrNull { it.roundTrip }
    private fun parseTime(value: String) = runCatching { Instant.parse(value).toEpochMilli() }.getOrNull()
}

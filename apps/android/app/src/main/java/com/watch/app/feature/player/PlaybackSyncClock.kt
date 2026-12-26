package com.watch.app.feature.player

import com.watch.app.core.contracts.PlaybackSnapshot
import java.time.Instant
import kotlin.math.max

object PlaybackSyncClock {
    fun parseServerOffsetMs(serverTimeIso: String, localNowMs: Long = System.currentTimeMillis()): Long {
        val serverMs = runCatching { Instant.parse(serverTimeIso).toEpochMilli() }.getOrNull() ?: return 0L
        return serverMs - localNowMs
    }

    fun expectedPositionMs(
        snapshot: PlaybackSnapshot,
        serverOffsetMs: Long,
        localNowMs: Long = System.currentTimeMillis(),
    ): Long {
        val base = snapshot.positionMs.coerceAtLeast(0L)
        if (!snapshot.isPlaying) return base
        val updatedAtMs = runCatching { Instant.parse(snapshot.updatedAt).toEpochMilli() }.getOrNull() ?: return base
        val elapsedMs = max(0L, localNowMs + serverOffsetMs - updatedAtMs)
        return base + (elapsedMs * snapshot.playbackRate).toLong()
    }
}

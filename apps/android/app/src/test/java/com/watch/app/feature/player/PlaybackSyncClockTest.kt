package com.watch.app.feature.player

import com.watch.app.core.contracts.PlaybackSnapshot
import com.watch.app.core.contracts.PlaybackSource
import org.junit.Assert.assertEquals
import org.junit.Test

class PlaybackSyncClockTest {
    private val snapshot = PlaybackSnapshot(
        roomId = "room", revision = 2, source = PlaybackSource("url"), title = "Video",
        positionMs = 5_000, isPlaying = true, playbackRate = 1.5,
        updatedAt = "2026-01-01T00:00:00Z",
    )
    private val updatedAt = 1_767_225_600_000L

    @Test fun estimatesOffsetAndPlayingPosition() {
        assertEquals(2_000L, PlaybackSyncClock.parseServerOffsetMs(snapshot.updatedAt, updatedAt - 2_000))
        assertEquals(8_000L, PlaybackSyncClock.expectedPositionMs(snapshot, 1_000, updatedAt + 1_000))
    }

    @Test fun pausedFutureAndInvalidTimesDoNotAdvance() {
        assertEquals(5_000L, PlaybackSyncClock.expectedPositionMs(snapshot.copy(isPlaying = false), 0, updatedAt + 9_000))
        assertEquals(5_000L, PlaybackSyncClock.expectedPositionMs(snapshot, 0, updatedAt - 1_000))
        assertEquals(5_000L, PlaybackSyncClock.expectedPositionMs(snapshot.copy(updatedAt = "invalid"), 0, updatedAt))
        assertEquals(0L, PlaybackSyncClock.parseServerOffsetMs("invalid", updatedAt))
        assertEquals(0L, PlaybackSyncClock.expectedPositionMs(snapshot.copy(positionMs = -1, isPlaying = false), 0, updatedAt))
    }
}

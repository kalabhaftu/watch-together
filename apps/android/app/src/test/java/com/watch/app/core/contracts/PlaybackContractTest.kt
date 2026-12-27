package com.watch.app.core.contracts

import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Test

class PlaybackContractTest {
    @Test fun decodesSharedPlaybackFieldsAndDefaults() {
        val response = Json.decodeFromString<PlaybackResponse>(
            """{"serverTime":"2026-01-01T00:00:00Z","playback":{"roomId":"room","revision":3,"source":{"kind":"url","url":"https://example.com/video"},"title":"Video","positionMs":1200,"isPlaying":false,"updatedAt":"2026-01-01T00:00:00Z"}}""",
        )
        val playback = requireNotNull(response.playback)
        assertEquals(3, playback.revision)
        assertEquals(1_200L, playback.positionMs)
        assertEquals("https://example.com/video", playback.source.url)
        assertEquals(1.0, playback.playbackRate, 0.0)
        assertFalse(playback.loop)
    }
}

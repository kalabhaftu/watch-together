package com.watch.app.feature.player

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Test

class SubtitleParserTest {
    @Test fun parsesSrtAndRemovesMarkup() {
        val cues = SubtitleParser.parseToCues("captions.SRT", "\uFEFF1\r\n00:00:01,250 --> 00:00:02,500\r\n<i>Hello</i>\r\nworld\r\n")
        assertEquals(listOf(SubtitleCue(1_250, 2_500, "Hello\nworld")), cues)
        assertNull(SubtitleParser.activeTextAt(cues, 1_249))
        assertEquals("Hello\nworld", SubtitleParser.activeTextAt(cues, 1_250))
        assertNull(SubtitleParser.activeTextAt(cues, 2_501))
    }

    @Test fun parsesVttSettingsAndSkipsNotes() {
        val cues = SubtitleParser.parseToCues("track.vtt", "WEBVTT\n\nNOTE ignored\n\n00:01.000 --> 00:02.000 align:start\nText")
        assertEquals(listOf(SubtitleCue(1_000, 2_000, "Text")), cues)
    }

    @Test fun rejectsInvalidFilesAndSkipsReversedCues() {
        assertThrows(IllegalArgumentException::class.java) { SubtitleParser.parseToCues("track.txt", "text") }
        assertThrows(IllegalArgumentException::class.java) { SubtitleParser.parseToCues("track.vtt", "00:01 --> 00:02\nText") }
        assertThrows(IllegalArgumentException::class.java) { SubtitleParser.parseToCues("track.srt", "00:00:03,000 --> 00:00:01,000\nText") }
    }
}

package com.watch.app.feature.player

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class TouchSeekPolicyTest {
    @Test
    fun boundsSeeksToTheVideo() {
        assertEquals(10_000L, touchSeekTarget(5_000, 10_000, 5_000))
        assertEquals(0L, touchSeekTarget(2_000, 10_000, -5_000))
        assertEquals(10_000L, touchSeekTarget(9_000, 10_000, 30_000))
        assertNull(touchSeekTarget(0, 10_000, -5_000))
        assertNull(touchSeekTarget(1_000, 0, 5_000))
        assertNull(touchSeekTarget(11_000, 10_000, 5_000))
    }

    @Test
    fun scalesSwipesWithinTheSupportedRange() {
        assertEquals(5_000L, swipeSeekOffset(40f, 1_000f))
        assertEquals(-15_000L, swipeSeekOffset(-250f, 1_000f))
        assertEquals(30_000L, swipeSeekOffset(900f, 1_000f))
        assertEquals(0L, swipeSeekOffset(10f, 0f))
        assertEquals(0L, swipeSeekOffset(0f, 100f))
        assertEquals("2:05", touchSeekClock(125_000))
    }
}

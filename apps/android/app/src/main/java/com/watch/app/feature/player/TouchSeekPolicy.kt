package com.watch.app.feature.player

import kotlin.math.abs
import kotlin.math.roundToInt

/** Limits touch seeks to the current, finite video duration. */
internal fun touchSeekTarget(positionMs: Long, durationMs: Long, offsetMs: Long): Long? {
    if (durationMs <= 0 || positionMs !in 0..durationMs) return null
    val target = if (offsetMs >= 0) {
        positionMs + minOf(offsetMs, durationMs - positionMs)
    } else {
        positionMs - minOf(if (offsetMs == Long.MIN_VALUE) Long.MAX_VALUE else -offsetMs, positionMs)
    }
    return target.takeIf { it != positionMs }
}

internal fun swipeSeekOffset(distance: Float, width: Float): Long {
    if (distance == 0f || width <= 0f || !distance.isFinite() || !width.isFinite()) return 0L
    val seconds = (abs(distance) / width * 60).roundToInt().coerceIn(5, 30)
    return seconds * 1_000L * if (distance < 0) -1 else 1
}

internal fun touchSeekClock(positionMs: Long): String {
    val seconds = positionMs.coerceAtLeast(0) / 1_000
    return "${seconds / 60}:${(seconds % 60).toString().padStart(2, '0')}"
}

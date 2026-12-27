package com.watch.app.feature.catalog

import androidx.compose.ui.geometry.Offset
import kotlin.math.PI
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.sin

internal const val TABLE_WIDTH = 1000f
internal const val TABLE_HEIGHT = 600f

internal fun tableAimDirection(origin: Offset, point: Offset): Float? {
    val delta = point - origin
    if (delta.getDistance() <= 2f) return null
    return ((atan2(delta.y, delta.x) * 180f / PI.toFloat() + 360f) % 360f)
}

internal fun tableAimEndpoint(origin: Offset, degrees: Float, tennis: Boolean): Offset {
    val radians = degrees * PI.toFloat() / 180f
    val dx = cos(radians)
    val dy = sin(radians)
    fun edge(position: Float, delta: Float, maximum: Float): Float = when {
        delta > 0.0001f -> (maximum - position) / delta
        delta < -0.0001f -> -position / delta
        else -> Float.POSITIVE_INFINITY
    }
    val distance = minOf(if (tennis) 1200f else 250f, edge(origin.x, dx, TABLE_WIDTH), edge(origin.y, dy, TABLE_HEIGHT))
        .coerceAtLeast(0f)
    return Offset((origin.x + dx * distance).coerceIn(0f, TABLE_WIDTH),
        (origin.y + dy * distance).coerceIn(0f, TABLE_HEIGHT))
}

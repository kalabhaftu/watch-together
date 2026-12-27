package com.watch.app.feature.catalog

import androidx.compose.ui.geometry.Offset
import kotlin.math.max
import kotlin.math.min

internal fun strokeHitsPoint(stroke: kotlinx.serialization.json.JsonObject, point: Offset, radius: Float): Boolean {
    val points = stroke.objects("points").map { it.point() }
    val limit = radius + (stroke.number("width") ?: 5f) / 2f
    for (index in points.indices) {
        val a = points[index]
        val b = points.getOrElse(index + 1) { a }
        val dx = b.x - a.x
        val dy = b.y - a.y
        val lengthSquared = dx * dx + dy * dy
        val t = if (lengthSquared == 0f) 0f else
            max(0f, min(1f, ((point.x - a.x) * dx + (point.y - a.y) * dy) / lengthSquared))
        val x = point.x - a.x - t * dx
        val y = point.y - a.y - t * dy
        if (x * x + y * y <= limit * limit) return true
    }
    return false
}

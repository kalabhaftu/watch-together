package com.watch.app.feature.rooms

import androidx.compose.ui.graphics.Color
import kotlin.math.pow
import kotlin.math.roundToInt

private fun luminance(red: Int, green: Int, blue: Int): Double {
    fun linear(channel: Int): Double {
        val value = channel / 255.0
        return if (value <= 0.04045) value / 12.92 else ((value + 0.055) / 1.055).pow(2.4)
    }
    return 0.2126 * linear(red) + 0.7152 * linear(green) + 0.0722 * linear(blue)
}

/** Lighten the selected color until it is readable on the dark room surface. */
fun readableRoomTitleColor(value: String?): Color? {
    val hex = normalizeTitleColor(value) ?: return null
    val original = listOf(1, 3, 5).map { hex.substring(it, it + 2).toInt(16) }
    val background = luminance(26, 26, 26)
    for (step in 0..100) {
        val (red, green, blue) = original.map { (it + (255 - it) * step / 100.0).roundToInt() }
        if ((luminance(red, green, blue) + 0.05) / (background + 0.05) >= 4.5) {
            return Color(red, green, blue)
        }
    }
    return Color.White
}

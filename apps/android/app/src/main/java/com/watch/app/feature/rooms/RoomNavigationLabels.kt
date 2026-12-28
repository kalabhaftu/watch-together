package com.watch.app.feature.rooms

import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp

internal enum class RoomNavigationLabels { FULL, SHORT, ICONS }

/** Measures labels using the current font scale before choosing a layout. */
@Composable
internal fun roomNavigationLabels(
    available: Dp,
    labels: List<Pair<String, String>>,
    trailingWidth: Dp = 0.dp,
): RoomNavigationLabels {
    val measurer = rememberTextMeasurer()
    val density = LocalDensity.current
    val style = MaterialTheme.typography.labelLarge
    fun required(names: List<String>): Dp {
        val textWidth = names.fold(0.dp) { total, name ->
            val pixels = measurer.measure(AnnotatedString(name), style = style, maxLines = 1).size.width
            total + with(density) { pixels.toDp() }
        }
        val itemWidth = 20.dp + 4.dp + 12.dp
        val gaps = (labels.size - 1 + if (trailingWidth > 0.dp) 1 else 0).coerceAtLeast(0)
        return textWidth + itemWidth * labels.size + 4.dp * gaps + trailingWidth
    }
    return when {
        required(labels.map { it.first }) <= available -> RoomNavigationLabels.FULL
        required(labels.map { it.second }) <= available -> RoomNavigationLabels.SHORT
        else -> RoomNavigationLabels.ICONS
    }
}

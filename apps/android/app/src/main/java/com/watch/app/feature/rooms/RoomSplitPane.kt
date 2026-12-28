package com.watch.app.feature.rooms

import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.ProgressBarRangeInfo
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.progressBarRangeInfo
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.setProgress
import androidx.compose.ui.unit.dp
import com.watch.app.core.design.WatchTokens

/** Adjustable stage and conversation columns for expanded windows. */
@Composable
internal fun RoomSplitPane(
    modifier: Modifier = Modifier,
    stage: @Composable (Modifier) -> Unit,
    conversation: @Composable (Modifier) -> Unit,
) {
    var fraction by rememberSaveable { mutableFloatStateOf(1f / 2.45f) }
    val density = LocalDensity.current
    BoxWithConstraints(modifier) {
        val paneWidth = maxWidth
        val handleWidth = 32.dp
        val minWidth = 280.dp
        val maxPanelWidth = (paneWidth - handleWidth - 320.dp).coerceIn(minWidth, 600.dp)
        val minFraction = minWidth / paneWidth
        val maxFraction = maxPanelWidth / paneWidth
        val panelWidth = (paneWidth * fraction).coerceIn(minWidth, maxPanelWidth)
        Row(Modifier.fillMaxSize()) {
            stage(Modifier.weight(1f).fillMaxHeight())
            Box(
                Modifier.width(handleWidth).fillMaxHeight()
                    .semantics {
                        contentDescription = "Resize conversation panel"
                        progressBarRangeInfo = ProgressBarRangeInfo(fraction.coerceIn(minFraction, maxFraction), minFraction..maxFraction)
                        setProgress { value -> fraction = value.coerceIn(minFraction, maxFraction); true }
                    }
                    .pointerInput(paneWidth, minFraction, maxFraction) {
                        detectHorizontalDragGestures { change, drag ->
                            change.consume()
                            val widthPx = with(density) { paneWidth.toPx() }
                            if (widthPx > 0) fraction = (fraction - drag / widthPx).coerceIn(minFraction, maxFraction)
                        }
                    },
                contentAlignment = Alignment.Center,
            ) {
                Box(Modifier.width(3.dp).fillMaxHeight(0.12f).background(WatchTokens.colorBorder, RoundedCornerShape(3.dp)))
            }
            conversation(Modifier.width(panelWidth).fillMaxHeight())
        }
    }
}

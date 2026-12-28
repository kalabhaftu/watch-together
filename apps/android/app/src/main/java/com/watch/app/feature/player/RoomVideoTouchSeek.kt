package com.watch.app.feature.player

import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.delay
import kotlin.math.abs

private data class SideTap(val side: Int, val time: Long)

/** Touch gestures commit through the room command, leaving vertical scrolling unconsumed. */
@Composable
internal fun RoomVideoTouchSeek(
    sourceKey: Any,
    enabled: Boolean,
    position: () -> Long,
    duration: () -> Long,
    onSeek: (Long) -> Unit,
) {
    val currentPosition by rememberUpdatedState(position)
    val currentDuration by rememberUpdatedState(duration)
    val seek by rememberUpdatedState(onSeek)
    var feedback by remember(sourceKey) { mutableStateOf<String?>(null) }
    var feedbackRevision by remember(sourceKey) { mutableLongStateOf(0L) }
    LaunchedEffect(feedbackRevision) {
        if (feedback != null) {
            delay(1_200)
            feedback = null
        }
    }
    Box(
        Modifier.fillMaxSize().pointerInput(sourceKey, enabled) {
            if (!enabled) return@pointerInput
            var lastTap: SideTap? = null
            val swipeSlop = 40.dp.toPx()
            val tapSlop = 12.dp.toPx()
            fun commit(offset: Long) {
                val target = touchSeekTarget(currentPosition(), currentDuration(), offset) ?: return
                seek(target)
                feedback = "Seek to ${touchSeekClock(target)}"
                feedbackRevision++
            }
            awaitEachGesture {
                val down = awaitFirstDown(requireUnconsumed = false)
                var horizontal = false
                while (true) {
                    val event = awaitPointerEvent()
                    if (event.changes.count { it.pressed } > 1) {
                        lastTap = null
                        break
                    }
                    val change = event.changes.firstOrNull { it.id == down.id } ?: break
                    if (change.isConsumed && !horizontal) {
                        lastTap = null
                        break
                    }
                    val delta = change.position - down.position
                    val dx = abs(delta.x)
                    val dy = abs(delta.y)
                    val elapsed = change.uptimeMillis - down.uptimeMillis
                    if (!horizontal && dy > tapSlop && dy > dx) {
                        lastTap = null
                        break
                    }
                    if (!horizontal && dx >= swipeSlop && dx > dy * 1.5f && elapsed < 1_500) {
                        horizontal = true
                        lastTap = null
                    }
                    if (horizontal) change.consume()
                    if (!change.pressed) {
                        if (horizontal && dx >= swipeSlop && dx > dy * 1.5f && elapsed < 1_500) {
                            commit(swipeSeekOffset(delta.x, size.width.toFloat()))
                        } else if (dx <= tapSlop && dy <= tapSlop && elapsed <= 250 && size.width > 0) {
                            val fraction = change.position.x / size.width
                            val side = when {
                                fraction < 0.4f -> -1
                                fraction > 0.6f -> 1
                                else -> 0
                            }
                            val previous = lastTap
                            if (side != 0 && previous?.side == side &&
                                change.uptimeMillis - previous.time <= 300) {
                                lastTap = null
                                commit(side * 5_000L)
                            } else {
                                lastTap = if (side == 0) null else SideTap(side, change.uptimeMillis)
                            }
                        } else lastTap = null
                        break
                    }
                }
            }
        },
        contentAlignment = Alignment.BottomCenter,
    ) {
        feedback?.let {
            Text(
                it,
                Modifier.padding(12.dp).background(Color.Black.copy(alpha = 0.82f), RoundedCornerShape(8.dp))
                    .padding(horizontal = 12.dp, vertical = 8.dp),
                color = Color.White,
                style = MaterialTheme.typography.bodySmall,
            )
        }
    }
}

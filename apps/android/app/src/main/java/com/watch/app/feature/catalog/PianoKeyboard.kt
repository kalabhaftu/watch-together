package com.watch.app.feature.catalog

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.PointerId
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.zIndex

private data class PianoKey(val pitch: Int, val left: Float, val width: Float, val black: Boolean)
private val noteNames = listOf("C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B")
private fun blackKey(pitch: Int) = pitch % 12 in setOf(1, 3, 6, 8, 10)
private fun noteName(pitch: Int) = "${noteNames[pitch % 12]}${pitch / 12 - 1}"

@Composable
internal fun PianoKeyboard(
    first: Int, last: Int, enabled: Boolean, recentPitch: Int?,
    keyLabels: Map<Int, String>, onNote: (Int) -> Unit,
) {
    val keys = remember(first, last) {
        var whites = 0
        (first..last).map { pitch ->
            if (blackKey(pitch)) PianoKey(pitch, whites - .32f, .64f, true)
            else PianoKey(pitch, whites++.toFloat(), 1f, false)
        }
    }
    val whiteCount = keys.count { !it.black }
    var pressed by remember(first, last) { mutableStateOf<Set<Int>>(emptySet()) }
    val latestNote by rememberUpdatedState(onNote)
    BoxWithConstraints(
        Modifier.fillMaxWidth().height(160.dp).background(Color(0xFF873647))
            .padding(top = 4.dp).pointerInput(first, last, enabled) {
                if (!enabled) return@pointerInput
                val pointers = mutableMapOf<PointerId, Int>()
                fun hit(x: Float, y: Float): Int? {
                    if (x < 0 || y < 0 || x >= size.width || y >= size.height) return null
                    val unit = x / size.width * whiteCount
                    return (if (y < size.height * .62f) keys.firstOrNull { it.black && unit >= it.left && unit < it.left + it.width } else null)?.pitch
                        ?: keys.firstOrNull { !it.black && unit >= it.left && unit < it.left + 1f }?.pitch
                }
                try {
                    awaitPointerEventScope {
                        while (true) {
                            val event = awaitPointerEvent()
                            event.changes.forEach { change ->
                                val pitch = if (change.pressed) hit(change.position.x, change.position.y) else null
                                if (pitch == null) pointers.remove(change.id)
                                else {
                                    if (pointers[change.id] != pitch) latestNote(pitch)
                                    pointers[change.id] = pitch
                                    change.consume()
                                }
                            }
                            pressed = pointers.values.toSet()
                        }
                    }
                } finally { pressed = emptySet() }
            },
    ) {
        val unit = maxWidth / whiteCount
        keys.forEach { key ->
            val active = key.pitch in pressed || key.pitch == recentPitch
            val brush = when {
                active -> Brush.verticalGradient(listOf(Color(0xFF62C79B), Color(0xFF419F78)))
                key.black -> Brush.verticalGradient(listOf(Color(0xFF393939), Color(0xFF111111)))
                else -> Brush.verticalGradient(listOf(Color(0xFFDDDDDD), Color.White, Color(0xFFEEEEEE)))
            }
            Box(
                Modifier.offset(x = unit * key.left).width(unit * key.width)
                    .fillMaxHeight(if (key.black) .62f else 1f).zIndex(if (key.black) 1f else 0f)
                    .background(brush).border(.5.dp, if (key.black) Color(0xFF080808) else Color(0xFF999999))
                    .semantics {
                        contentDescription = noteName(key.pitch)
                        role = Role.Button
                        if (enabled) onClick { latestNote(key.pitch); true }
                    },
                contentAlignment = Alignment.BottomCenter,
            ) {
                Column(horizontalAlignment = Alignment.CenterHorizontally, modifier = Modifier.padding(bottom = 8.dp)) {
                    if (!key.black && key.pitch % 12 == 0 && unit >= 20.dp) {
                        Text(noteName(key.pitch), color = Color(0xFF333333), fontSize = 10.sp, fontWeight = FontWeight.Medium)
                    }
                    keyLabels[key.pitch]?.let { label ->
                        Text(label, color = if (key.black) Color.White else Color(0xFF333333),
                            fontSize = 10.sp, fontWeight = FontWeight.Bold, maxLines = 1)
                    }
                }
            }
        }
    }
}

package com.watch.app.feature.catalog

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Slider
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.IntSize
import com.watch.app.core.design.WatchTextField
import com.watch.app.core.design.WatchSecondaryButton
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonArray
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import java.util.UUID

private fun normalizedPoint(point: Offset, size: IntSize): Offset = Offset(
    (point.x / size.width.coerceAtLeast(1) * 1000f).coerceIn(0f, 1000f),
    (point.y / size.height.coerceAtLeast(1) * 600f).coerceIn(0f, 600f),
)

@Composable
internal fun ActivityDrawing(
    state: JsonObject,
    disabled: Boolean,
    canClear: Boolean,
    canUndo: Boolean,
    command: (JsonObject) -> Unit,
) {
    val colors = listOf("#e44747", "#397ce8", "#24985b", "#171717", "#aa51dc")
    var ink by remember { mutableStateOf(colors.first()) }
    var colorInput by remember { mutableStateOf(colors.first()) }
    var brushWidth by remember { mutableStateOf(5f) }
    var eraser by remember { mutableStateOf(false) }
    var draft by remember { mutableStateOf<List<Offset>>(emptyList()) }
    var erased by remember { mutableStateOf<Set<String>>(emptySet()) }
    val latestCommand by rememberUpdatedState(command)
    val latestInk by rememberUpdatedState(ink)
    val latestWidth by rememberUpdatedState(brushWidth)
    val latestEraser by rememberUpdatedState(eraser)
    val latestState by rememberUpdatedState(state)
    Column {
        Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            FilterChip(selected = !eraser, onClick = { eraser = false }, label = { Text("Brush") })
            FilterChip(selected = eraser, onClick = { eraser = true }, label = { Text("Stroke eraser") })
            colors.forEach { color ->
                FilterChip(selected = !eraser && ink == color, onClick = { ink = color; colorInput = color; eraser = false },
                    label = { Text(color) })
            }
        }
        WatchTextField(colorInput, { value ->
            colorInput = value.take(7)
            if (colorInput.matches(Regex("#[0-9a-fA-F]{6}"))) ink = colorInput
        }, "Ink color")
        Text("Brush size ${brushWidth.toInt()}")
        Slider(brushWidth, { brushWidth = it }, valueRange = 1f..24f, enabled = !disabled)
    }
    Canvas(
        Modifier.fillMaxWidth().aspectRatio(5f / 3f).pointerInput(disabled) {
            if (disabled) return@pointerInput
            awaitEachGesture {
                val down = awaitFirstDown()
                down.consume()
                val strokeColor = latestInk
                val strokeWidth = latestWidth
                val eraseGesture = latestEraser
                val hitIds = linkedSetOf<String>()
                fun hit(point: Offset) {
                    latestState.objects("strokes").forEach { stroke ->
                        val id = stroke.text("id")
                        if (id != null && strokeHitsPoint(stroke, point, maxOf(8f, strokeWidth * 2f))) hitIds.add(id)
                    }
                    if (erased != hitIds) erased = hitIds.toSet()
                }
                val first = normalizedPoint(down.position, size)
                if (eraseGesture) hit(first) else draft = listOf(first)
                try {
                    var pressed = true
                    while (pressed) {
                        val event = awaitPointerEvent()
                        val change = event.changes.firstOrNull { it.id == down.id } ?: break
                        val point = normalizedPoint(change.position, size)
                        if (eraseGesture) {
                            hit(point)
                        } else if (draft.lastOrNull() != point) {
                            if (draft.size >= 128) draft = draft.filterIndexed { index, _ -> index % 2 == 0 || index == 127 }
                            draft = draft + point
                        }
                        pressed = change.pressed
                        change.consume()
                    }
                    if (eraseGesture && hitIds.isNotEmpty()) {
                        latestCommand(activityCommand("erase-strokes") {
                            put("strokeIds", buildJsonArray { hitIds.forEach { add(JsonPrimitive(it)) } })
                        })
                    } else if (!eraseGesture && draft.isNotEmpty()) {
                        val points = draft
                        latestCommand(activityCommand("stroke") {
                            put("stroke", buildJsonObject {
                                put("id", UUID.randomUUID().toString()); put("color", strokeColor); put("width", strokeWidth)
                                put("points", buildJsonArray {
                                    points.forEach { p -> add(buildJsonObject { put("x", p.x); put("y", p.y) }) }
                                })
                            })
                        })
                    }
                } finally { draft = emptyList(); erased = emptySet() }
            }
        },
    ) {
        drawRect(Color(0xFFF4F4F4))
        fun drawStroke(points: List<Offset>, color: Color, width: Float) {
            if (points.isEmpty()) return
            fun scaled(p: Offset) = Offset(p.x / 1000f * size.width, p.y / 600f * size.height)
            if (points.size == 1) { drawCircle(color, width / 2, scaled(points.first())); return }
            val path = Path().apply {
                val first = scaled(points.first()); moveTo(first.x, first.y)
                points.drop(1).forEach { val p = scaled(it); lineTo(p.x, p.y) }
            }
            drawPath(path, color, style = Stroke(width, cap = StrokeCap.Round, join = StrokeJoin.Round))
        }
        state.objects("strokes").filterNot { it.text("id")?.let { id -> id in erased } == true }.forEach { stroke ->
            val color = runCatching { Color(android.graphics.Color.parseColor(stroke.text("color"))) }.getOrDefault(Color.Black)
            drawStroke(stroke.objects("points").map { it.point() }, color, (stroke.number("width") ?: 5f) * size.width / 1000f)
        }
        val color = runCatching { Color(android.graphics.Color.parseColor(ink)) }.getOrDefault(Color.Black)
        drawStroke(draft, color, brushWidth * size.width / 1000f)
    }
    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        WatchSecondaryButton("Undo", { command(activityCommand("undo")) }, enabled = canUndo)
        WatchSecondaryButton("Clear", { command(activityCommand("clear")) }, enabled = canClear)
    }
}

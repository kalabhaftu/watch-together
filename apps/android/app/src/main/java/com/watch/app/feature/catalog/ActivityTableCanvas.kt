package com.watch.app.feature.catalog

import android.graphics.Paint
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import kotlinx.serialization.json.JsonObject

@Composable
internal fun ActivityTableCanvas(
    kind: String,
    state: JsonObject,
    pieces: List<JsonObject>,
    origin: Offset?,
    aim: Offset?,
    canAim: Boolean,
    onAim: (Offset) -> Unit,
) {
    val updateAim by rememberUpdatedState(onAim)
    Canvas(
        Modifier.fillMaxWidth().aspectRatio(TABLE_WIDTH / TABLE_HEIGHT)
            .semantics { contentDescription = "Game table and current aim" }
            .pointerInput(canAim) {
                if (!canAim) return@pointerInput
                fun aimAt(position: Offset) {
                    if (size.width > 0 && size.height > 0) updateAim(Offset(
                        (position.x / size.width * TABLE_WIDTH).coerceIn(0f, TABLE_WIDTH),
                        (position.y / size.height * TABLE_HEIGHT).coerceIn(0f, TABLE_HEIGHT),
                    ))
                }
                awaitEachGesture {
                    val down = awaitFirstDown(requireUnconsumed = false)
                    aimAt(down.position)
                    do {
                        val event = awaitPointerEvent()
                        val change = event.changes.firstOrNull { it.id == down.id } ?: break
                        if (!change.pressed || change.isConsumed) break
                        aimAt(change.position)
                        change.consume()
                    } while (true)
                }
            },
    ) {
        scale(size.width / TABLE_WIDTH, size.height / TABLE_HEIGHT, pivot = Offset.Zero) {
            val pool = kind == "pool"
            val tennis = kind == "table-tennis"
            val golf = kind == "mini-golf"
            val shuffle = kind == "shuffleboard"
            val corn = kind == "cornhole"
            val frame = if (pool) Color(0xFF68462D) else if (shuffle || corn) Color(0xFF9B653B) else Color(0xFF263E35)
            val surface = when {
                pool -> Color(0xFF197448)
                tennis -> Color(0xFF246394)
                golf -> Color(0xFF398354)
                else -> Color(0xFFBA8956)
            }
            drawRoundRect(frame, size = Size(TABLE_WIDTH, TABLE_HEIGHT), cornerRadius = CornerRadius(22f))
            drawRoundRect(surface, Offset(12f, 12f), Size(976f, 576f), CornerRadius(14f))
            if (pool) listOf(Offset(12f, 12f), Offset(500f, 12f), Offset(988f, 12f),
                Offset(12f, 588f), Offset(500f, 588f), Offset(988f, 588f)).forEach {
                drawCircle(Color(0xFF161B19), 20f, it)
            }
            if (tennis) {
                val line = Color(0xFFD5EAFA)
                drawRect(line, Offset(27f, 27f), Size(946f, 546f), style = Stroke(4f))
                drawLine(line, Offset(500f, 12f), Offset(500f, 588f), 4f)
                drawLine(line, Offset(27f, 300f), Offset(973f, 300f), 4f)
                drawLine(Color(0xFF152B3C), Offset(500f, 12f), Offset(500f, 588f), 11f,
                    pathEffect = PathEffect.dashPathEffect(floatArrayOf(4f, 5f)))
            }
            if (shuffle) listOf(700f, 800f, 900f).forEach { x ->
                drawLine(Color(0xFFF2D5A1), Offset(x, 20f), Offset(x, 580f), 3f)
            }
            state.objects("obstacles").forEach { wall ->
                val top = wall.point()
                val bounds = Size(wall.number("width") ?: 0f, wall.number("height") ?: 0f)
                drawRoundRect(if (golf) Color(0xFF846342) else Color(0xFFD4A86F), top, bounds, CornerRadius(8f))
                drawRoundRect(Color(0xFF684523), top, bounds, CornerRadius(8f), style = Stroke(4f))
            }
            if (!tennis && !shuffle) (state["goal"] as? JsonObject)?.let {
                drawCircle(Color(0xFF1D2523), if (corn) 27f else 19f, it.point())
                drawCircle(Color(0xFFD9E5C7), if (corn) 27f else 19f, it.point(), style = Stroke(3f))
            }
            if (canAim && origin != null && aim != null) {
                drawLine(Color.White, origin, aim, 3f, pathEffect = PathEffect.dashPathEffect(floatArrayOf(9f, 7f)))
                drawCircle(Color.White, 8f, aim, style = Stroke(3f))
            }
            val numberPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = android.graphics.Color.BLACK
                textSize = 9f
                textAlign = Paint.Align.CENTER
            }
            pieces.forEach { piece ->
                val point = piece.point()
                val color = runCatching { Color(android.graphics.Color.parseColor(piece.text("color"))) }.getOrDefault(Color.White)
                drawCircle(Color.Black.copy(alpha = 0.3f), 13f, point + Offset(2f, 3f))
                drawCircle(if (piece.text("kind") == "stripe") Color.White else color, 12f, point)
                drawCircle(Color(0xFF26302B), 12f, point, style = Stroke(1.5f))
                if (piece.text("kind") == "stripe") drawRect(color, point - Offset(10f, 5f), Size(20f, 10f))
                val id = piece.text("id").orEmpty()
                if (id.startsWith("ball-")) {
                    drawCircle(Color.White, 6f, point)
                    drawContext.canvas.nativeCanvas.drawText(id.removePrefix("ball-"), point.x, point.y + 3f, numberPaint)
                }
            }
        }
    }
}

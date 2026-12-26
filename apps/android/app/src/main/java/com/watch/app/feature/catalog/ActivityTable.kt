package com.watch.app.feature.catalog

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material3.Slider
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.unit.dp
import com.watch.app.core.design.WatchSecondaryButton
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

internal fun JsonObject.point(): Offset = Offset(number("x") ?: 0f, number("y") ?: 0f)

@Composable
internal fun ActivityTable(session: PlayActivitySession, state: JsonObject, disabled: Boolean, command: (JsonObject) -> Unit) {
    val width = state.number("width")?.coerceAtLeast(1f) ?: 1000f
    val height = state.number("height")?.coerceAtLeast(1f) ?: 600f
    var power by remember(session.id) { mutableStateOf(70f) }
    val canMove = !disabled && state.text("turnId") == session.viewerId
    val pieces = state.objects("pieces")
    Text("Turn · ${session.players.find { it.id == state.text("turnId") }?.name ?: "Waiting"}")
    Canvas(
        Modifier.fillMaxWidth().aspectRatio(width / height).pointerInput(state, canMove) {
            if (canMove) detectTapGestures { tap ->
                val piece = pieces.find { it.text("id") == session.viewerId }
                    ?: pieces.find { it.text("kind") in setOf("cue", "ball", "launch") }
                if (piece != null) {
                    val from = piece.point()
                    val to = Offset((tap.x / size.width * width).coerceIn(0f, width), (tap.y / size.height * height).coerceIn(0f, height))
                    command(activityCommand("shot") {
                        put("from", buildJsonObject { put("x", from.x); put("y", from.y) })
                        put("to", buildJsonObject { put("x", to.x); put("y", to.y) })
                        put("power", power.toInt().coerceIn(1, 100))
                    })
                }
            }
        },
    ) {
        scale(size.width / width, size.height / height, pivot = Offset.Zero) {
            drawRect(Color(0xFF254C42), size = Size(width, height))
            val walls = state.objects("obstacles")
            walls.forEach { wall ->
                drawRect(Color(0xFF796347), wall.point(), Size(wall.number("width") ?: 0f, wall.number("height") ?: 0f))
            }
            (state["goal"] as? JsonObject)?.let { drawCircle(Color(0xFF202020), 18f, it.point()) }
            state.objects("checkpoints").forEach { drawCircle(Color(0xFFF2D278), 12f, it.point()) }
            pieces.forEach { piece ->
                val color = runCatching { Color(android.graphics.Color.parseColor(piece.text("color"))) }.getOrDefault(Color.White)
                drawCircle(color, 12f, piece.point())
            }
        }
    }
    Text("Power ${power.toInt()} · Tap the table to shoot")
    Slider(power, { power = it }, valueRange = 1f..100f, enabled = canMove)
    val scores = state["scores"] as? JsonObject
    if (scores != null) Text(scores.keys.joinToString(" · ") { id -> "${session.players.find { it.id == id }?.name ?: id}: ${scores.text(id)}" })
}

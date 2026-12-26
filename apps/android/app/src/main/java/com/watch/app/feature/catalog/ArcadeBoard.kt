package com.watch.app.feature.catalog

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material3.Switch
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
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.unit.dp
import com.watch.app.core.design.WatchSecondaryButton
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.put

@Composable
internal fun ArcadeBoard(session: PlayActivitySession, state: JsonObject, disabled: Boolean, command: (JsonObject) -> Unit) {
    val width = state.number("width")?.coerceAtLeast(1f) ?: 13f
    val height = state.number("height")?.coerceAtLeast(1f) ?: 9f
    val canMove = !disabled && state.text("turnId") == session.viewerId
    var fire by remember(session.id) { mutableStateOf(false) }
    val players = state.objects("players")
    val colors = listOf(Color(0xFF67B7FF), Color(0xFFFFAD68), Color(0xFF61CE94), Color(0xFFB796EE), Color(0xFFF17A91), Color(0xFFF5D66A))
    Text("Round ${state.text("round")} · ${session.players.find { it.id == state.text("turnId") }?.name ?: "Finished"}")
    Canvas(Modifier.fillMaxWidth().aspectRatio(width / height)) {
        val cell = 32f
        scale(size.width / (width * cell), size.height / (height * cell), pivot = Offset.Zero) {
            drawRect(Color(0xFF254C42), size = Size(width * cell, height * cell))
            for (x in 0..width.toInt()) drawLine(Color(0xFF365C51), Offset(x * cell, 0f), Offset(x * cell, height * cell))
            for (y in 0..height.toInt()) drawLine(Color(0xFF365C51), Offset(0f, y * cell), Offset(width * cell, y * cell))
            state.objects("walls").forEach { wall ->
                val p = wall.point()
                drawRect(Color(0xFF796347), Offset(p.x * cell, p.y * cell), Size((wall.number("width") ?: 1f) * cell, (wall.number("height") ?: 1f) * cell))
            }
            state.objects("checkpoints").forEachIndexed { index, point ->
                val p = point.point()
                drawCircle(colors[index % colors.size], 6f, Offset((p.x + .5f) * cell, (p.y + .5f) * cell))
            }
            players.forEachIndexed { index, player ->
                val p = player.point()
                val center = Offset((p.x + .5f) * cell, (p.y + .5f) * cell)
                val color = if ((player.number("energy") ?: 0f) > 0f) colors[index % colors.size] else Color.Gray
                drawCircle(color, 13f, center)
                rotate((player.number("heading") ?: 0f) * 90f, center) {
                    val arrow = Path().apply {
                        moveTo(center.x + 10f, center.y)
                        lineTo(center.x - 5f, center.y - 7f)
                        lineTo(center.x - 5f, center.y + 7f)
                        close()
                    }
                    drawPath(arrow, Color(0xFF202020))
                }
            }
        }
    }
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        Switch(checked = fire, onCheckedChange = { fire = it }, enabled = canMove)
        Text(if (session.kind == "blast-arena") "Fire on next move" else "Boost on next move")
    }
    Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        listOf("left", "forward", "back", "right").forEach { direction ->
            WatchSecondaryButton(direction, {
                command(activityCommand("arcade-move") { put("direction", direction); put("fire", fire) })
                fire = false
            }, enabled = canMove)
        }
    }
    Text(state.text("lastAction").orEmpty())
    players.forEach { player ->
        Text("${session.players.find { it.id == player.text("id") }?.name ?: "Player"} · Score ${player.text("score")} · Energy ${player.text("energy")}")
    }
}

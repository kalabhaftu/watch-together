package com.watch.app.feature.catalog

import android.graphics.Paint
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.graphics.toArgb
import kotlinx.serialization.json.JsonObject

private val arcadeColors = listOf(Color(0xFF58C7FF), Color(0xFFFFB454), Color(0xFFDC87FF), Color(0xFF6FE1A1), Color(0xFFFF7194), Color(0xFFE8DD70))
private const val CELL = 50f

@Composable
internal fun ArcadeBoardCanvas(state: JsonObject, kart: Boolean, modifier: Modifier = Modifier) {
    val width = (state.number("width") ?: 13f).coerceIn(1f, 100f)
    val height = (state.number("height") ?: 9f).coerceIn(1f, 100f)
    Canvas(modifier.aspectRatio(width / height)) {
        scale(size.width / (width * CELL), size.height / (height * CELL), pivot = Offset.Zero) {
            drawRect(Color(0xFF172336), size = Size(width * CELL, height * CELL))
            for (x in 0..width.toInt()) drawLine(Color(0xFF34445C), Offset(x * CELL, 0f), Offset(x * CELL, height * CELL))
            for (y in 0..height.toInt()) drawLine(Color(0xFF34445C), Offset(0f, y * CELL), Offset(width * CELL, y * CELL))
            state.objects("walls").forEach { wall ->
                drawRoundRect(if (kart) Color(0xFF263B52) else Color(0xFF41506A),
                    Offset((wall.number("x") ?: 0f) * CELL + 2f, (wall.number("y") ?: 0f) * CELL + 2f),
                    Size(((wall.number("width") ?: 1f) * CELL - 4f).coerceAtLeast(1f),
                        ((wall.number("height") ?: 1f) * CELL - 4f).coerceAtLeast(1f)), CornerRadius(6f))
            }
            state.objects("checkpoints").forEachIndexed { index, point ->
                val center = point.arcadeCenter()
                drawCircle(Color(0xFF78DBFF), 20f, center)
                drawCircle(Color(0xFF273E55), 17f, center)
                drawArcadeNumber(index + 1, center, Color.White, 20f)
            }
            state.objects("players").forEachIndexed { index, player ->
                val center = player.arcadeCenter()
                val color = arcadeColors[index % arcadeColors.size].copy(alpha = if (kart || (player.number("energy") ?: 0f) > 0f) 1f else .35f)
                if (state.text("turnId") == player.text("id")) drawCircle(Color.White, 24f, center)
                rotate((player.number("heading") ?: 0f) * 90f, center) {
                    val arrow = Path().apply {
                        moveTo(center.x + 19f, center.y); lineTo(center.x - 14f, center.y - 15f)
                        lineTo(center.x - 9f, center.y); lineTo(center.x - 14f, center.y + 15f); close()
                    }
                    drawPath(arrow, color)
                }
                drawArcadeNumber(index + 1, center, Color(0xFF101827), 13f)
            }
        }
    }
}

private fun JsonObject.arcadeCenter() = Offset(((number("x") ?: 0f) + .5f) * CELL, ((number("y") ?: 0f) + .5f) * CELL)

private fun DrawScope.drawArcadeNumber(value: Int, center: Offset, color: Color, textSize: Float) {
    val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        this.color = color.toArgb()
        this.textSize = textSize
        textAlign = Paint.Align.CENTER
        isFakeBoldText = true
    }
    drawContext.canvas.nativeCanvas.drawText(value.toString(), center.x, center.y - (paint.ascent() + paint.descent()) / 2f, paint)
}

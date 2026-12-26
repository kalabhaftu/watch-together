package com.watch.app.feature.catalog

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import com.watch.app.core.design.WatchSecondaryButton
import com.watch.app.core.design.WatchSurfaceCard
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.put

private val swatchColors = mapOf(
    "coral" to Color(0xFFFF7F50), "mint" to Color(0xFF3EB489), "indigo" to Color(0xFF4B0082),
    "amber" to Color(0xFFFFBF00), "violet" to Color(0xFF8F00FF),
)

@Composable
internal fun PartyBoard(session: PlayActivitySession, state: JsonObject, disabled: Boolean, command: (JsonObject) -> Unit) {
    val submissions = state["submissions"] as? JsonObject
    val voting = state.text("phase") == "vote"
    Text("Round ${state.text("round")} · ${if (voting) "Vote for another player" else "Choose an answer"}",
        style = MaterialTheme.typography.titleMedium)
    WatchSurfaceCard {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            val swatch = state.text("swatch")
            if (swatch != null) {
                val color = runCatching { Color(android.graphics.Color.parseColor(swatch)) }.getOrNull()
                if (color != null) Box(Modifier.fillMaxWidth().aspectRatio(3f).clip(RoundedCornerShape(12.dp)).background(color))
            }
            Text(state.text("prompt").orEmpty(), style = MaterialTheme.typography.titleLarge)
        }
    }
    if (voting) {
        session.players.filter { it.id != session.viewerId }.forEach { player ->
            val answer = submissions?.text(player.id)
            WatchSecondaryButton("${player.name} · ${answer.orEmpty()}",
                { command(activityCommand("vote") { put("playerId", player.id) }) }, enabled = !disabled && answer != null)
        }
    } else if (submissions?.text(session.viewerId) != null) {
        Text("Answer submitted. Waiting for the other players.")
    } else {
        val options = (state["options"] as? JsonArray)?.mapNotNull { (it as? JsonPrimitive)?.content }.orEmpty()
        options.forEach { option ->
            val color = swatchColors[option]
            if (color != null) Box(Modifier.fillMaxWidth().aspectRatio(16f).background(color, RoundedCornerShape(6.dp)))
            WatchSecondaryButton(option, { command(activityCommand("answer") { put("text", option) }) }, enabled = !disabled)
        }
    }
    val scores = state["scores"] as? JsonObject
    session.players.forEach { player -> Text("${player.name} · ${scores?.text(player.id) ?: "0"} pts") }
}

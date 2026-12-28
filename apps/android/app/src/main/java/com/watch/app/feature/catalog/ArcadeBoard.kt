package com.watch.app.feature.catalog

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.put

@Composable
internal fun ArcadeBoard(session: PlayActivitySession, state: JsonObject, disabled: Boolean, command: (JsonObject) -> Unit) {
    val kart = state.text("game") == "kart" || session.kind == "cosmic-kart"
    val players = state.objects("players")
    val me = players.find { it.text("id") == session.viewerId }
    val winner = state.text("winnerId")
    val turn = state.text("turnId")
    val canMove = !disabled && winner == null && turn == session.viewerId && me != null &&
        (kart || (me.number("energy") ?: 0f) > 0f)
    val canFire = (me?.number("energy") ?: 0f) >= if (kart) 1f else 2f
    var fire by remember(session.id) { mutableStateOf(false) }
    fun name(id: String?) = session.players.find { it.id == id }?.name ?: "Player"
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(if (kart) "Cosmic Kart" else "Blast Arena", style = MaterialTheme.typography.titleMedium)
        Text("Round ${state.text("round")} · ${when {
            winner != null -> "${name(winner)} wins"
            turn != null -> "Turn: ${name(turn)}"
            else -> "Game paused"
        }}")
        ArcadeBoardCanvas(state, kart, Modifier.fillMaxWidth())
        state.text("lastAction")?.let { Text(it, style = MaterialTheme.typography.bodyMedium) }
        players.forEachIndexed { index, player ->
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                val id = player.text("id")
                val score = if (kart) "${player.text("score")}/8 checkpoints" else "${player.text("score")} pts · ${player.text("energy")} energy"
                Text("${index + 1}. ${name(id)} · $score${if (id == session.viewerId) " (you)" else ""}")
            }
        }
        if (me != null && winner == null) {
            ArcadeMoveControls(kart, canMove, canFire, fire, { fire = it }) { direction ->
                command(activityCommand("arcade-move") { put("direction", direction); put("fire", fire && canFire) })
                fire = false
            }
        }
    }
}

package com.watch.app.feature.catalog

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import com.watch.app.core.design.WatchPrimaryButton
import com.watch.app.core.design.WatchTextField
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.put

@Composable
internal fun ActivityDrawingGame(session: PlayActivitySession, state: JsonObject, disabled: Boolean, command: (JsonObject) -> Unit, boardPending: Boolean) {
    val game = state.text("type") == "drawing"
    val drawingTurn = state.text("turnId") == session.viewerId
    if (game) Text("Round ${state.text("round")} · ${state.text("prompt") ?: "Guess the drawing"}",
        style = MaterialTheme.typography.titleMedium)
    ActivityDrawing(
        state = state,
        disabled = disabled || (game && !drawingTurn),
        canClear = !disabled && !boardPending && (session.hostId == session.viewerId || game && drawingTurn),
        canUndo = !disabled && !boardPending,
        command = command,
    )
    if (game) {
        var guess by remember(session.id) { mutableStateOf("") }
        val canGuess = !disabled && !drawingTurn
        WatchTextField(guess, { guess = it.take(80) }, "Enter guess")
        WatchPrimaryButton("Guess", {
            command(activityCommand("guess") { put("text", guess.trim()) })
            guess = ""
        }, enabled = canGuess && guess.isNotBlank())
        state.objects("guesses").forEach { entry ->
            val name = session.players.find { it.id == entry.text("playerId") }?.name ?: "Player"
            Text("$name · ${entry.text("text").orEmpty()}")
        }
        val scores = state["scores"] as? JsonObject
        if (scores != null) session.players.forEach { player -> Text("${player.name} · ${scores.text(player.id) ?: "0"} pts") }
    }
}

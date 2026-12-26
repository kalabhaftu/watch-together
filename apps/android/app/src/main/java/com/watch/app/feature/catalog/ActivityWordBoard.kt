package com.watch.app.feature.catalog

import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.watch.app.core.design.WatchPrimaryButton
import com.watch.app.core.design.WatchTextField
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.put

@OptIn(ExperimentalFoundationApi::class, ExperimentalLayoutApi::class)
@Composable
internal fun ActivityWordBoard(session: PlayActivitySession, state: JsonObject, disabled: Boolean, command: (JsonObject) -> Unit) {
    var answer by remember(session.id) { mutableStateOf("") }
    val turn = state.text("turnId")
    val canGuess = !disabled && turn == session.viewerId
    val guessed = (state["guesses"] as? JsonArray)?.mapNotNull { (it as? JsonPrimitive)?.content }.orEmpty()
    Text("Round ${state.text("round")} · ${state.text("remaining")} misses left", style = MaterialTheme.typography.titleMedium)
    Text(if (turn == session.viewerId) "Your turn" else "Turn · ${session.players.find { it.id == turn }?.name ?: "Waiting"}")
    Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
        state.text("pattern").orEmpty().forEach { letter ->
            Text(if (letter == '_') "＿" else letter.uppercase(), Modifier.padding(2.dp),
                color = MaterialTheme.colorScheme.primary, style = MaterialTheme.typography.titleLarge)
        }
    }
    FlowRow(horizontalArrangement = Arrangement.spacedBy(4.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
        ('a'..'z').forEach { letter ->
            OutlinedButton(
                onClick = { command(activityCommand("guess") { put("text", letter.toString()) }) },
                enabled = canGuess && letter.toString() !in guessed,
            ) { Text(letter.uppercase()) }
        }
    }
    WatchTextField(answer, { answer = it.take(80) }, "Guess the whole word")
    WatchPrimaryButton("Submit word", {
        command(activityCommand("answer") { put("text", answer.trim()) })
        answer = ""
    }, enabled = canGuess && answer.isNotBlank())
}

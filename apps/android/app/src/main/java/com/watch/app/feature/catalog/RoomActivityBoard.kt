package com.watch.app.feature.catalog

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material3.FilterChip
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Slider
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.watch.app.core.design.WatchPrimaryButton
import com.watch.app.core.design.WatchSecondaryButton
import com.watch.app.core.design.WatchTextField
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.put
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull

private val chessGlyphs = mapOf("K" to "♔", "Q" to "♕", "R" to "♖", "B" to "♗", "N" to "♘", "P" to "♙", "k" to "♚", "q" to "♛", "r" to "♜", "b" to "♝", "n" to "♞", "p" to "♟")

@Composable
internal fun RoomActivityBoard(session: PlayActivitySession, state: JsonObject, disabled: Boolean, command: (JsonObject) -> Unit) {
    when (state.text("type")) {
        "chess" -> ChessBoard(session, state, disabled, command)
        "table" -> ActivityTable(session, state, disabled, command)
        "arcade" -> ArcadeBoard(session, state, disabled, command)
        "cards" -> CardBoard(session, state, disabled, command)
        "whiteboard", "drawing" -> {
            if (state.text("type") == "drawing") Text("Round ${state.text("round")} · ${state.text("prompt") ?: "Guess the drawing"}")
            ActivityDrawing(state, disabled || (state.text("type") == "drawing" && state.text("turnId") != session.viewerId), command)
            if (state.text("type") == "drawing") ActivityGuess(state, disabled, command)
        }
        "word" -> ActivityGuess(state, disabled || state.text("turnId") != session.viewerId, command)
        "party" -> PartyBoard(session, state, disabled, command)
        "piano" -> PianoBoard(session, state, disabled, command)
        "web-view" -> SharedLinkBoard(state, disabled, command)
        else -> Text("This activity state is not supported by this version of Watch.")
    }
}

@Composable
private fun ChessBoard(session: PlayActivitySession, state: JsonObject, disabled: Boolean, command: (JsonObject) -> Unit) {
    var selected by remember(session.id, state) { mutableStateOf<Int?>(null) }
    val board = (state["board"] as? JsonArray)?.map { (it as? JsonPrimitive)?.content.orEmpty() }.orEmpty()
    var promotion by remember(session.id, state) { mutableStateOf<Pair<Int, Int>?>(null) }
    Text("Turn · ${session.players.find { it.id == state.text("turnId") }?.name ?: "Waiting"}")
    if (board.size != 64) return
    Column {
        repeat(8) { row ->
            Row(Modifier.fillMaxWidth()) {
                repeat(8) { col ->
                    val index = row * 8 + col
                    Box(
                        Modifier.weight(1f).aspectRatio(1f)
                            .background(if (selected == index) Color(0xFFF2D278) else if ((row + col) % 2 == 0) Color(0xFFB8B8B8) else Color(0xFF686868))
                            .clickable(enabled = !disabled) {
                                val from = selected
                                if (from == null) selected = index
                                else if (from == index) selected = null
                                else {
                                    val piece = board[from]
                                    if ((piece == "P" && index < 8) || (piece == "p" && index >= 56)) {
                                        promotion = from to index
                                    } else {
                                        command(activityCommand("chess-move") { put("from", from); put("to", index) })
                                    }
                                    selected = null
                                }
                            }, contentAlignment = Alignment.Center,
                    ) { Text(chessGlyphs[board[index]].orEmpty(), color = Color.Black, fontSize = 22.sp) }
                }
            }
        }
    }
    val move = promotion
    if (move != null) {
        AlertDialog(
            onDismissRequest = { promotion = null },
            title = { Text("Promote pawn") },
            text = {
                Column {
                    listOf("q" to "Queen", "r" to "Rook", "b" to "Bishop", "n" to "Knight").forEach { (piece, label) ->
                        TextButton(enabled = !disabled, onClick = {
                            command(activityCommand("chess-move") {
                                put("from", move.first); put("to", move.second); put("promotion", piece)
                            })
                            promotion = null
                        }) { Text(label) }
                    }
                }
            },
            confirmButton = { TextButton(onClick = { promotion = null }) { Text("Cancel") } },
        )
    }
}

@Composable
private fun CardBoard(session: PlayActivitySession, state: JsonObject, disabled: Boolean, command: (JsonObject) -> Unit) {
    var color by remember { mutableStateOf("red") }
    var raise by remember { mutableIntStateOf(10) }
    val turn = !disabled && state.text("turnId") == session.viewerId
    Text("${state.text("phase")} · Pot ${state.text("pot")} · Bet ${state.text("currentBet")}")
    Text("Discard · ${(state["discard"] as? JsonObject)?.text("value") ?: "—"}")
    Text("Community · " + state.objects("community").joinToString { "${it.text("value")} ${it.text("suit").orEmpty()}" })
    if (session.kind == "color-cards") Row(Modifier.horizontalScroll(rememberScrollState())) {
        listOf("red", "blue", "green", "yellow").forEach { c ->
            FilterChip(selected = color == c, onClick = { color = c }, label = { Text(c) })
        }
    }
    Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        state.objects("hand").forEach { card ->
            val id = card.text("id") ?: return@forEach
            val label = "${card.text("value")} ${card.text("suit") ?: card.text("color").orEmpty()}"
            if (session.kind == "holdem") Text(label, Modifier.padding(8.dp))
            else WatchSecondaryButton(label, {
                command(activityCommand("card") { put("cardId", id); if (session.kind == "color-cards") put("color", color) })
            }, enabled = turn)
        }
    }
    if (session.kind == "color-cards") WatchSecondaryButton("Draw", { command(activityCommand("draw-card")) }, enabled = turn)
    if (session.kind == "holdem") {
        val toCall = state.number("toCall") ?: 0f
        WatchSecondaryButton(if (toCall > 0) "Call ${toCall.toInt()}" else "Check", {
            command(activityCommand(if (toCall > 0) "call" else "check"))
        }, enabled = turn)
        WatchSecondaryButton("Fold", { command(activityCommand("fold")) }, enabled = turn)
        Text("Raise by $raise")
        Slider(raise.toFloat(), { raise = (it.toInt() / 10 * 10).coerceAtLeast(10) }, valueRange = 10f..1000f, enabled = turn)
        WatchPrimaryButton("Raise", { command(activityCommand("raise") { put("amount", (state.number("currentBet") ?: 0f).toInt() + raise) }) }, enabled = turn)
    }
}

@Composable
private fun ActivityGuess(state: JsonObject, disabled: Boolean, command: (JsonObject) -> Unit) {
    var text by remember { mutableStateOf("") }
    val word = state.text("type") == "word"
    if (word) Text("${state.text("pattern")} · ${state.text("remaining")} misses left")
    WatchTextField(text, { text = it.take(80) }, if (word) "Letter or word" else "Enter guess")
    WatchPrimaryButton("Guess", { command(activityCommand("guess") { put("text", text.trim()) }); text = "" }, enabled = !disabled && text.isNotBlank())
    if (word) WatchSecondaryButton("Guess word", { command(activityCommand("answer") { put("text", text.trim()) }); text = "" }, enabled = !disabled && text.isNotBlank())
}

@Composable
private fun PartyBoard(session: PlayActivitySession, state: JsonObject, disabled: Boolean, command: (JsonObject) -> Unit) {
    Text("Round ${state.text("round")} · ${state.text("phase")}")
    Text(state.text("prompt").orEmpty(), style = MaterialTheme.typography.titleMedium)
    val swatch = state.text("swatch")
    if (swatch != null) {
        val color = runCatching { Color(android.graphics.Color.parseColor(swatch)) }.getOrNull()
        if (color != null) Box(Modifier.fillMaxWidth().aspectRatio(3f).background(color))
    }
    val options = (state["options"] as? JsonArray)?.mapNotNull { (it as? JsonPrimitive)?.content }.orEmpty()
    options.forEach { option -> WatchSecondaryButton(option, { command(activityCommand("answer") { put("text", option) }) }, enabled = !disabled) }
    if (state.text("phase") == "vote") session.players.forEach { player ->
        val answer = (state["submissions"] as? JsonObject)?.text(player.id).orEmpty()
        WatchSecondaryButton("${player.name}: $answer", { command(activityCommand("vote") { put("playerId", player.id) }) }, enabled = !disabled)
    }
}

@Composable
private fun SharedLinkBoard(state: JsonObject, disabled: Boolean, command: (JsonObject) -> Unit) {
    var url by remember { mutableStateOf("") }
    var openError by remember { mutableStateOf(false) }
    val validUrl = safeSharedActivityUrl(url.trim())
    WatchTextField(url, { url = it.take(2048) }, "HTTPS link")
    WatchPrimaryButton("Share link", { validUrl?.let { command(activityCommand("navigate") { put("url", it) }) } }, enabled = !disabled && validUrl != null)
    val rawShared = state.text("url")
    val shared = rawShared?.let(::safeSharedActivityUrl)
    if (rawShared != null && shared == null) Text("The shared link is invalid.")
    if (shared != null) {
        val context = androidx.compose.ui.platform.LocalContext.current
        WatchSecondaryButton("Open shared link", {
            try {
                context.startActivity(android.content.Intent(android.content.Intent.ACTION_VIEW, android.net.Uri.parse(shared)))
                openError = false
            } catch (_: android.content.ActivityNotFoundException) {
                openError = true
            } catch (_: SecurityException) {
                openError = true
            }
        })
        if (openError) Text("No application could open this link.")
    }
}

/** Matches the room activity contract's public HTTPS URL restrictions. */
private fun safeSharedActivityUrl(value: String): String? {
    if (value.isEmpty() || value.length > 2048 || value.any { it.code < 32 || it.code == 127 }) return null
    val url = value.toHttpUrlOrNull() ?: return null
    val host = url.host.lowercase()
    val numericHost = Regex("(?:0x[0-9a-f]+|[0-9]+)(?:\\.(?:0x[0-9a-f]+|[0-9]+))*", RegexOption.IGNORE_CASE)
    if (!url.isHttps || url.username.isNotEmpty() || url.password.isNotEmpty() || url.port != 443 ||
        '.' !in host || ':' in host || numericHost.matches(host) ||
        listOf(".localhost", ".local", ".internal", ".test", ".invalid").any { host.endsWith(it) }) return null
    return url.toString()
}

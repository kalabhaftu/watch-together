package com.watch.app.feature.catalog

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shadow
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.put

private val pieces = mapOf('k' to "♚", 'q' to "♛", 'r' to "♜", 'b' to "♝", 'n' to "♞", 'p' to "♟")
private val pieceNames = mapOf('k' to "king", 'q' to "queen", 'r' to "rook", 'b' to "bishop", 'n' to "knight", 'p' to "pawn")

@Composable
internal fun ActivityChessBoard(session: PlayActivitySession, state: JsonObject, disabled: Boolean, command: (JsonObject) -> Unit) {
    val board = (state["board"] as? JsonArray)?.map { (it as? JsonPrimitive)?.content.orEmpty() }.orEmpty()
    var selected by remember(session.id, state) { mutableStateOf<Int?>(null) }
    var promotion by remember(session.id, state) { mutableStateOf<Pair<Int, Int>?>(null) }
    val side = session.players.indexOfFirst { it.id == session.viewerId }
    val turnId = state.text("turnId")
    val canMove = !disabled && side >= 0 && turnId == session.viewerId
    val status = when {
        turnId == null -> "Game finished"
        turnId == session.viewerId -> "Your turn"
        else -> "Waiting for opponent"
    }
    Text((if (state.text("check") == "true") "Check · " else "") + status, style = MaterialTheme.typography.titleMedium)
    if (board.size != 64) return
    BoxWithConstraints(Modifier.fillMaxWidth()) {
        val pieceSize = (maxWidth.value / 10).coerceIn(16f, 48f).sp
        Column {
            repeat(8) { row ->
                Row(Modifier.fillMaxWidth()) {
                    repeat(8) { col ->
                        val display = row * 8 + col
                        val index = if (side == 1) 63 - display else display
                        val piece = board[index].firstOrNull() ?: '.'
                        val kind = piece.lowercaseChar()
                        val white = piece.isUpperCase()
                        val square = "${"abcdefgh"[index % 8]}${8 - index / 8}"
                        val label = if (kind in pieces) "$square ${if (white) "white" else "black"} ${pieceNames[kind]}" else "$square empty"
                        val light = (index / 8 + index % 8) % 2 == 0
                        Box(
                            Modifier.weight(1f).aspectRatio(1f)
                                .background(if (light) Color(0xFFD6D9BD) else Color(0xFF66816B))
                                .then(if (selected == index) Modifier.border(3.dp, Color(0xFFE4BD48)) else Modifier)
                                .semantics { contentDescription = label; this.selected = selected == index }
                                .clickable(enabled = canMove) {
                                    val own = kind in pieces && ((side == 0 && white) || (side == 1 && !white))
                                    val from = selected
                                    if (own) selected = if (from == index) null else index
                                    else if (from != null) {
                                        if (board[from].equals("p", ignoreCase = true) && (index < 8 || index >= 56)) {
                                            promotion = from to index
                                        } else command(activityCommand("chess-move") { put("from", from); put("to", index) })
                                        selected = null
                                    }
                                },
                            contentAlignment = Alignment.Center,
                        ) {
                            pieces[kind]?.let {
                                Text(it, color = if (white) Color(0xFFFFF5DF) else Color(0xFF292621),
                                    fontSize = pieceSize, style = MaterialTheme.typography.bodyLarge.copy(
                                        shadow = Shadow(Color(0xFF3B3026), Offset(1f, 2f), if (white) 3f else 0f),
                                    ))
                            }
                            if (col == 0) Text("${8 - index / 8}", Modifier.align(Alignment.TopStart).padding(start = 2.dp),
                                color = Color(0xFF263A2A), fontSize = 8.sp, fontWeight = FontWeight.Bold)
                            if (row == 7) Text("${"abcdefgh"[index % 8]}", Modifier.align(Alignment.BottomEnd).padding(end = 2.dp),
                                color = Color(0xFF263A2A), fontSize = 8.sp, fontWeight = FontWeight.Bold)
                        }
                    }
                }
            }
        }
    }
    promotion?.let { move ->
        AlertDialog(
            onDismissRequest = { promotion = null },
            title = { Text("Promote pawn") },
            text = {
                Column {
                    listOf("q" to "Queen", "r" to "Rook", "b" to "Bishop", "n" to "Knight").forEach { (piece, label) ->
                        TextButton(enabled = canMove, onClick = {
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

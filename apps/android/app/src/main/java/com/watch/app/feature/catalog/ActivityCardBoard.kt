package com.watch.app.feature.catalog

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Slider
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.watch.app.core.design.WatchPrimaryButton
import com.watch.app.core.design.WatchSecondaryButton
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.put

private val suitSymbols = mapOf("clubs" to "♣", "diamonds" to "♦", "hearts" to "♥", "spades" to "♠")
private val cardColors = mapOf(
    "red" to Color(0xFFB91C1C), "blue" to Color(0xFF1D4ED8),
    "green" to Color(0xFF14733B), "yellow" to Color(0xFF805600),
)

@Composable
internal fun ActivityCardBoard(session: PlayActivitySession, state: JsonObject, disabled: Boolean, command: (JsonObject) -> Unit) {
    var color by remember(session.id) { mutableStateOf("red") }
    var raise by remember(session.id) { mutableIntStateOf(10) }
    val colorGame = session.kind == "color-cards"
    val turn = !disabled && state.text("turnId") == session.viewerId
    val playerName: (String?) -> String = { id -> session.players.find { it.id == id }?.name ?: "Waiting" }
    val discard = state["discard"] as? JsonObject
    Text(if (turn) "Your turn" else "Turn · ${playerName(state.text("turnId"))}", style = MaterialTheme.typography.titleMedium)
    Text(if (colorGame) "Draw or play a matching card" else "${state.text("phase")} · Pot ${state.text("pot")} · Bet ${state.text("currentBet")}")
    Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        session.players.forEach { player ->
            val active = player.id == state.text("turnId")
            val shape = RoundedCornerShape(20.dp)
            val counts = state["handCounts"] as? JsonObject
            val chips = state["chips"] as? JsonObject
            Text(
                "${player.name}${if (player.id == session.viewerId) " (you)" else ""} · ${counts?.text(player.id) ?: "0"} cards" +
                    if (colorGame) "" else " · ${chips?.text(player.id) ?: "0"} chips",
                Modifier.border(1.dp, if (active) Color(0xFF64BC98) else MaterialTheme.colorScheme.outline, shape)
                    .padding(horizontal = 10.dp, vertical = 5.dp),
                style = MaterialTheme.typography.labelMedium,
            )
        }
    }
    Row(
        Modifier.horizontalScroll(rememberScrollState()).background(Color(0xFF174B38), RoundedCornerShape(14.dp)).padding(16.dp),
        horizontalArrangement = Arrangement.spacedBy(18.dp), verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Text(if (colorGame) "Discard" else "Community cards", color = Color.White, style = MaterialTheme.typography.labelMedium)
            if (colorGame) {
                if (discard != null) CardFace(discard) else Text("—", color = Color.White)
            } else {
                val community = state.objects("community")
                if (community.isEmpty()) Text("Dealt after preflop", color = Color.White)
                else Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) { community.forEach { CardFace(it) } }
            }
        }
        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Text("Deck", color = Color.White, style = MaterialTheme.typography.labelMedium)
            Box(Modifier.size(54.dp, 76.dp).background(Color(0xFF263E55), RoundedCornerShape(7.dp))
                .border(2.dp, Color(0xFFA0B9C9), RoundedCornerShape(7.dp)), contentAlignment = Alignment.Center) {
                Text(state.text("deckCount") ?: "0", color = Color.White, fontWeight = FontWeight.Bold)
            }
        }
    }
    Text("Your hand", style = MaterialTheme.typography.titleMedium)
    Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        state.objects("hand").forEach { card ->
            val id = card.text("id") ?: return@forEach
            val playable = card.text("color") == "wild" || card.text("color") == discard?.text("color") ||
                card.text("value") == discard?.text("value")
            CardFace(card, if (colorGame) ({
                command(activityCommand("card") { put("cardId", id); put("color", color) })
            }) else null, enabled = turn && playable)
        }
    }
    if (colorGame) {
        Text("Wild color", style = MaterialTheme.typography.labelLarge)
        Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            cardColors.keys.forEach { option ->
                FilterChip(selected = color == option, onClick = { color = option }, label = { Text(option) })
            }
        }
        WatchSecondaryButton("Draw card", { command(activityCommand("draw-card")) }, enabled = turn)
    } else {
        val toCall = state.number("toCall")?.toInt() ?: 0
        val currentBet = state.number("currentBet")?.toInt() ?: 0
        val maxRaise = (1000 - currentBet).coerceAtLeast(10)
        val actualRaise = raise.coerceAtMost(maxRaise)
        WatchSecondaryButton(if (toCall > 0) "Call $toCall" else "Check", {
            command(activityCommand(if (toCall > 0) "call" else "check"))
        }, enabled = turn)
        WatchSecondaryButton("Fold", { command(activityCommand("fold")) }, enabled = turn)
        Text("Raise to ${currentBet + actualRaise}")
        if (maxRaise > 10) Slider(actualRaise.toFloat(), { raise = (it.toInt() / 10 * 10).coerceIn(10, maxRaise) },
            valueRange = 10f..maxRaise.toFloat(), enabled = turn)
        WatchPrimaryButton("Raise", {
            command(activityCommand("raise") { put("amount", currentBet + actualRaise) })
        }, enabled = turn && currentBet + actualRaise <= 1000)
    }
    val revealed = state["revealedHands"] as? JsonObject
    revealed?.forEach { (id, cards) ->
        Text(playerName(id), style = MaterialTheme.typography.titleMedium)
        Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            (cards as? JsonArray)?.mapNotNull { it as? JsonObject }?.forEach { CardFace(it) }
        }
    }
}

@Composable
private fun CardFace(card: JsonObject, onClick: (() -> Unit)? = null, enabled: Boolean = true) {
    val value = card.text("value").orEmpty()
    val suit = card.text("suit")
    val symbol = suitSymbols[suit]
    val color = cardColors[card.text("color") ?: if (suit in listOf("hearts", "diamonds")) "red" else "dark"]
        ?: Color(0xFF242424)
    val shape = RoundedCornerShape(7.dp)
    val interaction = if (onClick != null) Modifier.clickable(enabled = enabled, onClick = onClick) else Modifier
    Column(
        Modifier.size(54.dp, 76.dp).background(Color(0xFFFFF8ED), shape).border(1.dp, Color(0xFFAAAAAA), shape)
            .then(interaction).semantics { contentDescription = "$value ${suit ?: card.text("color").orEmpty()}" }.padding(5.dp),
        verticalArrangement = Arrangement.SpaceBetween,
    ) {
        Text("$value ${symbol.orEmpty()}", color = color, fontSize = 11.sp, fontWeight = FontWeight.Bold, maxLines = 1)
        Text(symbol ?: value, Modifier.align(Alignment.CenterHorizontally), color = color, fontSize = 22.sp, fontWeight = FontWeight.Bold, maxLines = 1)
    }
}

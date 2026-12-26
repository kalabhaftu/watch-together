package com.watch.app.feature.catalog

import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.put

@Composable
internal fun PianoBoard(session: PlayActivitySession, state: JsonObject, disabled: Boolean, command: (JsonObject) -> Unit) {
    val scope = rememberCoroutineScope()
    var lastSequence by remember(session.id) { mutableStateOf<Long?>(null) }
    var recentPitch by remember(session.id) { mutableStateOf<Int?>(null) }
    var recentSequence by remember(session.id) { mutableStateOf<Long?>(null) }
    var octave by remember(session.id) { mutableIntStateOf(1) }
    val notes = state.objects("notes")
    LaunchedEffect(session.id, notes) {
        val newest = (state["note"] as? JsonObject)?.text("sequence")?.toLongOrNull() ?: 0L
        val previous = lastSequence
        if (previous != null) notes.filter {
            (it.text("sequence")?.toLongOrNull() ?: 0L) > previous && it.text("playerId") != session.viewerId
        }.forEach { note ->
            val pitch = note.text("pitch")?.toIntOrNull() ?: return@forEach
            recentPitch = pitch
            recentSequence = note.text("sequence")?.toLongOrNull()
            scope.launch { playPianoTone(pitch) }
        }
        lastSequence = newest
    }
    LaunchedEffect(recentSequence) {
        if (recentSequence != null) { delay(300); recentPitch = null }
    }
    BoxWithConstraints {
        val compact = maxWidth < 600.dp
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text("Tap or slide across the keys.")
            if (compact) Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                listOf("C3", "C4", "C5–C6").forEachIndexed { index, label ->
                    FilterChip(selected = octave == index, onClick = { octave = index }, label = { Text(label) })
                }
            }
            val first = if (compact) 48 + octave * 12 else 48
            val last = if (compact && octave < 2) first + 11 else 84
            PianoKeyboard(first, last, !disabled, recentPitch) { pitch ->
                command(activityCommand("note") { put("pitch", pitch) })
                scope.launch { playPianoTone(pitch) }
            }
        }
    }
}

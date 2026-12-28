package com.watch.app.feature.catalog

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.material3.FilterChip
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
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
    var octave by remember(session.id) { mutableIntStateOf(3) }
    var activeRow by remember(session.id) { mutableIntStateOf(0) }
    var showLabels by remember(session.id) { mutableStateOf(true) }
    val requester = remember { FocusRequester() }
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
    fun play(pitch: Int) {
        if (disabled) return
        command(activityCommand("note") { put("pitch", pitch) })
        scope.launch { playPianoTone(pitch) }
    }
    BoxWithConstraints {
        val rowOctaves = if (maxWidth >= 800.dp) 2 else 1
        val base = (octave + 1) * 12
        val rows = (0 until if (maxWidth < 520.dp) 1 else 2).mapNotNull { index ->
            val start = base + index * rowOctaves * 12
            val end = start + rowOctaves * 12
            val first = maxOf(21, start)
            val last = minOf(109, if (end >= 108) 109 else end)
            if (first < last) Triple(start, first, last) else null
        }
        val selected = activeRow.coerceIn(0, rows.lastIndex)
        val row = rows[selected]
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                OutlinedButton(onClick = { octave--; activeRow = 0 }, enabled = octave > 0) { Text("‹") }
                Text("Start octave $octave")
                OutlinedButton(onClick = { octave++; activeRow = 0 }, enabled = octave < 7) { Text("›") }
            }
            FilterChip(selected = showLabels, onClick = { showLabels = !showLabels }, label = { Text("Key labels") })
            Column(Modifier.pianoKeyboardFocus(requester, !disabled, row.first, row.second, row.third,
                selected, rows.size, octave, { activeRow = it }, { octave = it; activeRow = 0 }, ::play),
                verticalArrangement = Arrangement.spacedBy(8.dp)) {
                rows.forEachIndexed { index, range ->
                    if (rows.size > 1) FilterChip(selected = selected == index, enabled = !disabled, onClick = {
                        activeRow = index; requester.requestFocus()
                    }, label = { Text("Row ${index + 1}") })
                    val labels = if (showLabels) pianoShortcuts.entries.associate { (label, offset) ->
                        (range.first + offset) to label.uppercase()
                    } else emptyMap()
                    PianoKeyboard(range.second, range.third - 1, !disabled, recentPitch, labels) { pitch ->
                        activeRow = index
                        requester.requestFocus()
                        play(pitch)
                    }
                }
            }
        }
    }
}

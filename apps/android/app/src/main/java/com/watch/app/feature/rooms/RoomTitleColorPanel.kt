package com.watch.app.feature.rooms

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Slider
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import com.watch.app.core.design.WatchBanner
import com.watch.app.core.design.WatchPrimaryButton
import com.watch.app.core.design.WatchSecondaryButton
import com.watch.app.core.design.WatchTextField
import kotlin.math.roundToInt

@Composable
fun RoomTitleColorPanel(state: RoomTitleColorState) {
    val snapshot = state.snapshot
    var draft by remember { mutableStateOf(snapshot?.color ?: "#FFFFFF") }
    LaunchedEffect(snapshot?.color) { draft = snapshot?.color ?: "#FFFFFF" }
    val normalized = normalizeTitleColor(draft)

    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text("Room title color", style = MaterialTheme.typography.titleMedium)
        Text("Dark colors are lightened for readability.", style = MaterialTheme.typography.bodySmall)
        if (snapshot == null) {
            WatchSecondaryButton(text = "Reload title color", enabled = !state.busy, onClick = state::reload)
        } else if (snapshot.canManage) {
            WatchTextField(value = draft, onValueChange = { draft = it.take(7) }, label = "Hex color", enabled = !state.busy)
            val channels = (normalized ?: "#FFFFFF").substring(1).chunked(2).map { it.toInt(16) }
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Column(Modifier.size(32.dp).background(Color(channels[0], channels[1], channels[2]), CircleShape)) {}
                Text("Title preview", color = readableRoomTitleColor(normalized) ?: Color.White)
            }
            listOf("Red", "Green", "Blue").forEachIndexed { index, label ->
                Text(label, style = MaterialTheme.typography.labelMedium)
                Slider(value = channels[index].toFloat(), onValueChange = { value ->
                    val updated = channels.toMutableList().also { it[index] = value.roundToInt() }
                    draft = "#" + updated.joinToString("") { it.toString(16).padStart(2, '0') }.uppercase()
                }, valueRange = 0f..255f, enabled = !state.busy)
            }
            WatchPrimaryButton(text = "Save color", enabled = !state.busy && normalized != null && normalized != snapshot.color,
                onClick = { normalized?.let(state::save) }, modifier = Modifier.fillMaxWidth())
            WatchSecondaryButton(text = "Restore default", enabled = !state.busy && snapshot.color != null,
                onClick = { state.save(null) })
        }
        state.message?.let { WatchBanner(message = it, isError = state.failed) }
    }
}

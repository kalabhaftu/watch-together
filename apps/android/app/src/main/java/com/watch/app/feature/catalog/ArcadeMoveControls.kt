package com.watch.app.feature.catalog

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp

@Composable
internal fun ArcadeMoveControls(
    kart: Boolean, canMove: Boolean, canFire: Boolean, fire: Boolean,
    onFireChange: (Boolean) -> Unit, onMove: (String) -> Unit,
) {
    var rulesVisible by remember(kart) { mutableStateOf(false) }
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            listOf(Triple("left", "Turn left", "←"), Triple("forward", "Forward", "↑"),
                Triple("right", "Turn right", "→"), Triple("back", "Reverse", "↓")).forEach { (direction, label, symbol) ->
                OutlinedButton(onClick = { onMove(direction) }, enabled = canMove,
                    modifier = Modifier.weight(1f).semantics { contentDescription = label }) {
                    Text(symbol)
                }
            }
        }
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Switch(checked = fire && canFire, onCheckedChange = onFireChange, enabled = canMove && canFire)
            Text(if (kart) "Boost" else "Fire after move")
        }
        TextButton(onClick = { rulesVisible = !rulesVisible }) { Text(if (rulesVisible) "Hide rules" else "How to play") }
        if (rulesVisible) {
            Text(if (kart) "Follow checkpoints 1–4 twice. Boost moves up to two squares."
                else "Move or turn and fire along your heading up to three squares. Move without firing to recover energy.")
        }
    }
}

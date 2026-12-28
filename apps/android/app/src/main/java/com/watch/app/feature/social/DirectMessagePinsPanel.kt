package com.watch.app.feature.social

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.watch.app.core.design.WatchBanner
import com.watch.app.core.design.WatchColors
import com.watch.app.core.design.WatchTokens

@Composable
internal fun DirectMessagePinsPanel(pins: DmMessagePins) {
    var expanded by rememberSaveable { mutableStateOf(false) }
    Column(
        Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 4.dp),
        verticalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        Text(
            if (pins.loaded) "Pinned messages (${pins.pins.size})" else "Pinned messages",
            modifier = Modifier.fillMaxWidth().clickable { expanded = !expanded }.padding(8.dp),
            style = MaterialTheme.typography.titleSmall,
            color = WatchTokens.colorTextPrimary,
        )
        if (expanded) {
            pins.error?.let {
                WatchBanner(it, isError = true)
                TextButton(onClick = pins::refresh) { Text("Refresh pins") }
            }
            if (!pins.loaded && pins.error == null) Text("Loading pinned messages…", color = WatchColors.textSecondary)
            if (pins.loaded && pins.pins.isEmpty()) Text("No pinned messages yet.", color = WatchColors.textSecondary)
            Column(
                Modifier.fillMaxWidth().heightIn(max = 220.dp).verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                pins.pins.forEach { pin ->
                    Row(Modifier.fillMaxWidth().padding(horizontal = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                            Text(pin.message.sender.displayName, fontWeight = FontWeight.SemiBold)
                            Text(pin.message.content.ifBlank { "Message attachment" }, style = MaterialTheme.typography.bodyMedium)
                            if (pin.message.attachments.isNotEmpty()) {
                                Text("${pin.message.attachments.size} attachment(s)", color = WatchColors.textSecondary)
                            }
                            Text("Pinned ${pin.pinnedAt.take(10)}", style = MaterialTheme.typography.bodySmall, color = WatchColors.textMuted)
                        }
                        TextButton(enabled = pins.loaded && pins.pending == null, onClick = { pins.toggle(pin.message, false) }) {
                            Text("Unpin")
                        }
                    }
                }
            }
        }
    }
}

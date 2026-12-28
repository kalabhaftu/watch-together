package com.watch.app.feature.library

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.unit.dp
import com.watch.app.core.design.WatchColors
import com.watch.app.core.design.WatchIcon
import com.watch.app.core.design.WatchIcons

@Composable
internal fun MediaAssetFileDetails(sha256: String) {
    var expanded by rememberSaveable { mutableStateOf(false) }
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        TextButton(onClick = { expanded = !expanded }) {
            WatchIcon(if (expanded) WatchIcons.ArrowUp01 else WatchIcons.ArrowDown01, null, size = 16.dp)
            Text("File details")
        }
        if (expanded) {
            SelectionContainer {
                Text(
                    "SHA-256 · $sha256",
                    style = MaterialTheme.typography.bodySmall,
                    color = WatchColors.textMuted,
                )
            }
        }
    }
}

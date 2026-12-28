package com.watch.app.feature.rooms

import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import com.watch.app.core.design.WatchTextField

@Composable
internal fun RoomWatchlistTitleEditor(title: String, busy: Boolean, onDismiss: () -> Unit, onSave: (String) -> Unit) {
    var draft by remember(title) { mutableStateOf(title) }
    val normalized = validWatchlistTitle(draft)
    AlertDialog(
        onDismissRequest = { if (!busy) onDismiss() },
        title = { Text("Edit watchlist title") },
        text = {
            WatchTextField(value = draft, onValueChange = { draft = it }, label = "Watchlist title")
            if (normalized == null) Text("Enter a plain-text title up to 120 characters.")
        },
        confirmButton = { TextButton(onClick = { normalized?.let(onSave) }, enabled = !busy && normalized != null) { Text("Save title") } },
        dismissButton = { TextButton(onClick = onDismiss, enabled = !busy) { Text("Cancel") } },
    )
}

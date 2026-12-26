package com.watch.app.feature.chat

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.watch.app.core.design.WatchTextField

/** Searchable message emoji shared by room and direct-message composers. */
@Composable
fun MessageEmojiPicker(onSelect: (String) -> Unit, onDismiss: () -> Unit) {
    var query by remember { mutableStateOf("") }
    val matches = remember(query) { searchMessageEmoji(query) }
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Choose emoji") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                WatchTextField(value = query, onValueChange = { query = it }, label = "Search emoji")
                if (matches.isEmpty()) {
                    Text("No matching emoji.")
                } else {
                    LazyVerticalGrid(
                        columns = GridCells.Adaptive(48.dp),
                        modifier = Modifier.fillMaxWidth().height(220.dp),
                    ) {
                        items(matches, key = { it.emoji }) { item ->
                            TextButton(
                                onClick = { onSelect(item.emoji); onDismiss() },
                                modifier = Modifier.semantics { contentDescription = item.keywords.joinToString(", ") },
                            ) { Text(item.emoji, fontSize = 22.sp) }
                        }
                    }
                }
            }
        },
        confirmButton = { TextButton(onClick = onDismiss) { Text("Close") } },
    )
}

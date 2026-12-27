package com.watch.app.feature.player

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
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
import com.watch.app.core.design.WatchIcon
import com.watch.app.core.design.WatchIcons
import com.watch.app.core.design.WatchTokens

@Composable
internal fun <T> PlayerOptionSelector(
    label: String,
    selected: T,
    selectedLabel: String,
    options: List<Pair<T, String>>,
    enabled: Boolean = true,
    onSelect: (T) -> Unit,
) {
    var expanded by remember { mutableStateOf(false) }
    Box {
        TextButton(
            onClick = { expanded = true },
            enabled = enabled && options.isNotEmpty(),
            modifier = Modifier.semantics { contentDescription = "$label, $selectedLabel" },
        ) {
            Text(selectedLabel, color = WatchTokens.colorTextPrimary)
            WatchIcon(WatchIcons.ArrowDown01, null, Modifier.padding(start = 2.dp), size = 16.dp)
        }
        DropdownMenu(expanded = expanded, onDismissRequest = { expanded = false },
            shape = RoundedCornerShape(10.dp), containerColor = WatchTokens.colorSurface) {
            options.forEach { (value, text) ->
                DropdownMenuItem(
                    text = { Text(text, color = WatchTokens.colorTextPrimary) },
                    onClick = { expanded = false; if (value != selected) onSelect(value) },
                    trailingIcon = if (value == selected) ({ WatchIcon(WatchIcons.Tick02, null, size = 18.dp) }) else null,
                )
            }
        }
    }
}

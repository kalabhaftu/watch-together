package com.watch.app.feature.rooms

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.material3.IconButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.watch.app.core.design.WatchIcon
import com.watch.app.core.design.WatchIcons
import com.watch.app.core.design.WatchTokens

@Composable
internal fun RoomCopyValueField(label: String, value: String, enabled: Boolean = true, onCopy: () -> Unit) {
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Text(label, color = WatchTokens.colorTextSecondary)
        Surface(shape = RoundedCornerShape(WatchTokens.radiusMedium), color = WatchTokens.colorBackground,
            border = BorderStroke(1.dp, WatchTokens.colorBorder)) {
            Row(Modifier.padding(start = 10.dp), verticalAlignment = Alignment.CenterVertically) {
                SelectionContainer(Modifier.weight(1f)) { Text(value, maxLines = 2, overflow = TextOverflow.Ellipsis) }
                IconButton(onClick = onCopy, enabled = enabled) { WatchIcon(WatchIcons.Copy01, "Copy $label") }
            }
        }
    }
}

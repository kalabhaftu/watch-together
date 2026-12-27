package com.watch.app.feature.player

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.watch.app.core.design.WatchIcon
import com.watch.app.core.design.WatchIcons
import com.watch.app.core.design.WatchTokens

@Composable
internal fun RoomVideoLinkField(value: String, onChange: (String) -> Unit, enabled: Boolean, modifier: Modifier = Modifier) {
    Surface(
        modifier = modifier,
        shape = RoundedCornerShape(WatchTokens.radiusMedium),
        color = WatchTokens.colorBackground,
        border = BorderStroke(1.dp, WatchTokens.colorBorder),
    ) {
        Row(Modifier.padding(horizontal = 10.dp, vertical = 12.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            WatchIcon(WatchIcons.Link01, null, size = 18.dp, tint = WatchTokens.colorTextSecondary)
            BasicTextField(
                value = value, onValueChange = onChange, enabled = enabled, singleLine = true,
                modifier = Modifier.weight(1f).semantics { contentDescription = "Search YouTube or paste a video link" },
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Text),
                textStyle = MaterialTheme.typography.bodyMedium.copy(color = WatchTokens.colorTextPrimary),
                cursorBrush = SolidColor(WatchTokens.colorTextPrimary),
                decorationBox = { inner ->
                    Box {
                        if (value.isEmpty()) Text("Search YouTube or paste a link", color = WatchTokens.colorTextMuted,
                            style = MaterialTheme.typography.bodyMedium, maxLines = 1)
                        inner()
                    }
                },
            )
        }
    }
}

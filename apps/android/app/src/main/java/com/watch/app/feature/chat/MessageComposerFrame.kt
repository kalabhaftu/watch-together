package com.watch.app.feature.chat

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsFocusedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.IconButton
import androidx.compose.material3.Surface
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.unit.dp
import com.watch.app.core.design.WatchIcon
import com.watch.app.core.design.WatchIcons
import com.watch.app.core.design.WatchTokens

/** A single input surface shared by room and direct-message composers. */
@Composable
fun MessageComposerFrame(content: @Composable RowScope.(MutableInteractionSource) -> Unit) {
    val interactionSource = remember { MutableInteractionSource() }
    val focused by interactionSource.collectIsFocusedAsState()
    Surface(
        shape = RoundedCornerShape(WatchTokens.radiusLarge),
        color = WatchTokens.colorElevated,
        border = BorderStroke(1.dp, if (focused) WatchTokens.colorFocus else WatchTokens.colorBorder),
    ) {
        Row(
            modifier = Modifier.padding(4.dp),
            verticalAlignment = Alignment.Bottom,
            horizontalArrangement = Arrangement.spacedBy(2.dp),
        ) { content(interactionSource) }
    }
}

@Composable
fun ComposerIconButton(
    icon: ImageVector,
    label: String,
    onClick: () -> Unit,
    enabled: Boolean = true,
    highlighted: Boolean = false,
    send: Boolean = false,
) {
    Surface(
        shape = CircleShape,
        color = when {
            send && enabled || highlighted -> WatchTokens.colorAction
            send -> WatchTokens.colorHover
            else -> Color.Transparent
        },
    ) {
        IconButton(onClick = onClick, enabled = enabled, modifier = Modifier.size(40.dp)) {
            WatchIcon(icon, label, size = 18.dp, tint = when {
                send && enabled || highlighted -> WatchTokens.colorActionText
                !enabled -> WatchTokens.colorTextMuted
                else -> WatchTokens.colorTextSecondary
            })
        }
    }
}

@Composable
fun ComposerEmojiButton(onClick: () -> Unit) {
    ComposerIconButton(WatchIcons.Smile, "Insert emoji", onClick)
}

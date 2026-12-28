package com.watch.app.feature.social

import androidx.compose.foundation.layout.Box
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.IconButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.unit.dp
import com.watch.app.core.design.WatchIcon
import com.watch.app.core.design.WatchIcons
import com.watch.app.core.design.WatchTokens
import com.watch.app.core.contracts.ReactionCount

/** Keep message actions in one compact menu, matching the web message controls. */
@Composable
internal fun DmMessageActions(
    own: Boolean,
    editing: Boolean,
    reactions: List<ReactionCount>,
    onReply: () -> Unit,
    onReact: (String, Boolean) -> Unit,
    onEdit: () -> Unit,
    onDelete: () -> Unit,
    pinned: Boolean = false,
    pinEnabled: Boolean = false,
    onTogglePin: (() -> Unit)? = null,
) {
    var menu by remember { mutableStateOf(false) }
    var pickingReaction by remember { mutableStateOf(false) }
    Box {
        IconButton(onClick = { menu = true }) {
            WatchIcon(WatchIcons.MoreHorizontal, contentDescription = "Message actions", size = 18.dp)
        }
        DropdownMenu(expanded = menu, onDismissRequest = { menu = false }) {
            DropdownMenuItem(text = { Text("Reply") }, onClick = { menu = false; onReply() })
            if (onTogglePin != null) {
                DropdownMenuItem(
                    text = { Text(if (pinned) "Unpin message" else "Pin message") },
                    enabled = pinEnabled,
                    onClick = { menu = false; onTogglePin() },
                )
            }
            DropdownMenuItem(text = { Text("Add reaction") }, onClick = {
                menu = false
                pickingReaction = true
            })
            if (own && !editing) {
                DropdownMenuItem(text = { Text("Edit") }, onClick = { menu = false; onEdit() })
                DropdownMenuItem(text = { Text("Delete", color = WatchTokens.colorError) }, onClick = {
                    menu = false
                    onDelete()
                })
            }
        }
        DropdownMenu(expanded = pickingReaction, onDismissRequest = { pickingReaction = false }) {
            DM_REACTION_EMOJIS.forEach { emoji ->
                val active = reactions.any { it.emoji == emoji && it.reactedByMe }
                DropdownMenuItem(
                    text = { Text(if (active) "$emoji · Remove reaction" else emoji) },
                    onClick = { pickingReaction = false; onReact(emoji, !active) },
                )
            }
        }
    }
}

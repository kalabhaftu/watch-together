package com.watch.app.feature.chat

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsFocusedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.unit.dp
import com.watch.app.core.design.WatchIcon
import com.watch.app.core.design.WatchIcons
import com.watch.app.core.design.WatchTokens

@Composable
internal fun RoomChatComposer(
    editor: MessageDraftEditor,
    onDraftChange: (String) -> Unit,
    onFocusChanged: (Boolean) -> Unit,
    onAttach: () -> Unit,
    canAttach: Boolean,
    playbackAvailable: Boolean,
    includePlaybackTime: Boolean,
    onPlaybackTimeChange: (Boolean) -> Unit,
    onEmoji: () -> Unit,
    onSend: () -> Unit,
    canSend: Boolean,
    modifier: Modifier = Modifier,
) {
    val interactionSource = remember { MutableInteractionSource() }
    val focused by interactionSource.collectIsFocusedAsState()
    var menuOpen by remember { mutableStateOf(false) }
    val remaining = MAX_MESSAGE_CODE_POINTS - editor.value.text.codePointCount(0, editor.value.text.length)
    Column(modifier.fillMaxWidth()) {
        BoxWithConstraints(Modifier.fillMaxWidth()) {
            val compact = maxWidth < 420.dp
            val compactAttach = compact && maxWidth < 340.dp && playbackAvailable
            Surface(
                shape = RoundedCornerShape(WatchTokens.radiusLarge),
                color = WatchTokens.colorElevated,
                border = BorderStroke(1.dp, if (focused) WatchTokens.colorFocus else WatchTokens.colorBorder),
            ) {
                Row(
                    Modifier.fillMaxWidth().padding(4.dp),
                    verticalAlignment = Alignment.Bottom,
                    horizontalArrangement = Arrangement.spacedBy(2.dp),
                ) {
                    if (!compactAttach) {
                        RoomComposerButton(WatchIcons.Paperclip, "Attach files", onAttach, enabled = canAttach)
                    }
                    MessageDraftField(
                        editor = editor, label = "Message or @mention", onChange = onDraftChange,
                        interactionSource = interactionSource, maxLines = 3,
                        modifier = Modifier.weight(1f).onFocusChanged { onFocusChanged(it.isFocused) },
                    )
                    if (playbackAvailable && !compact) {
                        RoomComposerButton(WatchIcons.TimeQuarter, "Include room playback time",
                            { onPlaybackTimeChange(!includePlaybackTime) }, selected = includePlaybackTime)
                    } else if (playbackAvailable) {
                        Box {
                            RoomComposerButton(WatchIcons.MoreHorizontal, "More message options", { menuOpen = true },
                                selected = includePlaybackTime)
                            DropdownMenu(expanded = menuOpen, onDismissRequest = { menuOpen = false }) {
                                if (compactAttach) {
                                    DropdownMenuItem(text = { Text("Attach files") }, enabled = canAttach,
                                        leadingIcon = { WatchIcon(WatchIcons.Paperclip, null) }, onClick = {
                                            menuOpen = false
                                            onAttach()
                                        })
                                }
                                DropdownMenuItem(
                                    text = { Text(if (includePlaybackTime) "Remove playback time" else "Include playback time") },
                                    leadingIcon = { WatchIcon(WatchIcons.TimeQuarter, null) },
                                    onClick = { menuOpen = false; onPlaybackTimeChange(!includePlaybackTime) },
                                )
                            }
                        }
                    }
                    RoomComposerButton(WatchIcons.Smile, "Insert emoji", onEmoji)
                    RoomComposerButton(WatchIcons.Sent, "Send message", onSend, enabled = canSend, send = true)
                }
            }
        }
        if (remaining <= 100) {
            Text(
                if (remaining == 1) "1 character left" else "$remaining characters left",
                modifier = Modifier.align(Alignment.End).padding(horizontal = 8.dp, vertical = 2.dp),
                style = MaterialTheme.typography.labelSmall,
                color = WatchTokens.colorTextMuted,
            )
        }
    }
}

@Composable
private fun RoomComposerButton(
    icon: ImageVector, label: String, onClick: () -> Unit,
    enabled: Boolean = true, selected: Boolean = false, send: Boolean = false,
) {
    val background = when {
        selected || (send && enabled) -> WatchTokens.colorAction
        send -> WatchTokens.colorHover
        else -> Color.Transparent
    }
    IconButton(
        onClick = onClick, enabled = enabled,
        modifier = Modifier.size(48.dp).background(background, CircleShape),
    ) {
        WatchIcon(icon, label, size = 20.dp, tint = when {
            selected || (send && enabled) -> WatchTokens.colorActionText
            !enabled -> WatchTokens.colorTextMuted
            else -> WatchTokens.colorTextSecondary
        })
    }
}

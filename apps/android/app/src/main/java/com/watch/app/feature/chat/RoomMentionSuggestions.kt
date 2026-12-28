package com.watch.app.feature.chat

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.watch.app.core.contracts.RoomMember
import com.watch.app.core.design.WatchTokens

private val mentionAtCursor = Regex("(?:^|\\s)@([A-Za-z0-9_]*)$")

/** Shows room members for the mention currently under the caret. */
@Composable
internal fun RoomMentionSuggestions(editor: MessageDraftEditor, members: List<RoomMember>, onChange: (String) -> Unit) {
    val value = editor.value
    if (!value.selection.collapsed || value.composition != null) return
    val cursor = value.selection.end.coerceIn(0, value.text.length)
    val match = mentionAtCursor.find(value.text.substring(0, cursor)) ?: return
    val query = match.groupValues[1]
    val matches = members.filter {
        it.username.contains(query, ignoreCase = true) || it.displayName.startsWith(query, ignoreCase = true)
    }.take(8)
    if (matches.isEmpty()) return
    Surface(color = WatchTokens.colorElevated, shape = MaterialTheme.shapes.medium) {
        Column(Modifier.fillMaxWidth().heightIn(max = 168.dp).verticalScroll(rememberScrollState()),
            verticalArrangement = Arrangement.spacedBy(2.dp)) {
            matches.forEach { member ->
                Column(Modifier.fillMaxWidth().clickable {
                    editor.replaceRange(cursor - query.length - 1, cursor, "@${member.username} ", onChange)
                }.padding(horizontal = 12.dp, vertical = 8.dp)) {
                    Text(member.displayName, style = MaterialTheme.typography.bodyMedium, color = WatchTokens.colorTextPrimary)
                    Text("@${member.username}", style = MaterialTheme.typography.bodySmall, color = WatchTokens.colorTextSecondary)
                }
            }
        }
    }
}

package com.watch.app.feature.chat

import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.compose.ui.text.TextRange
import androidx.compose.ui.text.input.TextFieldValue
import androidx.compose.ui.text.style.TextOverflow
import com.watch.app.core.design.WatchTokens

internal const val MAX_MESSAGE_CODE_POINTS = 2_000

/** Keeps the caret and selection when inserting an emoji into a message. */
class MessageDraftEditor(initial: String) {
    var value by mutableStateOf(TextFieldValue(initial, TextRange(initial.length)))
        private set

    fun update(next: TextFieldValue, onChange: (String) -> Unit) {
        if (next.text.codePointCount(0, next.text.length) > MAX_MESSAGE_CODE_POINTS) return
        value = next
        onChange(next.text)
    }

    fun insert(emoji: String, onChange: (String) -> Unit) {
        val selection = value.selection
        val text = value.text.replaceRange(selection.min, selection.max, emoji)
        update(TextFieldValue(text, TextRange(selection.min + emoji.length)), onChange)
    }

    fun replaceRange(start: Int, end: Int, replacement: String, onChange: (String) -> Unit) {
        if (start !in 0..end || end > value.text.length) return
        val text = value.text.replaceRange(start, end, replacement)
        update(TextFieldValue(text, TextRange(start + replacement.length)), onChange)
    }

    fun sync(text: String) {
        if (value.text != text) value = TextFieldValue(text, TextRange(text.length))
    }
}

@Composable
fun rememberMessageDraftEditor(draft: String): MessageDraftEditor {
    val editor = remember { MessageDraftEditor(draft) }
    LaunchedEffect(draft) { editor.sync(draft) }
    return editor
}

@Composable
fun MessageDraftField(
    editor: MessageDraftEditor,
    label: String,
    onChange: (String) -> Unit,
    interactionSource: MutableInteractionSource,
    modifier: Modifier = Modifier,
    maxLines: Int = 4,
) {
    BasicTextField(
        value = editor.value,
        onValueChange = { editor.update(it, onChange) },
        modifier = modifier.semantics { contentDescription = label },
        maxLines = maxLines,
        textStyle = MaterialTheme.typography.bodyMedium.copy(color = WatchTokens.colorTextPrimary),
        cursorBrush = SolidColor(WatchTokens.colorTextPrimary),
        interactionSource = interactionSource,
        decorationBox = { inner ->
            Box(Modifier.padding(horizontal = 4.dp, vertical = 10.dp)) {
                if (editor.value.text.isEmpty()) {
                    Text(label, maxLines = 1, overflow = TextOverflow.Ellipsis, color = WatchTokens.colorTextMuted, style = MaterialTheme.typography.bodyMedium)
                }
                inner()
            }
        },
    )
}

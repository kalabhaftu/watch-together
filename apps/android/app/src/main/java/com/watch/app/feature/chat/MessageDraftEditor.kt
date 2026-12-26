package com.watch.app.feature.chat

import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.TextRange
import androidx.compose.ui.text.input.TextFieldValue
import com.watch.app.core.design.WatchTokens

/** Keeps the caret and selection when inserting an emoji into a message. */
class MessageDraftEditor(initial: String) {
    var value by mutableStateOf(TextFieldValue(initial, TextRange(initial.length)))
        private set

    fun update(next: TextFieldValue, onChange: (String) -> Unit) {
        if (next.text.codePointCount(0, next.text.length) > 2_000) return
        value = next
        onChange(next.text)
    }

    fun insert(emoji: String, onChange: (String) -> Unit) {
        val selection = value.selection
        val text = value.text.replaceRange(selection.min, selection.max, emoji)
        update(TextFieldValue(text, TextRange(selection.min + emoji.length)), onChange)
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
    modifier: Modifier = Modifier,
    maxLines: Int = 4,
) {
    OutlinedTextField(
        value = editor.value,
        onValueChange = { editor.update(it, onChange) },
        label = { Text(label) },
        modifier = modifier,
        maxLines = maxLines,
        textStyle = MaterialTheme.typography.bodyLarge.copy(color = WatchTokens.colorTextPrimary),
        shape = RoundedCornerShape(WatchTokens.radiusMedium),
        colors = OutlinedTextFieldDefaults.colors(
            focusedBorderColor = WatchTokens.colorFocus,
            unfocusedBorderColor = WatchTokens.colorBorder,
            focusedContainerColor = WatchTokens.colorBackground,
            unfocusedContainerColor = WatchTokens.colorBackground,
            focusedTextColor = WatchTokens.colorTextPrimary,
            unfocusedTextColor = WatchTokens.colorTextPrimary,
        ),
    )
}

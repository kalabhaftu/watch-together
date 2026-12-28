package com.watch.app.feature.catalog

import android.view.KeyEvent
import androidx.compose.foundation.focusable
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.input.key.onPreviewKeyEvent

internal val pianoShortcuts = mapOf(
    'z' to 0, 's' to 1, 'x' to 2, 'd' to 3, 'c' to 4, 'f' to 5, 'g' to 6, 'b' to 7,
    'h' to 8, 'n' to 9, 'j' to 10, 'm' to 11, 'q' to 12, '2' to 13, 'w' to 14,
    '3' to 15, 'e' to 16, 'r' to 17, '5' to 18, 't' to 19, '6' to 20, 'y' to 21, '7' to 22, 'u' to 23,
)

@Composable
internal fun Modifier.pianoKeyboardFocus(
    requester: FocusRequester, enabled: Boolean, rowBase: Int, first: Int, end: Int,
    row: Int, rowCount: Int, octave: Int, onRow: (Int) -> Unit, onOctave: (Int) -> Unit, onNote: (Int) -> Unit,
): Modifier {
    val held = remember { mutableSetOf<Int>() }
    val note by rememberUpdatedState(onNote)
    val selectRow by rememberUpdatedState(onRow)
    val selectOctave by rememberUpdatedState(onOctave)
    LaunchedEffect(rowBase) { held.clear() }
    return this.focusRequester(requester).onFocusChanged { if (!it.hasFocus) held.clear() }
        .onPreviewKeyEvent { event ->
            val key = event.nativeKeyEvent
            if (!enabled || key.isCtrlPressed || key.isAltPressed || key.isMetaPressed) return@onPreviewKeyEvent false
            val code = key.keyCode
            val direction = when (code) {
                KeyEvent.KEYCODE_DPAD_LEFT -> { if (key.action == KeyEvent.ACTION_DOWN && key.repeatCount == 0) selectOctave((octave - 1).coerceAtLeast(0)); true }
                KeyEvent.KEYCODE_DPAD_RIGHT -> { if (key.action == KeyEvent.ACTION_DOWN && key.repeatCount == 0) selectOctave((octave + 1).coerceAtMost(7)); true }
                KeyEvent.KEYCODE_DPAD_UP -> { if (key.action == KeyEvent.ACTION_DOWN && key.repeatCount == 0) selectRow((row - 1).coerceAtLeast(0)); true }
                KeyEvent.KEYCODE_DPAD_DOWN -> { if (key.action == KeyEvent.ACTION_DOWN && key.repeatCount == 0) selectRow((row + 1).coerceAtMost(rowCount - 1)); true }
                else -> false
            }
            if (direction) return@onPreviewKeyEvent true
            val char = when (code) {
                in KeyEvent.KEYCODE_A..KeyEvent.KEYCODE_Z -> ('a'.code + code - KeyEvent.KEYCODE_A).toChar()
                in KeyEvent.KEYCODE_0..KeyEvent.KEYCODE_9 -> ('0'.code + code - KeyEvent.KEYCODE_0).toChar()
                else -> return@onPreviewKeyEvent false
            }
            val pitch = rowBase + (pianoShortcuts[char] ?: return@onPreviewKeyEvent false)
            if (pitch !in first until end) return@onPreviewKeyEvent false
            if (key.action == KeyEvent.ACTION_UP) held.remove(code)
            else if (key.action == KeyEvent.ACTION_DOWN && held.add(code)) note(pitch)
            true
        }.focusable(enabled)
}

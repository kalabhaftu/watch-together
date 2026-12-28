package com.watch.app.feature.rooms

import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.ime
import androidx.compose.runtime.Composable
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.Dp

/** Preserve the room's layout while the keyboard temporarily reduces the viewport. */
@Composable
internal fun rememberRoomContentHeight(viewportHeight: Dp): Dp {
    val density = LocalDensity.current
    val keyboardVisible = WindowInsets.ime.getBottom(density) > 0
    var unobscuredHeight by remember { mutableStateOf(viewportHeight) }
    SideEffect {
        if (!keyboardVisible && unobscuredHeight != viewportHeight) unobscuredHeight = viewportHeight
    }
    return if (keyboardVisible) unobscuredHeight else viewportHeight
}

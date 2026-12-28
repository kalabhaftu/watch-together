package com.watch.app.feature.player

import android.app.Activity
import android.content.Context
import android.content.ContextWrapper
import android.graphics.Rect
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.boundsInWindow
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.platform.LocalContext
import kotlin.math.roundToInt

@Composable
internal fun Modifier.pipSourceBounds(enabled: Boolean): Modifier {
    val activity = LocalContext.current.findPipActivity()
    if (!enabled || activity == null) return this
    return onGloballyPositioned { coordinates ->
        val bounds = coordinates.boundsInWindow()
        PipHelper.updateSourceBounds(activity, Rect(
            bounds.left.roundToInt(), bounds.top.roundToInt(),
            bounds.right.roundToInt(), bounds.bottom.roundToInt(),
        ))
    }
}

internal fun Context.findPipActivity(): Activity? {
    var current: Context = this
    while (current is ContextWrapper) {
        if (current is Activity) return current
        val base = current.baseContext
        if (base === current) return null
        current = base
    }
    return current as? Activity
}

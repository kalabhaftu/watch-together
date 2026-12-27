package com.watch.app.feature.call

import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.platform.LocalWindowInfo
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner

/** Release a held microphone when the control loses focus or leaves composition. */
@Composable
internal fun CallPushToTalkSafety(callManager: LiveKitCallManager) {
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    val focused = LocalWindowInfo.current.isWindowFocused
    LaunchedEffect(focused, callManager) {
        if (!focused) callManager.setPushToTalkPressed(false)
    }
    DisposableEffect(lifecycle, callManager) {
        val observer = LifecycleEventObserver { _, event ->
            if (event == Lifecycle.Event.ON_PAUSE || event == Lifecycle.Event.ON_STOP) {
                callManager.setPushToTalkPressed(false)
            }
        }
        lifecycle.addObserver(observer)
        onDispose {
            lifecycle.removeObserver(observer)
            callManager.setPushToTalkPressed(false)
        }
    }
}

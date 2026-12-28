package com.watch.app.feature.shell

import android.view.Window
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import com.watch.app.core.design.WatchColors
import com.watch.app.core.design.WatchSecondaryButton
import com.watch.app.core.design.WatchSurfaceCard
import com.watch.app.core.performance.WindowFrameMonitor
import com.watch.app.core.performance.WindowFrameSnapshot
import java.util.Locale

@Composable
internal fun AndroidFrameDiagnosticsCard(window: Window) {
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    var enabled by remember { mutableStateOf(false) }
    var snapshot by remember { mutableStateOf<WindowFrameSnapshot?>(null) }

    DisposableEffect(window, lifecycle, enabled) {
        var monitor: WindowFrameMonitor? = null
        fun start() {
            if (monitor != null) return
            snapshot = null
            monitor = WindowFrameMonitor(window) { snapshot = it }
        }
        fun stop() {
            monitor?.close()
            monitor = null
        }
        val observer = LifecycleEventObserver { _, event ->
            when (event) {
                Lifecycle.Event.ON_START -> if (enabled) start()
                Lifecycle.Event.ON_STOP -> stop()
                else -> Unit
            }
        }
        if (enabled) {
            lifecycle.addObserver(observer)
            if (lifecycle.currentState.isAtLeast(Lifecycle.State.STARTED)) start()
        }
        onDispose {
            lifecycle.removeObserver(observer)
            stop()
        }
    }

    WatchSurfaceCard {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text("App performance", style = MaterialTheme.typography.titleMedium)
            Text(
                "Measure window frame timing while this screen is visible. Results stay on this device.",
                style = MaterialTheme.typography.bodySmall,
                color = WatchColors.textSecondary,
            )
            WatchSecondaryButton(
                text = if (enabled) "Stop measurement" else "Measure performance",
                onClick = {
                    enabled = !enabled
                    if (!enabled) snapshot = null
                },
            )
            if (enabled) {
                val result = snapshot
                if (result == null) {
                    Text("Waiting for frame reports.", style = MaterialTheme.typography.bodySmall)
                } else {
                    Text("Frames measured: ${result.frames}")
                    Text("Average frame: ${formatFrameMs(result.averageMs)}")
                    Text("Longest frame: ${formatFrameMs(result.longestMs)}")
                    Text("Frames past deadline: ${result.framesPastDeadline ?: "Unavailable"}")
                    Text("Dropped reports: ${result.droppedReports}")
                }
            }
        }
    }
}

private fun formatFrameMs(value: Double): String = String.format(Locale.getDefault(), "%.1f ms", value)

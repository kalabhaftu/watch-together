package com.watch.app.core.performance

import android.os.Build
import android.os.Handler
import android.os.HandlerThread
import android.os.Looper
import android.os.SystemClock
import android.view.FrameMetrics
import android.view.Window

data class WindowFrameSnapshot(
    val frames: Long,
    val averageMs: Double,
    val longestMs: Double,
    val framesPastDeadline: Long?,
    val droppedReports: Long,
)

/** Collects window frame timings locally while the diagnostics screen is visible. */
class WindowFrameMonitor(
    private val window: Window,
    private val publish: (WindowFrameSnapshot) -> Unit,
) {
    private val worker = HandlerThread("WatchFrameMetrics").apply { start() }
    private val main = Handler(Looper.getMainLooper())
    @Volatile private var active = true
    private var frames = 0L
    private var totalNs = 0.0
    private var longestNs = 0L
    private var lateFrames = 0L
    private var hasDeadline = false
    private var dropped = 0L
    private var lastPublished = 0L

    private val listener = Window.OnFrameMetricsAvailableListener { _, metrics, droppedReports ->
        if (active) {
            val duration = metrics.getMetric(FrameMetrics.TOTAL_DURATION)
            dropped += droppedReports
            if (duration >= 0) {
                frames++
                totalNs += duration
                longestNs = maxOf(longestNs, duration)
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    val deadline = metrics.getMetric(FrameMetrics.DEADLINE)
                    if (deadline > 0) {
                        hasDeadline = true
                        if (duration > deadline) lateFrames++
                    }
                }
                val now = SystemClock.elapsedRealtime()
                if (frames == 1L || now - lastPublished >= 1_000L) {
                    lastPublished = now
                    val snapshot = WindowFrameSnapshot(
                        frames, totalNs / frames / 1_000_000.0, longestNs / 1_000_000.0,
                        lateFrames.takeIf { hasDeadline }, dropped,
                    )
                    main.post { if (active) publish(snapshot) }
                }
            }
        }
    }

    init {
        window.addOnFrameMetricsAvailableListener(listener, Handler(worker.looper))
    }

    /** Call on the main thread when measurement stops or the screen leaves the foreground. */
    fun close() {
        if (!active) return
        active = false
        window.removeOnFrameMetricsAvailableListener(listener)
        worker.quitSafely()
    }
}

package com.watch.app.feature.library

import android.os.SystemClock
import com.watch.app.BuildConfig
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock

/** Writes in order, including the last valid position when the player closes. */
internal class PrivatePlaybackHistoryRecorder(
    private val repository: MediaLibraryRepository,
    private val accountId: String,
    assetId: String,
    title: String,
) {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private val mutex = Mutex()
    private val source = "${BuildConfig.WEB_ORIGIN}/media-library/playback/${assetId.lowercase()}"
    private val title = title.substringBeforeLast('.').filterNot { it.isISOControl() }.trim().take(120).trim()
        .ifBlank { "Private library video" }
    private var lastSavedAt = 0L

    fun record(positionMs: Long, durationMs: Long, force: Boolean = false, closing: Boolean = false) {
        if (durationMs <= 0 || durationMs > 604_800_000L || positionMs !in 0..604_800_000L) {
            if (closing) scope.cancel()
            return
        }
        val now = SystemClock.elapsedRealtime()
        if (!force && lastSavedAt != 0L && now - lastSavedAt < 30_000L) return
        lastSavedAt = now
        scope.launch {
            try {
                mutex.withLock {
                    runCatching { repository.recordWatchHistory(accountId, source, title, positionMs.coerceAtMost(durationMs), durationMs) }
                }
            } finally {
                if (closing) scope.cancel()
            }
        }
    }
}

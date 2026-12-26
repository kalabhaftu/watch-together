package com.watch.app.feature.player

import com.watch.app.core.contracts.PlaybackSnapshot
import com.watch.app.core.contracts.RecordWatchHistoryRequest
import com.watch.app.core.network.WatchHttpClient
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.launch

/** Records URL playback at bounded intervals for the current signed-in account. */
internal class PlaybackHistoryRecorder(
    private val http: WatchHttpClient,
    private val scope: CoroutineScope,
    private val accountId: () -> String?,
) {
    private var lastSavedMs = 0L

    fun record(snapshot: PlaybackSnapshot?, positionMs: Long, durationMs: Long) {
        if (snapshot?.source?.kind != "url" || durationMs <= 0L) return
        val url = snapshot.source.url ?: return
        val account = accountId()?.lowercase() ?: return
        val now = System.currentTimeMillis()
        if (now - lastSavedMs < 30_000L) return
        lastSavedMs = now
        scope.launch {
            runCatching {
                http.postJson<RecordWatchHistoryRequest, Unit>(
                    "/watch-history",
                    RecordWatchHistoryRequest(account, url, snapshot.title, positionMs, durationMs),
                )
            }
        }
    }
}

package com.watch.app.feature.home

import android.os.SystemClock

/** Keeps a short-lived dashboard for the active viewer while a fresh response is requested. */
internal class HomeDashboardCache {
    private var viewerId: String? = null
    private var entry: HomeDashboardState? = null
    private var savedAt = 0L

    @Synchronized
    fun read(viewer: String): HomeDashboardState? {
        if (viewerId != viewer) {
            viewerId = viewer
            entry = null
        }
        if (SystemClock.elapsedRealtime() - savedAt > 120_000L) entry = null
        return entry
    }

    @Synchronized
    fun write(viewer: String, state: HomeDashboardState) {
        if (viewerId != viewer || state.healthOk != true || state.error != null) return
        entry = state
        savedAt = SystemClock.elapsedRealtime()
    }

    @Synchronized
    fun clear(viewer: String) {
        if (viewerId == viewer) entry = null
    }
}

package com.watch.app.feature.home

/** Keeps the active viewer's dashboard in memory while a fresh response is requested. */
internal class HomeDashboardCache {
    private var viewerId: String? = null
    private var entry: HomeDashboardState? = null

    @Synchronized
    fun read(viewer: String): HomeDashboardState? {
        if (viewerId != viewer) {
            viewerId = viewer
            entry = null
        }
        return entry
    }

    @Synchronized
    fun write(viewer: String, state: HomeDashboardState) {
        if (viewerId != viewer || state.healthOk != true || state.error != null) return
        entry = state
    }

    @Synchronized
    fun clear() {
        viewerId = null
        entry = null
    }
}

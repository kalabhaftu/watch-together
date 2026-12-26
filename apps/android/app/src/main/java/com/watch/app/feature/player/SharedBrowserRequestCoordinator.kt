package com.watch.app.feature.player

/** Coordinates main-thread requests so stale status reads cannot undo user actions. */
internal class SharedBrowserRequestCoordinator {
    private var version = 0L
    private var refreshing = false
    private var mutating = false

    fun beginRefresh(): Long? {
        if (refreshing || mutating) return null
        refreshing = true
        return ++version
    }

    fun beginMutation(): Long? {
        if (mutating) return null
        mutating = true
        refreshing = false
        return ++version
    }

    fun isCurrent(request: Long) = request == version
    fun finishRefresh(request: Long) { if (isCurrent(request)) refreshing = false }
    fun finishMutation(request: Long) { if (isCurrent(request)) mutating = false }
    fun invalidate() { version++; refreshing = false; mutating = false }
}

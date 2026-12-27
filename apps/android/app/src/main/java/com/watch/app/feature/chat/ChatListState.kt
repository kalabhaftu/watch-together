package com.watch.app.feature.chat

import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.lazy.LazyListPrefetchStrategy
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import com.watch.app.core.performance.LocalDevicePerformancePreferences

/** Avoid preparing off-screen messages when the device requests low-memory mode. */
@OptIn(ExperimentalFoundationApi::class)
@Composable
internal fun rememberChatListState(): LazyListState {
    val lowMemoryMode = LocalDevicePerformancePreferences.current.lowMemoryMode
    val prefetch = remember(lowMemoryMode) { LazyListPrefetchStrategy(if (lowMemoryMode) 0 else 1) }
    return rememberLazyListState(prefetchStrategy = prefetch)
}

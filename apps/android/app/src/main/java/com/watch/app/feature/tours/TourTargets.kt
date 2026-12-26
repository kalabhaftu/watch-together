package com.watch.app.feature.tours

import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.relocation.BringIntoViewRequester
import androidx.compose.foundation.relocation.bringIntoViewRequester
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.composed
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.layout.boundsInRoot
import androidx.compose.ui.layout.onGloballyPositioned

internal class TourTargets {
    val bounds = mutableStateMapOf<TourTarget, Rect>()
    var active by mutableStateOf<TourTarget?>(null)
}

internal val LocalTourTargets = compositionLocalOf<TourTargets?> { null }

/** Registers the actual interface element for highlighting and scroll-into-view. */
@OptIn(ExperimentalFoundationApi::class)
fun Modifier.tourTarget(target: TourTarget): Modifier = composed {
    val targets = LocalTourTargets.current
    if (targets == null) return@composed this
    val requester = remember { BringIntoViewRequester() }
    DisposableEffect(targets, target) {
        onDispose { targets.bounds.remove(target) }
    }
    LaunchedEffect(targets.active == target) {
        if (targets.active == target) requester.bringIntoView()
    }
    this.bringIntoViewRequester(requester).onGloballyPositioned { coordinates ->
        targets.bounds[target] = coordinates.boundsInRoot()
    }
}

/** Optional scroll hook for targets in lazy lists that have not been composed yet. */
@Composable
fun TourScrollEffect(onTargetRequested: suspend (TourTarget) -> Unit) {
    val target = LocalTourTargets.current?.active
    val callback by rememberUpdatedState(onTargetRequested)
    LaunchedEffect(target) { if (target != null) callback(target) }
}

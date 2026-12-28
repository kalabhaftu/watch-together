package com.watch.app.feature.tours

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.graphics.ClipOp
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.clipPath
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.boundsInRoot
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.paneTitle
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.watch.app.core.design.WatchColors
import com.watch.app.core.design.WatchPrimaryButton
import com.watch.app.core.design.WatchSecondaryButton
import com.watch.app.core.design.WatchTokens
import kotlinx.coroutines.flow.first

/** Hosts an account-scoped, skippable guide over the actual screen content. */
@Composable
fun ProductTourHost(
    kind: TourKind,
    accountId: String,
    roomId: String? = null,
    enabled: Boolean = true,
    replayRequest: Int = 0,
    content: @Composable () -> Unit,
) {
    val context = LocalContext.current
    val preferences = remember(context) { TourPreferences(context) }
    val targets = remember(kind, accountId, roomId) { TourTargets() }
    val steps = remember(kind) { tourSteps(kind) }
    var open by remember(kind, accountId, roomId) { mutableStateOf(false) }
    var step by remember(kind, accountId, roomId) { mutableIntStateOf(0) }
    var handledReplay by remember(kind, accountId, roomId) { mutableIntStateOf(0) }
    var rootBounds by remember { mutableStateOf(Rect.Zero) }

    LaunchedEffect(kind, accountId, roomId, enabled, replayRequest) {
        open = false
        if (enabled && accountId.isNotBlank()) {
            snapshotFlow { targets.bounds[steps.first().target] }
                .first { it != null && it.width > 0 && it.height > 0 }
            if (kind == TourKind.ROOM && roomId != null) preferences.rememberRoom(accountId, roomId)
            val replay = preferences.consumeReplay(accountId, kind) || replayRequest != handledReplay
            handledReplay = replayRequest
            if (replay || !preferences.hasSeen(accountId, kind)) {
                step = 0
                open = true
            }
        }
    }

    fun finish() {
        preferences.markSeen(accountId, kind)
        open = false
    }

    val showing = open && enabled
    SideEffect { targets.active = if (showing) steps[step].target else null }
    BackHandler(enabled = showing) { finish() }
    CompositionLocalProvider(LocalTourTargets provides targets) {
        Box(Modifier.fillMaxSize().onGloballyPositioned { rootBounds = it.boundsInRoot() }) {
            Box(Modifier.fillMaxSize().then(if (showing) Modifier.clearAndSetSemantics { } else Modifier)) {
                content()
            }
            if (showing) {
                val bounds = targets.bounds[steps[step].target]?.takeIf { it.width > 0 && it.height > 0 }
                TourOverlay(
                    step = steps[step], index = step, count = steps.size,
                    target = bounds?.translate(-rootBounds.left, -rootBounds.top),
                    onFinish = ::finish,
                    onBack = { if (step > 0) step-- },
                    onNext = { if (step == steps.lastIndex) finish() else step++ },
                )
            }
        }
    }
}

@Composable
private fun TourOverlay(
    step: TourStep, index: Int, count: Int, target: Rect?,
    onFinish: () -> Unit, onBack: () -> Unit, onNext: () -> Unit,
) {
    var height by remember { mutableStateOf(0f) }
    Box(Modifier.fillMaxSize().onGloballyPositioned { height = it.size.height.toFloat() }) {
        Canvas(Modifier.fillMaxSize()) {
            val bounds = target?.inflate(4.dp.toPx())
            if (bounds == null || bounds.right <= 0 || bounds.bottom <= 0 || bounds.left >= size.width || bounds.top >= size.height) {
                drawRect(Color.Black.copy(alpha = 0.72f))
            } else {
                val radius = 10.dp.toPx()
                val path = Path().apply { addRoundRect(androidx.compose.ui.geometry.RoundRect(bounds, CornerRadius(radius))) }
                clipPath(path, ClipOp.Difference) { drawRect(Color.Black.copy(alpha = 0.72f)) }
                drawRoundRect(
                    color = WatchTokens.colorAccent, topLeft = Offset(bounds.left, bounds.top),
                    size = bounds.size, cornerRadius = CornerRadius(radius), style = Stroke(2.dp.toPx()),
                )
            }
        }
        Box(Modifier.fillMaxSize().pointerInput(Unit) { detectTapGestures { } })
        val align = if (target != null && target.center.y > height * 0.55f) Alignment.TopCenter else Alignment.BottomCenter
        Column(
            Modifier.align(align).padding(16.dp).widthIn(max = 440.dp).fillMaxWidth()
                .background(WatchTokens.colorElevated, RoundedCornerShape(16.dp))
                .border(1.dp, WatchTokens.colorBorder, RoundedCornerShape(16.dp))
                .semantics { paneTitle = "Product tour"; liveRegion = LiveRegionMode.Polite }
                .verticalScroll(rememberScrollState()).padding(18.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Text("Step ${index + 1} of $count", color = WatchColors.textMuted, style = MaterialTheme.typography.labelMedium)
            Text(step.title, color = WatchTokens.colorTextPrimary, style = MaterialTheme.typography.titleLarge)
            Text(step.description, color = WatchColors.textSecondary, style = MaterialTheme.typography.bodyMedium)
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                WatchSecondaryButton("Skip tour", onFinish)
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    if (index > 0) WatchSecondaryButton("Back", onBack)
                    WatchPrimaryButton(if (index == count - 1) "Done" else "Next", onNext)
                }
            }
        }
    }
}

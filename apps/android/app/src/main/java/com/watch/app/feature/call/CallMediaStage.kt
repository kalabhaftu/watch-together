package com.watch.app.feature.call

import com.watch.app.core.design.WatchColors

import android.view.ViewGroup
import android.widget.FrameLayout
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import com.watch.app.core.design.WatchIcon
import com.watch.app.core.design.WatchIcons
import com.watch.app.core.design.WatchPrimaryButton
import com.watch.app.core.design.WatchSurfaceCard
import com.watch.app.core.design.WatchTokens
import io.livekit.android.renderer.TextureViewRenderer
import io.livekit.android.room.Room
import livekit.org.webrtc.RendererCommon

@Composable
fun CallMediaStage(
    callManager: LiveKitCallManager,
    onRequestJoinCall: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val state by callManager.state.collectAsState()
    val room = callManager.currentRoom
    val tiles = state.videoTiles.sortedWith(compareBy<CallVideoTile> { !it.isScreenShare }.thenBy { !it.isLocal })
    val tileKeys = tiles.map { it.key }.toSet()
    var focusedKey by remember { mutableStateOf<String?>(null) }
    var fullscreenKey by remember { mutableStateOf<String?>(null) }
    var previousKeys by remember { mutableStateOf(emptySet<String>()) }
    LaunchedEffect(tileKeys) {
        if (tileKeys.any { it !in previousKeys } || focusedKey?.let { it !in tileKeys } == true) focusedKey = null
        if (fullscreenKey?.let { it !in tileKeys } == true) fullscreenKey = null
        previousKeys = tileKeys
    }

    Box(
        modifier = modifier
            .fillMaxWidth()
            .aspectRatio(16f / 9f)
            .clip(RoundedCornerShape(12.dp))
            .background(Color(0xFF070707)),
        contentAlignment = Alignment.Center,
    ) {
        when {
            state.status != CallConnectionStatus.CONNECTED || room == null -> {
                Column(
                    modifier = Modifier.padding(20.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    WatchIcon(
                        WatchIcons.ComputerVideo,
                        contentDescription = null,
                        size = 32.dp,
                        tint = WatchColors.textSecondary,
                    )
                    Text("Call media stage", style = MaterialTheme.typography.titleMedium)
                    val activeCount = state.roomCallState?.participants?.size ?: 0
                    Text(
                        text = if (state.status == CallConnectionStatus.RECONNECTING) {
                            "Reconnecting to the call…"
                        } else if (activeCount > 0) {
                            "$activeCount participant${if (activeCount == 1) "" else "s"} in the call right now."
                        } else {
                            "Join the room call to view shared screens and cameras."
                        },
                        style = MaterialTheme.typography.bodySmall,
                        color = WatchColors.textSecondary,
                    )
                    if (state.roomCallState?.available != false && state.status != CallConnectionStatus.RECONNECTING) {
                        WatchPrimaryButton(
                            text = if (state.status == CallConnectionStatus.CONNECTING) "Connecting…" else "Join call",
                            busy = state.status == CallConnectionStatus.CONNECTING,
                            leadingIcon = WatchIcons.Call02,
                            onClick = onRequestJoinCall,
                        )
                    }
                }
            }
            state.videoTiles.isEmpty() -> {
                Column(
                    modifier = Modifier.padding(20.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    WatchIcon(
                        WatchIcons.UserGroup,
                        contentDescription = null,
                        size = 28.dp,
                        tint = WatchColors.textSecondary,
                    )
                    Text("Audio call connected", style = MaterialTheme.typography.titleMedium)
                    Text(
                        text = "${state.participants.size} in call · No camera or screen share active.",
                        style = MaterialTheme.typography.bodySmall,
                        color = WatchColors.textSecondary,
                    )
                }
            }
            else -> {
                val focused = tiles.firstOrNull { it.key == focusedKey }
                val primary = focused ?: tiles.first()
                val secondary = if (focused != null) emptyList() else tiles.drop(1)
                Column(modifier = Modifier.fillMaxSize()) {
                    Box(modifier = Modifier.weight(1f).fillMaxWidth()) {
                        CallMediaTileCard(
                            room = room,
                            tile = primary,
                            focused = focused != null,
                            onToggleFocus = { focusedKey = if (focused == null) primary.key else null },
                            onFullscreen = { fullscreenKey = primary.key },
                            onToggleMute = if (primary.isLocal) null else ({
                                val participant = state.participants.firstOrNull { it.identity == primary.identity }
                                callManager.setParticipantVolume(primary.identity, if ((participant?.localVolume ?: 1f) > 0f) 0f else 1f)
                            }),
                            muted = state.participants.firstOrNull { it.identity == primary.identity }?.localVolume == 0f,
                            modifier = Modifier.fillMaxSize(),
                        )
                    }
                    if (secondary.isNotEmpty()) {
                        LazyRow(
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(84.dp)
                                .background(Color(0xFF0A0A0A)),
                            contentPadding = PaddingValues(6.dp),
                            horizontalArrangement = Arrangement.spacedBy(6.dp),
                        ) {
                            items(secondary, key = { it.key }) { tile ->
                                CallMediaTileCard(
                                    room = room,
                                    tile = tile,
                                    focused = false,
                                    thumbnail = true,
                                    onToggleFocus = { focusedKey = tile.key },
                                    onFullscreen = { fullscreenKey = tile.key },
                                    modifier = Modifier
                                        .aspectRatio(16f / 9f)
                                        .clip(RoundedCornerShape(8.dp)),
                                )
                            }
                        }
                    }
                }
            }
        }
    }
    val fullscreenTile = tiles.firstOrNull { it.key == fullscreenKey }
    if (room != null && fullscreenTile != null) {
        FullscreenCallTile(room, fullscreenTile, onDismiss = { fullscreenKey = null })
    }
}

@Composable
fun LiveKitVideoTileView(
    room: Room,
    tile: CallVideoTile,
    modifier: Modifier = Modifier,
    fit: Boolean = tile.isScreenShare,
) {
    Surface(
        modifier = modifier,
        color = Color(0xFF0B0B0B),
        border = BorderStroke(1.dp, WatchTokens.colorBorder),
    ) {
        Box(modifier = Modifier.fillMaxSize()) {
            val rendererHolder = androidx.compose.runtime.remember(tile.key) {
                arrayOfNulls<TextureViewRenderer>(1)
            }

            AndroidView(
                factory = { ctx ->
                    TextureViewRenderer(ctx).apply {
                        layoutParams = FrameLayout.LayoutParams(
                            ViewGroup.LayoutParams.MATCH_PARENT,
                            ViewGroup.LayoutParams.MATCH_PARENT,
                        )
                        room.initVideoRenderer(this)
                        setScalingType(
                            if (fit) {
                                RendererCommon.ScalingType.SCALE_ASPECT_FIT
                            } else {
                                RendererCommon.ScalingType.SCALE_ASPECT_FILL
                            },
                        )
                        setMirror(tile.mirror)
                        tile.track.addRenderer(this)
                        rendererHolder[0] = this
                    }
                },
                update = { view ->
                    view.setMirror(tile.mirror)
                },
                modifier = Modifier.fillMaxSize(),
            )

            DisposableEffect(tile.key, tile.track) {
                onDispose {
                    rendererHolder[0]?.let { renderer ->
                        runCatching { tile.track.removeRenderer(renderer) }
                        runCatching { renderer.release() }
                        rendererHolder[0] = null
                    }
                }
            }

            Surface(
                color = Color.Black.copy(alpha = 0.65f),
                shape = RoundedCornerShape(6.dp),
                modifier = Modifier
                    .align(Alignment.BottomStart)
                    .padding(6.dp),
            ) {
                Row(
                    modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(4.dp),
                ) {
                    Text(
                        text = buildString {
                            append(tile.displayName)
                            if (tile.isLocal) append(" (you)")
                            if (tile.isScreenShare) append(" · Screen")
                        },
                        style = MaterialTheme.typography.labelSmall,
                        color = WatchTokens.colorTextPrimary,
                        fontWeight = FontWeight.Medium,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                }
            }
        }
    }
}

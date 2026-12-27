package com.watch.app.feature.player

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.unit.dp
import com.watch.app.core.contracts.PlaybackSnapshot
import com.watch.app.core.design.WatchBanner
import com.watch.app.core.design.WatchPrimaryButton
import com.watch.app.core.design.WatchSecondaryButton

/** Select one audible playback source while retaining the host connection for switching. */
@Composable
internal fun HostStreamSelectionControls(
    controller: RoomPlaybackController,
    snapshot: PlaybackSnapshot,
    localLoaded: Boolean,
    onChooseLocalFile: () -> Unit,
) {
    val subscriber = controller.hostStream
    val state by subscriber.state.collectAsState()
    // Join each newly advertised stream once, as Web does. A matching local file stays audible.
    LaunchedEffect(subscriber, snapshot.source.fingerprint?.digestHex, snapshot.streamSessionId) {
        if (snapshot.streamSessionId != null) subscriber.connect(snapshot, playImmediately = !localLoaded)
    }
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        state.error?.let { WatchBanner(message = it, isError = true) }
        when {
            state.connecting -> WatchSecondaryButton("Cancel connection", subscriber::disconnect)
            state.room == null -> {
                WatchPrimaryButton("Connect to host stream", {
                    subscriber.connect(snapshot, playImmediately = !localLoaded)
                })
                if (!localLoaded) WatchSecondaryButton("Use matching local file", {
                    if (!controller.useMatchingLocalFile()) onChooseLocalFile()
                })
            }
            else -> {
                if (localLoaded && state.video != null) {
                    WatchPrimaryButton("Use host playback", { controller.useHostPlayback() })
                } else if (!localLoaded) {
                    WatchSecondaryButton("Use matching local file", {
                        if (!controller.useMatchingLocalFile()) onChooseLocalFile()
                    })
                }
                WatchSecondaryButton("Disconnect from host", subscriber::disconnect)
            }
        }
    }
}

package com.watch.app.feature.player

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.unit.dp
import com.watch.app.core.design.WatchBanner
import com.watch.app.core.design.WatchSecondaryButton

@Composable
internal fun PeerPlaybackControls(controller: RoomPlaybackController, hosting: Boolean) {
    val state by controller.peerPlayback.state.collectAsState()
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Text("Peer file sharing", style = MaterialTheme.typography.titleSmall)
        Text("Peers can see your network address. File data travels directly between devices when possible.",
            style = MaterialTheme.typography.bodySmall)
        state.error?.let { WatchBanner(it, isError = true) }
        if (state.hosting || state.connecting) {
            WatchSecondaryButton(if (state.hosting) "Stop peer sharing" else "Cancel peer connection",
                { controller.peerPlayback.stop() })
        } else {
            WatchSecondaryButton(if (hosting) "Share file with peers" else "Connect to peer file",
                { if (hosting) controller.startPeerHosting() else controller.joinPeerPlayback() })
        }
    }
}

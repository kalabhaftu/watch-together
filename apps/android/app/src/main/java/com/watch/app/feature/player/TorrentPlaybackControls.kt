package com.watch.app.feature.player

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.foundation.layout.padding
import androidx.compose.ui.unit.dp
import com.watch.app.core.design.WatchBanner
import com.watch.app.core.design.WatchPrimaryButton
import com.watch.app.core.design.WatchSecondaryButton

@Composable
internal fun TorrentPlaybackControls(controller: RoomPlaybackController) {
    val state by controller.torrentPlayback.state.collectAsState()
    Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text("Torrent video", style = MaterialTheme.typography.titleMedium)
        Text("Starting connects to public trackers and peers. Your address is visible to peers, and verified pieces may be uploaded while playback is open.",
            style = MaterialTheme.typography.bodySmall)
        state.error?.let { WatchBanner(it, isError = true) }
        if (state.starting) WatchSecondaryButton("Cancel torrent connection", controller.torrentPlayback::stop)
        else WatchPrimaryButton("Start torrent playback", controller::startTorrentPlayback)
    }
}

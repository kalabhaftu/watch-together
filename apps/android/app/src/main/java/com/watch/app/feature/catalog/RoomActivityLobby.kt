package com.watch.app.feature.catalog

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.watch.app.core.design.WatchTokens

@Composable
internal fun RoomActivityLobby(session: PlayActivitySession) {
    val ready = session.players.size >= 2
    Surface(shape = RoundedCornerShape(14.dp), color = WatchTokens.colorSurface,
        border = androidx.compose.foundation.BorderStroke(1.dp, WatchTokens.colorBorder)) {
        Row(Modifier.padding(12.dp), verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            CatalogArtwork(session.kind, session.kind, Modifier.width(90.dp))
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(if (ready) "Starting shortly" else "Open for players", style = MaterialTheme.typography.titleSmall)
                Text(if (ready) "The game will start when the joining window closes."
                    else "The game starts when another player joins.", style = MaterialTheme.typography.bodySmall,
                    color = WatchTokens.colorTextSecondary)
                Text(session.players.joinToString(" · ") { it.name }, style = MaterialTheme.typography.bodySmall)
            }
        }
    }
}

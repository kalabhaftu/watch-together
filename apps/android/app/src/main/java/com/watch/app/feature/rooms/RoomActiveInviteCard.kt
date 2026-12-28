package com.watch.app.feature.rooms

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.watch.app.core.contracts.RoomInvite
import com.watch.app.core.design.WatchColors
import com.watch.app.core.design.WatchDangerButton
import com.watch.app.core.design.WatchSurfaceCard
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.time.format.FormatStyle

@Composable
internal fun RoomActiveInviteCard(invite: RoomInvite, canRevoke: Boolean, onRevoke: () -> Unit) {
    val dateFormat = remember {
        DateTimeFormatter.ofLocalizedDateTime(FormatStyle.MEDIUM, FormatStyle.SHORT)
            .withZone(ZoneId.systemDefault())
    }
    fun formatDate(value: String): String =
        runCatching { dateFormat.format(Instant.parse(value)) }.getOrDefault(value)

    WatchSurfaceCard {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                invite.createdAt?.let {
                    Text("Created ${formatDate(it)}", style = MaterialTheme.typography.bodyMedium)
                }
                Text("Expires ${formatDate(invite.expiresAt)}", style = MaterialTheme.typography.bodySmall, color = WatchColors.textSecondary)
                Text("${invite.uses} of ${invite.maxUses ?: "unlimited"} uses", style = MaterialTheme.typography.bodySmall)
                Text(
                    if (invite.allowGuests) "Guest viewing enabled" else "Account required",
                    style = MaterialTheme.typography.bodySmall,
                    color = WatchColors.textSecondary,
                )
            }
            WatchDangerButton(text = "Revoke", enabled = canRevoke, onClick = onRevoke)
        }
    }
}

package com.watch.app.feature.social

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.watch.app.core.contracts.FriendBookResponse
import com.watch.app.core.contracts.RecentParticipant
import com.watch.app.core.design.WatchAvatar
import com.watch.app.core.design.WatchColors
import com.watch.app.core.design.WatchIcon
import com.watch.app.core.design.WatchIcons
import com.watch.app.core.design.WatchPrimaryButton
import com.watch.app.core.design.WatchSurfaceCard
import com.watch.app.core.network.ApiException
import kotlinx.serialization.SerializationException
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.time.format.FormatStyle

internal sealed interface RecentParticipantsState {
    data object Loading : RecentParticipantsState
    data object Error : RecentParticipantsState
    data class Ready(val participants: List<RecentParticipant>) : RecentParticipantsState
}

@Composable
internal fun rememberRecentParticipants(
    repository: FriendsRepository,
    enabled: Boolean,
    revision: Int,
): RecentParticipantsState {
    var state by remember(repository, enabled, revision) {
        mutableStateOf<RecentParticipantsState>(RecentParticipantsState.Loading)
    }
    LaunchedEffect(repository, enabled, revision) {
        if (!enabled) return@LaunchedEffect
        state = try {
            RecentParticipantsState.Ready(repository.recentParticipants().participants)
        } catch (_: ApiException) {
            RecentParticipantsState.Error
        } catch (_: SerializationException) {
            RecentParticipantsState.Error
        }
    }
    return state
}

@Composable
internal fun RecentParticipantsHeading(onRefresh: () -> Unit) {
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Row(
            Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text("Recent participants", style = MaterialTheme.typography.titleLarge)
            IconButton(onClick = onRefresh) {
                WatchIcon(WatchIcons.Refresh01, contentDescription = "Refresh recent participants")
            }
        }
        Text(
            "People with visible presence who recently shared a room with you.",
            style = MaterialTheme.typography.bodySmall,
            color = WatchColors.textSecondary,
        )
    }
}

@Composable
internal fun RecentParticipantCard(
    participant: RecentParticipant,
    book: FriendBookResponse,
    photoBaseUrl: String?,
    busy: Boolean,
    onAdd: () -> Unit,
) {
    val date = remember(participant.lastSeenAt) {
        DateTimeFormatter.ofLocalizedDate(FormatStyle.MEDIUM).withZone(ZoneId.systemDefault())
            .format(Instant.parse(participant.lastSeenAt))
    }
    val relationship = when {
        book.friends.any { it.id.equals(participant.id, true) } -> "Friend"
        book.incomingRequests.any { it.user.id.equals(participant.id, true) } -> "Request received"
        book.outgoingRequests.any { it.user.id.equals(participant.id, true) } -> "Request sent"
        else -> null
    }
    WatchSurfaceCard {
        Row(
            Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(10.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            WatchAvatar(
                displayName = participant.displayName,
                photoUrl = photoBaseUrl?.let { "$it/${participant.id}" },
                size = 40.dp,
            )
            Column(Modifier.weight(1f)) {
                Text(participant.displayName, maxLines = 1, overflow = TextOverflow.Ellipsis,
                    style = MaterialTheme.typography.titleSmall)
                Text("@${participant.username}", color = WatchColors.textMuted,
                    style = MaterialTheme.typography.bodySmall)
                Text("Last seen $date", color = WatchColors.textSecondary,
                    style = MaterialTheme.typography.bodySmall)
            }
            if (relationship != null) {
                Text(relationship, style = MaterialTheme.typography.labelMedium, color = WatchColors.textSecondary)
            } else {
                WatchPrimaryButton(text = "Add", busy = busy, onClick = onAdd)
            }
        }
    }
}

@Composable
internal fun RecentParticipantsMessage(state: RecentParticipantsState) {
    when (state) {
        RecentParticipantsState.Loading -> CircularProgressIndicator()
        RecentParticipantsState.Error -> Text("Recent participants are unavailable. Try refreshing.", color = WatchColors.textSecondary)
        is RecentParticipantsState.Ready -> if (state.participants.isEmpty()) {
            Text("No recent participants yet.", color = WatchColors.textSecondary)
        }
    }
}

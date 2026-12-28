package com.watch.app.feature.discover

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalLocale
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import coil.compose.AsyncImage
import com.watch.app.core.contracts.DiscoveryCastMember
import com.watch.app.core.contracts.DiscoveryDetail
import com.watch.app.core.design.WatchColors
import com.watch.app.core.design.WatchTokens
import java.time.LocalDate
import java.time.format.DateTimeFormatter
import java.time.format.FormatStyle
import java.util.Locale

private fun durationLabel(minutes: Int): String {
    val hours = minutes / 60
    val remainder = minutes % 60
    return if (hours > 0) "$hours hr $remainder min" else "$remainder min"
}

private fun releaseLabel(date: String, locale: Locale): String? = runCatching {
    LocalDate.parse(date).format(DateTimeFormatter.ofLocalizedDate(FormatStyle.LONG).withLocale(locale))
}.getOrNull()

@Composable
private fun DiscoveryArtwork(url: String, modifier: Modifier) {
    var failed by remember(url) { mutableStateOf(false) }
    if (!failed) {
        AsyncImage(url, null, modifier, contentScale = ContentScale.Crop, onError = { failed = true })
    }
}

@Composable
private fun CastPortrait(member: DiscoveryCastMember, showArtwork: Boolean) {
    val url = member.profileUrl?.takeIf { showArtwork }
    var failed by remember(url) { mutableStateOf(false) }
    Box(
        Modifier.size(64.dp).clip(CircleShape).background(WatchTokens.colorElevated),
        contentAlignment = Alignment.Center,
    ) {
        Text(member.name.trim().takeIf { it.isNotEmpty() }?.let { String(Character.toChars(it.codePointAt(0))).uppercase() } ?: "?")
        if (url != null && !failed) {
            AsyncImage(url, null, Modifier.fillMaxSize(), contentScale = ContentScale.Crop, onError = { failed = true })
        }
    }
}

@Composable
internal fun DiscoveryDetailOverview(detail: DiscoveryDetail, showArtwork: Boolean) {
    val locale = LocalLocale.current.platformLocale
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        detail.backdropUrl?.takeIf { showArtwork }?.let {
            DiscoveryArtwork(it, Modifier.fillMaxWidth().aspectRatio(16f / 9f))
        }
        Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            detail.posterUrl?.takeIf { showArtwork }?.let {
                DiscoveryArtwork(it, Modifier.width(68.dp).aspectRatio(2f / 3f))
            }
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(
                    listOfNotNull(
                        if (detail.mediaType == "movie") "Movie" else "TV series",
                        detail.releaseDate?.let { releaseLabel(it, locale) },
                        detail.rating?.let { String.format(locale, "★ %.1f", it) + " (${String.format(locale, "%,d", detail.voteCount)} ${if (detail.voteCount == 1) "vote" else "votes"})" },
                    ).joinToString(" · "),
                    color = WatchColors.textSecondary,
                )
                detail.runtimeMinutes?.let { Text(durationLabel(it)) }
                detail.seasons?.let { Text("$it ${if (it == 1) "season" else "seasons"}") }
                detail.episodeRuntimeMinutes?.let { Text("${durationLabel(it)} per episode") }
            }
        }
        if (detail.overview.isNotBlank()) Text(detail.overview)
        if (detail.genres.isNotEmpty()) {
            Text("Genres", style = MaterialTheme.typography.titleMedium)
            Text(detail.genres.joinToString(" · ") { it.name }, color = WatchColors.textSecondary)
        }
        if (detail.cast.isNotEmpty()) {
            Text("Cast", style = MaterialTheme.typography.titleMedium)
            LazyRow(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                items(detail.cast, key = { it.id }) { member ->
                    Column(Modifier.width(92.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        CastPortrait(member, showArtwork)
                        Text(member.name, maxLines = 2, overflow = TextOverflow.Ellipsis)
                        member.character?.let { Text(it, color = WatchColors.textSecondary, maxLines = 2, overflow = TextOverflow.Ellipsis) }
                    }
                }
            }
        }
    }
}

package com.watch.app.feature.catalog

import androidx.annotation.DrawableRes
import coil.compose.AsyncImage
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.unit.dp
import com.watch.app.R
import com.watch.app.core.design.WatchIcon
import com.watch.app.core.design.WatchIcons
import com.watch.app.core.design.WatchTokens

@DrawableRes
internal fun catalogArtwork(name: String, kind: String?): Int? = if (kind != null) when (kind) {
    "chess" -> R.drawable.catalog_chess
    "pool" -> R.drawable.catalog_pool
    "party-cards" -> R.drawable.catalog_party_cards
    "lawn-bowls" -> R.drawable.catalog_lawn_bowls
    "shuffleboard" -> R.drawable.catalog_shuffleboard
    "cornhole" -> R.drawable.catalog_cornhole
    "piano" -> R.drawable.catalog_piano
    "web-view" -> R.drawable.catalog_web_view
    "color-cards" -> R.drawable.catalog_color_cards
    "holdem" -> R.drawable.catalog_play_cards
    "table-tennis" -> R.drawable.catalog_table_tennis
    "draw-battle" -> R.drawable.catalog_draw_battle
    "word" -> R.drawable.catalog_word_game
    "retro-party" -> R.drawable.catalog_retro_party
    "mini-golf" -> R.drawable.catalog_mini_golf
    "cosmic-kart" -> R.drawable.catalog_cosmic_kart
    "blast-arena" -> R.drawable.catalog_blast_arena
    "whiteboard" -> R.drawable.catalog_whiteboard
    else -> null
} else when (name) {
    "IPTV" -> R.drawable.catalog_iptv
    "Virtual browser" -> R.drawable.catalog_browser
    "Camera and screen share" -> R.drawable.catalog_screen_share
    "Netflix" -> R.drawable.catalog_netflix
    "Tubi" -> R.drawable.catalog_tubi
    "Max" -> R.drawable.catalog_max
    "Peacock" -> R.drawable.catalog_peacock
    "Prime Video" -> R.drawable.catalog_prime_video
    "Disney+" -> R.drawable.catalog_disney_plus
    "Crunchyroll" -> R.drawable.catalog_crunchyroll
    "Twitch" -> R.drawable.catalog_twitch
    "Internet Archive" -> R.drawable.catalog_internet_archive
    "Spotify" -> R.drawable.catalog_spotify
    "Podcasts" -> R.drawable.catalog_podcasts
    "Hulu" -> R.drawable.catalog_hulu
    "TikTok" -> R.drawable.catalog_tiktok
    "Apple TV" -> R.drawable.catalog_apple_tv
    "YouTube" -> R.drawable.catalog_youtube
    else -> null
}

@Composable
internal fun CatalogArtworkCard(
    name: String,
    description: String,
    kind: String? = null,
    fallbackIcon: ImageVector = WatchIcons.Film01,
    imageUrl: String? = null,
    onClick: () -> Unit,
) {
    val artwork = catalogArtwork(name, kind)
    Surface(onClick = onClick, shape = RoundedCornerShape(WatchTokens.radiusLarge), color = WatchTokens.colorElevated) {
        Row(Modifier.fillMaxWidth().padding(8.dp), verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            val artModifier = Modifier.size(width = 88.dp, height = 66.dp).clip(RoundedCornerShape(8.dp))
            if (imageUrl != null) {
                AsyncImage(imageUrl, contentDescription = null, modifier = artModifier.background(WatchTokens.colorHover), contentScale = ContentScale.Fit)
            } else if (artwork != null) {
                Image(painterResource(artwork), contentDescription = null, modifier = artModifier, contentScale = ContentScale.Crop)
            } else {
                Box(artModifier.background(WatchTokens.colorHover), contentAlignment = Alignment.Center) {
                    WatchIcon(fallbackIcon, null, size = 28.dp, tint = WatchTokens.colorAccent)
                }
            }
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                Text(name, style = MaterialTheme.typography.titleMedium, color = WatchTokens.colorTextPrimary)
                Text(description, style = MaterialTheme.typography.bodySmall, color = WatchTokens.colorTextSecondary)
            }
            WatchIcon(WatchIcons.ArrowRight01, null, size = 18.dp, tint = WatchTokens.colorTextSecondary)
        }
    }
}

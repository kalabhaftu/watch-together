package com.watch.app.feature.catalog

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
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
import androidx.compose.foundation.shape.RoundedCornerShape
import com.watch.app.core.design.WatchIcon
import com.watch.app.core.design.WatchIcons
import com.watch.app.core.design.WatchTokens

internal data class CatalogTile(
    val name: String,
    val description: String,
    val kind: String? = null,
    val fallbackIcon: ImageVector = WatchIcons.Film01,
    val selected: Boolean = false,
    val onClick: () -> Unit,
)

@Composable
internal fun CatalogArtwork(name: String, kind: String?, modifier: Modifier = Modifier, fallbackIcon: ImageVector = WatchIcons.Film01) {
    val artwork = catalogArtwork(name, kind)
    val frame = modifier.aspectRatio(4f / 3f).clip(RoundedCornerShape(7.dp))
    if (artwork != null) {
        Image(painterResource(artwork), contentDescription = null, modifier = frame, contentScale = ContentScale.Crop)
    } else {
        Box(frame.background(WatchTokens.colorHover), contentAlignment = Alignment.Center) {
            WatchIcon(fallbackIcon, null, size = 28.dp, tint = WatchTokens.colorAccent)
        }
    }
}

@Composable
internal fun CatalogArtworkGrid(items: List<CatalogTile>) {
    BoxWithConstraints(Modifier.fillMaxWidth()) {
        val columns = when {
            maxWidth < 290.dp -> 1
            maxWidth < 470.dp -> 2
            else -> 3
        }
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            items.chunked(columns).forEach { row ->
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    row.forEach { item ->
                        Surface(
                            onClick = item.onClick,
                            modifier = Modifier.weight(1f),
                            shape = RoundedCornerShape(10.dp),
                            color = WatchTokens.colorSurface,
                            border = androidx.compose.foundation.BorderStroke(1.dp, if (item.selected) WatchTokens.colorTextPrimary else WatchTokens.colorBorder),
                        ) {
                            Column(Modifier.fillMaxWidth().padding(8.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                CatalogArtwork(item.name, item.kind, Modifier.fillMaxWidth(), item.fallbackIcon)
                                Text(item.name, style = MaterialTheme.typography.titleSmall, color = WatchTokens.colorTextPrimary)
                                Text(item.description, style = MaterialTheme.typography.bodySmall, color = WatchTokens.colorTextSecondary)
                            }
                        }
                    }
                    repeat(columns - row.size) { Spacer(Modifier.weight(1f)) }
                }
            }
        }
    }
}

package com.watch.app.feature.catalog

import androidx.annotation.DrawableRes
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.layout.boundsInWindow
import androidx.compose.ui.layout.onGloballyPositioned
import coil.compose.AsyncImage
import com.watch.app.core.design.WatchTokens

/** Decode catalog resources at the displayed size once they enter the viewport. */
@Composable
internal fun CatalogResourceArtwork(@DrawableRes artwork: Int, modifier: Modifier) {
    var requested by remember(artwork) { mutableStateOf(false) }
    Box(
        modifier.background(WatchTokens.colorHover).onGloballyPositioned { coordinates ->
            if (!requested) {
                val bounds = coordinates.boundsInWindow()
                if (bounds.width > 0f && bounds.height > 0f) requested = true
            }
        },
    ) {
        if (requested) {
            AsyncImage(
                model = artwork,
                contentDescription = null,
                modifier = Modifier.matchParentSize(),
                contentScale = ContentScale.Crop,
            )
        }
    }
}

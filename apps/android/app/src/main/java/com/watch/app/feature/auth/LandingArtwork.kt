package com.watch.app.feature.auth

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import com.watch.app.core.design.WatchIcon
import com.watch.app.core.design.WatchIcons

/** Decorative frame from the Web landing page, adapted to the available width. */
@Composable
internal fun LandingArtwork() {
    val frameBorder = Color(0xFF353535)
    Box(
        modifier = Modifier.fillMaxWidth().heightIn(max = 230.dp).aspectRatio(1.6f)
            .background(Color(0xFF111111), RoundedCornerShape(16.dp))
            .border(1.dp, frameBorder, RoundedCornerShape(16.dp)),
        contentAlignment = Alignment.Center,
    ) {
        Box(
            modifier = Modifier.fillMaxWidth(0.64f).aspectRatio(16f / 11f)
                .border(1.dp, frameBorder, RoundedCornerShape(12.dp)).padding(7.dp),
            contentAlignment = Alignment.Center,
        ) {
            BoxWithConstraints(
                modifier = Modifier.fillMaxSize()
                    .background(Color(0xFF090909), RoundedCornerShape(12.dp))
                    .border(1.dp, frameBorder, RoundedCornerShape(12.dp)),
                contentAlignment = Alignment.Center,
            ) {
                WatchIcon(iconRes = WatchIcons.WatchMark, contentDescription = null, size = maxWidth * 0.4f, tint = Color.White)
            }
        }
    }
}

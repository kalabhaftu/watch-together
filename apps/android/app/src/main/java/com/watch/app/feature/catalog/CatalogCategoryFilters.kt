package com.watch.app.feature.catalog

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.dp
import com.watch.app.core.design.WatchIcon
import com.watch.app.core.design.WatchIcons
import com.watch.app.core.design.WatchTokens

private data class CatalogCategory(val name: String, val icon: ImageVector)

@Composable
internal fun CatalogCategoryFilters(category: String, onSelect: (String) -> Unit) {
    val categories = listOf(
        CatalogCategory("Discover", WatchIcons.Compass),
        CatalogCategory("Streaming", WatchIcons.Video01),
        CatalogCategory("Games", WatchIcons.GameController01),
        CatalogCategory("Activities", WatchIcons.PlayCircle),
        CatalogCategory("Web search", WatchIcons.Search01),
    )
    BoxWithConstraints {
        val measurer = rememberTextMeasurer()
        val density = LocalDensity.current
        val style = MaterialTheme.typography.labelLarge
        val textWidth = categories.fold(0.dp) { total, item ->
            val width = measurer.measure(AnnotatedString(item.name), style = style, maxLines = 1).size.width
            total + with(density) { width.toDp() }
        }
        val showLabels = textWidth + 54.dp * categories.size + 6.dp * (categories.size - 1) <= maxWidth
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            categories.forEach { item ->
                val active = category == item.name
                Surface(
                    onClick = { onSelect(item.name) },
                    modifier = Modifier.semantics {
                        selected = active
                        role = Role.Button
                        if (!showLabels) contentDescription = item.name
                    },
                    shape = RoundedCornerShape(WatchTokens.radiusMedium),
                    color = if (active) WatchTokens.colorHover else WatchTokens.colorSurface,
                    border = BorderStroke(1.dp, if (active) WatchTokens.colorTextPrimary else WatchTokens.colorBorder),
                ) {
                    Row(
                        Modifier.padding(horizontal = if (showLabels) 12.dp else 13.dp, vertical = 15.dp),
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        WatchIcon(item.icon, null, size = 18.dp, tint = WatchTokens.colorTextPrimary)
                        if (showLabels) Text(item.name, style = style, color = WatchTokens.colorTextPrimary)
                    }
                }
            }
        }
    }
}

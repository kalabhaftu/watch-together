package com.watch.app.feature.catalog

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.watch.app.core.design.WatchTokens

@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun CatalogCategoryFilters(category: String, onSelect: (String) -> Unit) {
    FlowRow(
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        listOf("Discover", "Streaming", "Games", "Activities", "Web search").forEach { item ->
            val active = category == item
            Surface(
                onClick = { onSelect(item) },
                modifier = Modifier.semantics { selected = active; role = Role.Button },
                shape = RoundedCornerShape(10.dp),
                color = if (active) WatchTokens.colorHover else WatchTokens.colorSurface,
                border = BorderStroke(1.dp, if (active) WatchTokens.colorTextPrimary else WatchTokens.colorBorder),
            ) {
                Text(item, Modifier.padding(horizontal = 12.dp, vertical = 10.dp), color = WatchTokens.colorTextPrimary)
            }
        }
    }
}

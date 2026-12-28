package com.watch.app.feature.catalog

import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.IconButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.watch.app.core.design.WatchIcon
import com.watch.app.core.design.WatchIcons
import com.watch.app.core.design.WatchTokens

/** Compact catalog search with the same leading search icon as Web. */
@Composable
internal fun CatalogSearchField(value: String, onValueChange: (String) -> Unit) {
    OutlinedTextField(
        value = value,
        onValueChange = onValueChange,
        modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp).semantics {
            contentDescription = "Search media and activities"
        },
        singleLine = true,
        placeholder = { Text("Search media and activities", color = WatchTokens.colorTextSecondary) },
        leadingIcon = { WatchIcon(WatchIcons.Search01, null, tint = WatchTokens.colorTextSecondary) },
        trailingIcon = if (value.isNotEmpty()) ({
            IconButton(onClick = { onValueChange("") }) {
                WatchIcon(WatchIcons.Cancel01, "Clear catalog search", tint = WatchTokens.colorTextSecondary)
            }
        }) else null,
        shape = RoundedCornerShape(10.dp),
        colors = OutlinedTextFieldDefaults.colors(
            focusedBorderColor = WatchTokens.colorFocus,
            unfocusedBorderColor = WatchTokens.colorBorder,
            focusedContainerColor = WatchTokens.colorSurface,
            unfocusedContainerColor = WatchTokens.colorSurface,
            focusedTextColor = WatchTokens.colorTextPrimary,
            unfocusedTextColor = WatchTokens.colorTextPrimary,
        ),
    )
}

package com.watch.app.feature.discover

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.unit.dp
import com.watch.app.core.design.WatchIcon
import com.watch.app.core.design.WatchIcons
import com.watch.app.core.design.WatchTokens

@Composable
internal fun DiscoverySearchControls(query: String, onQuery: (String) -> Unit, onSearch: () -> Unit) {
    val focus = LocalFocusManager.current
    val submit = { focus.clearFocus(); onSearch() }
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
        OutlinedTextField(
            value = query, onValueChange = onQuery,
            modifier = Modifier.weight(1f).heightIn(min = 48.dp), singleLine = true,
            placeholder = { Text("Search movies and TV…", color = WatchTokens.colorTextSecondary) },
            leadingIcon = { WatchIcon(WatchIcons.Search01, null, tint = WatchTokens.colorTextSecondary) },
            trailingIcon = if (query.isNotEmpty()) ({
                IconButton(onClick = { onQuery("") }) {
                    WatchIcon(WatchIcons.Cancel01, "Clear title search", tint = WatchTokens.colorTextSecondary)
                }
            }) else null,
            keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
            keyboardActions = KeyboardActions(onSearch = { submit() }),
            shape = RoundedCornerShape(10.dp),
            colors = OutlinedTextFieldDefaults.colors(
                focusedBorderColor = WatchTokens.colorFocus, unfocusedBorderColor = WatchTokens.colorBorder,
                focusedContainerColor = WatchTokens.colorSurface, unfocusedContainerColor = WatchTokens.colorSurface,
                focusedTextColor = WatchTokens.colorTextPrimary, unfocusedTextColor = WatchTokens.colorTextPrimary,
            ),
        )
        IconButton(onClick = submit, modifier = Modifier.size(48.dp).background(WatchTokens.colorAction, RoundedCornerShape(10.dp))) {
            WatchIcon(WatchIcons.Search01, "Search", tint = WatchTokens.colorActionText)
        }
    }
}

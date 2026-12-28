package com.watch.app.feature.account

import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.watch.app.core.design.WatchIcon
import com.watch.app.core.design.WatchIcons
import com.watch.app.core.design.WatchTokens

internal enum class AccountSection(val label: String) {
    PROFILE("Profile"), PLAYBACK("Playback"), SESSIONS("Sessions"), DATA("Data"),
}

@Composable
internal fun AccountSectionNavigation(
    selected: AccountSection,
    isGuest: Boolean,
    onSelect: (AccountSection) -> Unit,
) {
    Row(Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        AccountSection.entries.filter { !isGuest || it != AccountSection.SESSIONS }.forEach { section ->
            val icon = when (section) {
                AccountSection.PROFILE -> WatchIcons.UserGroup
                AccountSection.PLAYBACK -> WatchIcons.Play
                AccountSection.SESSIONS -> WatchIcons.SecurityCheck
                AccountSection.DATA -> WatchIcons.FolderVideo
            }
            FilterChip(
                selected = selected == section,
                onClick = { onSelect(section) },
                leadingIcon = { WatchIcon(icon, null, size = 18.dp) },
                label = { Text(section.label) },
                colors = FilterChipDefaults.filterChipColors(
                    selectedContainerColor = WatchTokens.colorAction,
                    selectedLabelColor = WatchTokens.colorActionText,
                    selectedLeadingIconColor = WatchTokens.colorActionText,
                ),
            )
        }
    }
}

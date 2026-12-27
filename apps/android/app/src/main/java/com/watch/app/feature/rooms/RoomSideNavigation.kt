package com.watch.app.feature.rooms

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Badge
import androidx.compose.material3.BadgedBox
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.watch.app.core.design.WatchIcon
import com.watch.app.core.design.WatchIcons
import com.watch.app.core.design.WatchTokens

@Composable
internal fun RoomSideNavigation(
    selectedTab: RoomSideTab,
    counts: Map<RoomSideTab, Int>,
    onSelect: (RoomSideTab) -> Unit,
    modifier: Modifier = Modifier,
) {
    BoxWithConstraints(modifier) {
        val showLabels = maxWidth >= 460.dp
        Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
            RoomSideTab.entries.forEach { tab ->
                val count = counts[tab] ?: 0
                val icon = when (tab) {
                    RoomSideTab.CHAT -> WatchIcons.Message01
                    RoomSideTab.QUEUE -> WatchIcons.PlayList
                    RoomSideTab.PEOPLE -> WatchIcons.UserGroup
                    RoomSideTab.CALL -> WatchIcons.Call02
                }
                Surface(
                    onClick = { onSelect(tab) },
                    modifier = Modifier.weight(1f).heightIn(min = 44.dp).semantics {
                        role = Role.Tab
                        this.selected = selectedTab == tab
                        contentDescription = if (count > 0) "${tab.label}, $count" else tab.label
                    },
                    shape = RoundedCornerShape(WatchTokens.radiusMedium),
                    color = if (selectedTab == tab) WatchTokens.colorElevated else WatchTokens.colorBackground,
                ) {
                    Row(
                        Modifier.padding(horizontal = 4.dp, vertical = 8.dp),
                        horizontalArrangement = Arrangement.Center,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        BadgedBox(badge = {
                            if (tab == RoomSideTab.CHAT && count > 0) Badge { Text(if (count > 99) "99+" else count.toString()) }
                        }) {
                            WatchIcon(icon, null, size = 20.dp)
                        }
                        if (showLabels) {
                            Text(if (count > 0) " ${tab.label} ($count)" else " ${tab.label}", maxLines = 1)
                        }
                    }
                }
            }
        }
    }
}

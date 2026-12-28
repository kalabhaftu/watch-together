package com.watch.app.feature.rooms

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.IconButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.watch.app.core.design.WatchIcon
import com.watch.app.core.design.WatchIcons
import com.watch.app.core.design.WatchTokens
import com.watch.app.feature.tours.TourTarget
import com.watch.app.feature.tours.tourTarget

internal enum class RoomStageMode(val label: String) {
    PLAYER("Player"), CATALOG("Media"), DIRECTORY("Directory"), ACTIVITY("Activities"),
    CALL_MEDIA("Call media"), SHARED_BROWSER("Virtual browser"),
}

private data class StageTab(val mode: RoomStageMode, val icon: ImageVector)

private val stageTabs = listOf(
    StageTab(RoomStageMode.PLAYER, WatchIcons.Play),
    StageTab(RoomStageMode.CATALOG, WatchIcons.Film01),
    StageTab(RoomStageMode.ACTIVITY, WatchIcons.GameController01),
    StageTab(RoomStageMode.CALL_MEDIA, WatchIcons.Video01),
    StageTab(RoomStageMode.SHARED_BROWSER, WatchIcons.Browser),
)

private fun RoomStageMode.shortLabel(): String = when (this) {
    RoomStageMode.ACTIVITY -> "Activity"
    RoomStageMode.CALL_MEDIA -> "Call"
    RoomStageMode.SHARED_BROWSER -> "Browser"
    else -> label
}

@Composable
internal fun RoomStageNavigation(
    mode: RoomStageMode,
    onSelect: (RoomStageMode) -> Unit,
    onOpenTools: () -> Unit,
    modifier: Modifier = Modifier,
) {
    BoxWithConstraints(modifier) {
        val labels = roomNavigationLabels(maxWidth, stageTabs.map { it.mode.label to it.mode.shortLabel() }, 48.dp)
        val iconsOnly = labels == RoomNavigationLabels.ICONS
        val selectedMode = if (mode == RoomStageMode.DIRECTORY) RoomStageMode.CATALOG else mode
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = if (iconsOnly) Arrangement.spacedBy(4.dp) else Arrangement.SpaceBetween) {
            stageTabs.forEach { tab ->
                val selected = selectedMode == tab.mode
                Surface(
                    modifier = (if (iconsOnly) Modifier.weight(1f) else Modifier).height(44.dp).semantics {
                        role = Role.Tab
                        this.selected = selected
                        contentDescription = tab.mode.label
                    }.clickable { onSelect(tab.mode) },
                    shape = RoundedCornerShape(8.dp),
                    color = if (selected) WatchTokens.colorElevated else WatchTokens.colorSurface,
                ) {
                    Row(Modifier.padding(horizontal = if (iconsOnly) 4.dp else 6.dp), verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(4.dp, Alignment.CenterHorizontally)) {
                        WatchIcon(tab.icon, null, size = 20.dp,
                            tint = if (selected) WatchTokens.colorTextPrimary else WatchTokens.colorTextSecondary)
                        if (!iconsOnly) Text(
                            if (labels == RoomNavigationLabels.FULL) tab.mode.label else tab.mode.shortLabel(),
                            style = MaterialTheme.typography.labelLarge, color = WatchTokens.colorTextPrimary, maxLines = 1,
                        )
                    }
                }
            }
            IconButton(onClick = onOpenTools, modifier = Modifier.tourTarget(TourTarget.ROOM_OPTIONS)) {
                WatchIcon(WatchIcons.MoreHorizontal, "Room tools", size = 20.dp)
            }
        }
    }
}

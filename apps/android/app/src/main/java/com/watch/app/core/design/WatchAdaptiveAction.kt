package com.watch.app.core.design

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Surface
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp

/** Keeps an action available when its label no longer fits in a toolbar. */
@Composable
internal fun WatchAdaptiveAction(
    label: String,
    icon: ImageVector,
    showLabel: Boolean,
    enabled: Boolean = true,
    primary: Boolean = false,
    onClick: () -> Unit,
) {
    if (showLabel) {
        if (primary) WatchPrimaryButton(label, onClick, enabled = enabled, leadingIcon = icon)
        else WatchSecondaryButton(label, onClick, enabled = enabled, leadingIcon = icon)
    } else {
        Surface(
            onClick = onClick,
            enabled = enabled,
            modifier = Modifier.size(44.dp).semantics {
                contentDescription = label
                role = Role.Button
            },
            shape = RoundedCornerShape(WatchTokens.radiusMedium),
            color = if (primary && enabled) WatchTokens.colorAction else WatchTokens.colorSurface,
            border = if (primary && enabled) null else BorderStroke(1.dp, WatchTokens.colorBorder),
        ) {
            Box(contentAlignment = Alignment.Center) {
                WatchIcon(icon, null, size = 18.dp,
                    tint = if (primary && enabled) WatchTokens.colorActionText else WatchTokens.colorTextPrimary)
            }
        }
    }
}

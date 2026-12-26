package com.watch.app.core.design

import androidx.annotation.DrawableRes
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage

@Composable
fun WatchIcon(
    icon: ImageVector,
    contentDescription: String?,
    modifier: Modifier = Modifier,
    size: Dp = WatchTokens.iconMedium,
    tint: Color = LocalContentColor.current,
) {
    Icon(
        imageVector = icon,
        contentDescription = contentDescription,
        modifier = modifier.size(size),
        tint = tint,
    )
}

@Composable
fun WatchIcon(
    @DrawableRes iconRes: Int,
    contentDescription: String?,
    modifier: Modifier = Modifier,
    size: Dp = WatchTokens.iconMedium,
    tint: Color = LocalContentColor.current,
) {
    Icon(
        painter = painterResource(id = iconRes),
        contentDescription = contentDescription,
        modifier = modifier.size(size),
        tint = tint,
    )
}

@Composable
fun WatchBrandLockup(
    modifier: Modifier = Modifier,
    iconSize: Dp = 28.dp,
    showWordmark: Boolean = true,
) {
    Row(
        modifier = modifier,
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        WatchIcon(
            iconRes = WatchIcons.WatchMark,
            contentDescription = "Watch",
            size = iconSize,
            tint = WatchTokens.colorTextPrimary,
        )
        if (showWordmark) {
            Text(
                text = "watch",
                color = WatchTokens.colorTextPrimary,
                fontFamily = InstrumentSansFamily,
                fontWeight = FontWeight.Bold,
                fontSize = 22.sp,
                letterSpacing = (-0.9).sp,
            )
        }
    }
}

@Composable
fun WatchPrimaryButton(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    busy: Boolean = false,
    leadingIcon: ImageVector? = null,
) {
    Button(
        onClick = onClick,
        enabled = enabled && !busy,
        modifier = modifier.heightIn(min = 44.dp),
        shape = RoundedCornerShape(WatchTokens.radiusMedium),
        colors = ButtonDefaults.buttonColors(
            containerColor = WatchTokens.colorAction,
            contentColor = WatchTokens.colorActionText,
            disabledContainerColor = WatchTokens.colorHover,
            disabledContentColor = WatchTokens.colorTextMuted,
        ),
        contentPadding = PaddingValues(horizontal = 16.dp, vertical = 10.dp),
    ) {
        if (busy) {
            CircularProgressIndicator(
                modifier = Modifier.size(16.dp),
                strokeWidth = 2.dp,
                color = WatchTokens.colorActionText,
            )
            Spacer(Modifier.width(8.dp))
        } else if (leadingIcon != null) {
            WatchIcon(icon = leadingIcon, contentDescription = null, size = 18.dp, tint = WatchTokens.colorActionText)
            Spacer(Modifier.width(8.dp))
        }
        Text(text = text, maxLines = 1, overflow = TextOverflow.Ellipsis)
    }
}

@Composable
fun WatchSecondaryButton(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    busy: Boolean = false,
    leadingIcon: ImageVector? = null,
) {
    OutlinedButton(
        onClick = onClick,
        enabled = enabled && !busy,
        modifier = modifier.heightIn(min = 44.dp),
        shape = RoundedCornerShape(WatchTokens.radiusMedium),
        border = BorderStroke(1.dp, WatchTokens.colorBorder),
        colors = ButtonDefaults.outlinedButtonColors(
            containerColor = WatchTokens.colorSurface,
            contentColor = WatchTokens.colorTextPrimary,
            disabledContentColor = WatchTokens.colorTextMuted,
        ),
        contentPadding = PaddingValues(horizontal = 16.dp, vertical = 10.dp),
    ) {
        if (busy) {
            CircularProgressIndicator(
                modifier = Modifier.size(16.dp),
                strokeWidth = 2.dp,
                color = WatchTokens.colorTextPrimary,
            )
            Spacer(Modifier.width(8.dp))
        } else if (leadingIcon != null) {
            WatchIcon(icon = leadingIcon, contentDescription = null, size = 18.dp, tint = WatchTokens.colorTextPrimary)
            Spacer(Modifier.width(8.dp))
        }
        Text(text = text, maxLines = 1, overflow = TextOverflow.Ellipsis)
    }
}

@Composable
fun WatchDangerButton(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    busy: Boolean = false,
    leadingIcon: ImageVector? = null,
) {
    OutlinedButton(
        onClick = onClick,
        enabled = enabled && !busy,
        modifier = modifier.heightIn(min = 44.dp),
        shape = RoundedCornerShape(WatchTokens.radiusMedium),
        border = BorderStroke(1.dp, WatchTokens.colorError),
        colors = ButtonDefaults.outlinedButtonColors(
            containerColor = Color.Transparent,
            contentColor = WatchTokens.colorError,
            disabledContentColor = WatchTokens.colorTextMuted,
        ),
        contentPadding = PaddingValues(horizontal = 16.dp, vertical = 10.dp),
    ) {
        if (busy) {
            CircularProgressIndicator(
                modifier = Modifier.size(16.dp),
                strokeWidth = 2.dp,
                color = WatchTokens.colorError,
            )
            Spacer(Modifier.width(8.dp))
        } else if (leadingIcon != null) {
            WatchIcon(icon = leadingIcon, contentDescription = null, size = 18.dp, tint = WatchTokens.colorError)
            Spacer(Modifier.width(8.dp))
        }
        Text(text = text, maxLines = 1, overflow = TextOverflow.Ellipsis)
    }
}

@Composable
fun WatchTextField(
    value: String,
    onValueChange: (String) -> Unit,
    label: String,
    modifier: Modifier = Modifier,
    placeholder: String? = null,
    enabled: Boolean = true,
    singleLine: Boolean = true,
    minLines: Int = 1,
    maxLines: Int = if (singleLine) 1 else 6,
    isError: Boolean = false,
    supportingText: String? = null,
    visualTransformation: VisualTransformation = VisualTransformation.None,
    keyboardOptions: KeyboardOptions = KeyboardOptions.Default,
    keyboardActions: KeyboardActions = KeyboardActions.Default,
    trailingIcon: @Composable (() -> Unit)? = null,
) {
    OutlinedTextField(
        value = value,
        onValueChange = onValueChange,
        modifier = modifier.fillMaxWidth(),
        enabled = enabled,
        label = { Text(label) },
        placeholder = placeholder?.let { { Text(it, color = WatchTokens.colorTextMuted) } },
        singleLine = singleLine,
        minLines = minLines,
        maxLines = maxLines,
        isError = isError,
        supportingText = supportingText?.let { { Text(it) } },
        visualTransformation = visualTransformation,
        keyboardOptions = keyboardOptions,
        keyboardActions = keyboardActions,
        trailingIcon = trailingIcon,
        textStyle = MaterialTheme.typography.bodyLarge.copy(color = WatchTokens.colorTextPrimary),
        shape = RoundedCornerShape(WatchTokens.radiusMedium),
        colors = OutlinedTextFieldDefaults.colors(
            focusedBorderColor = WatchTokens.colorFocus,
            unfocusedBorderColor = WatchTokens.colorBorder,
            errorBorderColor = WatchTokens.colorError,
            focusedContainerColor = WatchTokens.colorBackground,
            unfocusedContainerColor = WatchTokens.colorBackground,
            focusedTextColor = WatchTokens.colorTextPrimary,
            unfocusedTextColor = WatchTokens.colorTextPrimary,
            focusedLabelColor = WatchTokens.colorTextSecondary,
            unfocusedLabelColor = WatchTokens.colorTextMuted,
            cursorColor = WatchTokens.colorTextPrimary,
        ),
    )
}

@Composable
fun WatchSurfaceCard(
    modifier: Modifier = Modifier,
    elevated: Boolean = false,
    borderColor: Color = WatchTokens.colorBorder,
    contentPadding: PaddingValues = PaddingValues(WatchTokens.space4),
    content: @Composable ColumnScope.() -> Unit,
) {
    Surface(
        modifier = modifier.fillMaxWidth(),
        shape = RoundedCornerShape(WatchTokens.radiusLarge),
        color = if (elevated) WatchTokens.colorElevated else WatchTokens.colorSurface,
        border = BorderStroke(1.dp, borderColor),
    ) {
        Column(modifier = Modifier.padding(contentPadding), content = content)
    }
}

@Composable
fun WatchAvatar(
    displayName: String,
    photoUrl: String?,
    modifier: Modifier = Modifier,
    size: Dp = 36.dp,
) {
    val initials = displayName.trim()
        .split(Regex("\\s+"))
        .filter { it.isNotEmpty() }
        .take(2)
        .joinToString("") { it.first().uppercase() }
        .ifEmpty { "?" }

    Box(
        modifier = modifier
            .size(size)
            .clip(CircleShape)
            .background(WatchTokens.colorElevated)
            .border(1.dp, WatchTokens.colorBorder, CircleShape),
        contentAlignment = Alignment.Center,
    ) {
        Text(
            text = initials,
            color = WatchTokens.colorTextSecondary,
            fontSize = (size.value * 0.36f).sp,
            fontWeight = FontWeight.SemiBold,
        )
        if (!photoUrl.isNullOrBlank()) {
            AsyncImage(
                model = photoUrl,
                contentDescription = displayName,
                modifier = Modifier.matchParentSize().clip(CircleShape),
                contentScale = ContentScale.Crop,
            )
        }
    }
}

@Composable
fun WatchBanner(
    message: String,
    modifier: Modifier = Modifier,
    isError: Boolean = false,
) {
    val border = if (isError) WatchTokens.colorError else WatchTokens.colorBorder
    val textColor = if (isError) WatchTokens.colorError else WatchTokens.colorTextSecondary
    Surface(
        modifier = modifier.fillMaxWidth(),
        shape = RoundedCornerShape(WatchTokens.radiusMedium),
        color = WatchTokens.colorSurface,
        border = BorderStroke(1.dp, border),
    ) {
        Text(
            text = message,
            modifier = Modifier.padding(horizontal = 14.dp, vertical = 12.dp),
            color = textColor,
            style = MaterialTheme.typography.bodyMedium,
        )
    }
}

@Composable
fun WatchEmptyState(
    title: String,
    description: String,
    modifier: Modifier = Modifier,
    icon: ImageVector = WatchIcons.InformationCircle,
    actionLabel: String? = null,
    onAction: (() -> Unit)? = null,
) {
    WatchSurfaceCard(modifier = modifier) {
        Column(
            modifier = Modifier.fillMaxWidth().padding(vertical = 12.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            Box(
                modifier = Modifier
                    .size(44.dp)
                    .clip(CircleShape)
                    .background(WatchTokens.colorElevated)
                    .border(1.dp, WatchTokens.colorBorder, CircleShape),
                contentAlignment = Alignment.Center,
            ) {
                WatchIcon(icon = icon, contentDescription = null, size = 20.dp, tint = WatchTokens.colorTextSecondary)
            }
            Text(text = title, style = MaterialTheme.typography.titleMedium, color = WatchTokens.colorTextPrimary)
            Text(text = description, style = MaterialTheme.typography.bodyMedium, color = WatchTokens.colorTextSecondary)
            if (actionLabel != null && onAction != null) {
                Spacer(Modifier.height(4.dp))
                WatchPrimaryButton(text = actionLabel, onClick = onAction)
            }
        }
    }
}

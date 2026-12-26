package com.watch.app.core.design

import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.text.ExperimentalTextApi
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontVariation
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp
import com.watch.app.R

@OptIn(ExperimentalTextApi::class)
val InstrumentSansFamily: FontFamily = FontFamily(
    Font(
        resId = R.font.instrument_sans,
        weight = FontWeight.Normal,
        variationSettings = FontVariation.Settings(FontVariation.weight(400)),
    ),
    Font(
        resId = R.font.instrument_sans,
        weight = FontWeight.Medium,
        variationSettings = FontVariation.Settings(FontVariation.weight(550)),
    ),
    Font(
        resId = R.font.instrument_sans,
        weight = FontWeight.SemiBold,
        variationSettings = FontVariation.Settings(FontVariation.weight(600)),
    ),
    Font(
        resId = R.font.instrument_sans,
        weight = FontWeight.Bold,
        variationSettings = FontVariation.Settings(FontVariation.weight(700)),
    ),
)

private val WatchDarkColorScheme = darkColorScheme(
    primary = WatchTokens.colorAction,
    onPrimary = WatchTokens.colorActionText,
    primaryContainer = WatchTokens.colorElevated,
    onPrimaryContainer = WatchTokens.colorTextPrimary,
    secondary = WatchTokens.colorTextSecondary,
    onSecondary = WatchTokens.colorBackground,
    secondaryContainer = WatchTokens.colorSurface,
    onSecondaryContainer = WatchTokens.colorTextPrimary,
    tertiary = WatchTokens.colorAccent,
    onTertiary = WatchTokens.colorBackground,
    background = WatchTokens.colorBackground,
    onBackground = WatchTokens.colorTextPrimary,
    surface = WatchTokens.colorSurface,
    onSurface = WatchTokens.colorTextPrimary,
    surfaceVariant = WatchTokens.colorElevated,
    onSurfaceVariant = WatchTokens.colorTextSecondary,
    surfaceContainerLowest = WatchTokens.colorBackground,
    surfaceContainerLow = WatchTokens.colorSurface,
    surfaceContainer = WatchTokens.colorElevated,
    surfaceContainerHigh = WatchTokens.colorHover,
    surfaceContainerHighest = WatchTokens.colorHover,
    outline = WatchTokens.colorBorder,
    outlineVariant = WatchTokens.colorBorder,
    error = WatchTokens.colorError,
    onError = WatchTokens.colorBackground,
)

private val WatchShapes = Shapes(
    extraSmall = RoundedCornerShape(WatchTokens.radiusSmall),
    small = RoundedCornerShape(WatchTokens.radiusMedium),
    medium = RoundedCornerShape(WatchTokens.radiusLarge),
    large = RoundedCornerShape(16),
    extraLarge = RoundedCornerShape(24),
)

private val WatchTypography = Typography(
    displayLarge = TextStyle(
        fontFamily = InstrumentSansFamily,
        fontWeight = FontWeight.SemiBold,
        fontSize = 36.sp,
        lineHeight = 40.sp,
        letterSpacing = (-0.7).sp,
    ),
    headlineLarge = TextStyle(
        fontFamily = InstrumentSansFamily,
        fontWeight = FontWeight.SemiBold,
        fontSize = 28.sp,
        lineHeight = 32.sp,
        letterSpacing = (-0.5).sp,
    ),
    headlineMedium = TextStyle(
        fontFamily = InstrumentSansFamily,
        fontWeight = FontWeight.SemiBold,
        fontSize = 24.sp,
        lineHeight = 30.sp,
        letterSpacing = (-0.4).sp,
    ),
    titleLarge = TextStyle(
        fontFamily = InstrumentSansFamily,
        fontWeight = FontWeight.SemiBold,
        fontSize = 20.sp,
        lineHeight = 25.sp,
        letterSpacing = (-0.3).sp,
    ),
    titleMedium = TextStyle(
        fontFamily = InstrumentSansFamily,
        fontWeight = FontWeight.Medium,
        fontSize = 16.sp,
        lineHeight = 22.sp,
    ),
    titleSmall = TextStyle(
        fontFamily = InstrumentSansFamily,
        fontWeight = FontWeight.Medium,
        fontSize = 14.sp,
        lineHeight = 20.sp,
    ),
    bodyLarge = TextStyle(
        fontFamily = InstrumentSansFamily,
        fontWeight = FontWeight.Normal,
        fontSize = 16.sp,
        lineHeight = 24.sp,
    ),
    bodyMedium = TextStyle(
        fontFamily = InstrumentSansFamily,
        fontWeight = FontWeight.Normal,
        fontSize = 14.sp,
        lineHeight = 21.sp,
    ),
    bodySmall = TextStyle(
        fontFamily = InstrumentSansFamily,
        fontWeight = FontWeight.Normal,
        fontSize = 13.sp,
        lineHeight = 18.sp,
    ),
    labelLarge = TextStyle(
        fontFamily = InstrumentSansFamily,
        fontWeight = FontWeight.Medium,
        fontSize = 14.sp,
        lineHeight = 20.sp,
    ),
    labelMedium = TextStyle(
        fontFamily = InstrumentSansFamily,
        fontWeight = FontWeight.Medium,
        fontSize = 13.sp,
        lineHeight = 16.sp,
    ),
    labelSmall = TextStyle(
        fontFamily = InstrumentSansFamily,
        fontWeight = FontWeight.Medium,
        fontSize = 12.sp,
        lineHeight = 16.sp,
    ),
)

@Composable
fun WatchTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = WatchDarkColorScheme,
        shapes = WatchShapes,
        typography = WatchTypography,
        content = content,
    )
}

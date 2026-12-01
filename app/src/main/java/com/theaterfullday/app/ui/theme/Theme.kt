package com.theaterfullday.app.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

private val TheaterDarkColorScheme = darkColorScheme(
    primary = StageIndigo,
    onPrimary = Color.White,
    primaryContainer = StageIndigoBubble,
    onPrimaryContainer = Color.White,
    secondary = StageAmber,
    onSecondary = StageObsidian,
    secondaryContainer = StageSurfaceVariant,
    onSecondaryContainer = StageTextPrimary,
    tertiary = StageEmerald,
    onTertiary = StageObsidian,
    background = StageObsidian,
    onBackground = StageTextPrimary,
    surface = StageSurface,
    onSurface = StageTextPrimary,
    surfaceVariant = StageSurfaceVariant,
    onSurfaceVariant = StageTextSecondary,
    surfaceContainerLowest = StageInputBg,
    surfaceContainerLow = StageSurfaceDark,
    surfaceContainer = StageSurface,
    surfaceContainerHigh = StageSurfaceElevated,
    surfaceContainerHighest = StageSurfaceVariant,
    outline = StageBorderStrong,
    outlineVariant = StageBorder,
    error = StageError,
    onError = StageObsidian,
    errorContainer = StageErrorSurface,
    onErrorContainer = StageErrorSoft
)

@Composable
fun TheaterFulldayTheme(
    content: @Composable () -> Unit
) {
    MaterialTheme(
        colorScheme = TheaterDarkColorScheme,
        typography = TheaterTypography,
        shapes = TheaterShapes,
        content = content
    )
}

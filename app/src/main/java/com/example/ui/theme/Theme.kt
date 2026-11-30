package com.example.ui.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp

private val LexArhivLightScheme = lightColorScheme(
    primary = OxfordNavy,
    onPrimary = Color.White,
    primaryContainer = OxfordNavyContainer,
    onPrimaryContainer = OxfordNavy,
    secondary = BurnishedBrass,
    onSecondary = Color.White,
    secondaryContainer = BurnishedBrassContainer,
    onSecondaryContainer = Color(0xFF422C00),
    tertiary = EmeraldResolved,
    onTertiary = Color.White,
    tertiaryContainer = EmeraldContainer,
    onTertiaryContainer = EmeraldResolved,
    background = WarmParchment,
    onBackground = SlateInk,
    surface = WarmSurface,
    onSurface = SlateInk,
    surfaceVariant = WarmSurfaceVariant,
    onSurfaceVariant = MutedSlate,
    outline = HairlineOutline,
    error = CrimsonUrgent,
    onError = Color.White,
    errorContainer = CrimsonContainer,
    onErrorContainer = CrimsonUrgent
)

private val LexArhivDarkScheme = darkColorScheme(
    primary = BurnishedBrassLight,
    onPrimary = DarkMidnightBg,
    primaryContainer = OxfordNavyLight,
    onPrimaryContainer = DarkParchmentText,
    secondary = Color(0xFF8AB4F8),
    onSecondary = DarkMidnightBg,
    secondaryContainer = DarkNavySurfaceVariant,
    onSecondaryContainer = DarkParchmentText,
    tertiary = Color(0xFF6DD5A5),
    onTertiary = DarkMidnightBg,
    tertiaryContainer = Color(0xFF154230),
    onTertiaryContainer = Color(0xFF9AF0C7),
    background = DarkMidnightBg,
    onBackground = DarkParchmentText,
    surface = DarkNavySurface,
    onSurface = DarkParchmentText,
    surfaceVariant = DarkNavySurfaceVariant,
    onSurfaceVariant = DarkMutedText,
    outline = DarkOutline,
    error = Color(0xFFF2B8B5),
    onError = Color(0xFF601410),
    errorContainer = Color(0xFF8C1D18),
    onErrorContainer = Color(0xFFF9DEDC)
)

val LexArhivShapes = Shapes(
    small = RoundedCornerShape(10.dp),
    medium = RoundedCornerShape(14.dp),
    large = RoundedCornerShape(18.dp),
    extraLarge = RoundedCornerShape(24.dp)
)

@Composable
fun LexArhivTheme(
    darkTheme: Boolean = isSystemInDarkTheme(),
    content: @Composable () -> Unit
) {
    val colorScheme = if (darkTheme) LexArhivDarkScheme else LexArhivLightScheme
    MaterialTheme(
        colorScheme = colorScheme,
        typography = LexArhivTypography,
        shapes = LexArhivShapes,
        content = content
    )
}

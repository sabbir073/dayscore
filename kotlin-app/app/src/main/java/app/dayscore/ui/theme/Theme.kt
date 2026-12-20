package app.dayscore.ui.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.ReadOnlyComposable
import androidx.compose.runtime.staticCompositionLocalOf

/** "system", "light" or "dark", as saved in settings. */
enum class ThemeMode { System, Light, Dark }

/** The app language: Bangla by default, English as the other choice. */
val LocalLang = staticCompositionLocalOf { "bn" }

/** Picks the right words for the current language: t("Save", "সেভ করুন"). */
@Composable @ReadOnlyComposable
fun t(en: String, bn: String) = if (LocalLang.current == "en") en else bn

private val bnDigits = charArrayOf('০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯')

/** Numbers in the reader's own digits. */
@Composable @ReadOnlyComposable
fun num(n: Any): String = if (LocalLang.current == "en") n.toString() else n.toString().map { if (it in '0'..'9') bnDigits[it - '0'] else it }.joinToString("")


@Composable
fun DayScoreTheme(mode: ThemeMode = ThemeMode.System, lang: String = "bn", content: @Composable () -> Unit) {
    val dark = when (mode) { ThemeMode.System -> isSystemInDarkTheme(); ThemeMode.Light -> false; ThemeMode.Dark -> true }
    val c = if (dark) DarkColors else LightColors
    val type = DsType()
    val scheme = (if (dark) darkColorScheme() else lightColorScheme()).copy(
        primary = c.brand, onPrimary = c.onBrand, primaryContainer = c.brandSoft, onPrimaryContainer = c.brand,
        secondary = c.accent, onSecondary = c.onBrand, secondaryContainer = c.accentSoft,
        tertiary = c.mint, tertiaryContainer = c.mintSoft,
        background = c.page, onBackground = c.text, surface = c.surface, onSurface = c.text,
        surfaceVariant = c.surface2, onSurfaceVariant = c.text2, surfaceContainer = c.surface, surfaceContainerHigh = c.surface,
        surfaceContainerLow = c.surface, surfaceContainerLowest = c.surface, surfaceContainerHighest = c.surface2,
        outline = c.border, outlineVariant = c.border, error = c.danger, errorContainer = c.dangerSoft, scrim = c.scrim,
    )
    CompositionLocalProvider(LocalDs provides c, LocalType provides type, LocalLang provides lang) {
        MaterialTheme(colorScheme = scheme, typography = MaterialTheme.typography.copy(
            bodyLarge = type.body, bodyMedium = type.body, bodySmall = type.small, labelLarge = type.button,
            titleMedium = type.title, titleLarge = type.h2, headlineSmall = type.h2, headlineMedium = type.h1,
        ), content = content)
    }
}

object Theme {
    val c: DsColors @Composable @ReadOnlyComposable get() = LocalDs.current
    val type: DsType @Composable @ReadOnlyComposable get() = LocalType.current
}


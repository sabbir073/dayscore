package app.dayscore.ui.theme

import androidx.compose.runtime.Immutable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp

/** Colour tokens copied from the Figma "Color" variables (Light and Dark modes). */
@Immutable
data class DsColors(
    val page: Color, val surface: Color, val surface2: Color, val inverse: Color,
    val text: Color, val text2: Color, val text3: Color, val onBrand: Color, val textInverse: Color,
    val brand: Color, val brandSoft: Color, val accent: Color, val accentSoft: Color, val accentStrong: Color,
    val mint: Color, val mintSoft: Color, val border: Color, val track: Color,
    val danger: Color, val dangerSoft: Color, val scrim: Color,
    val dark: Boolean,
)

val LightColors = DsColors(
    page = Color(0xFFEEEDF3), surface = Color(0xFFFAFAFC), surface2 = Color(0xFFE6E4EE), inverse = Color(0xFF0F0F14),
    text = Color(0xFF121217), text2 = Color(0xFF6E6C7A), text3 = Color(0xFFA3A1AE), onBrand = Color.White, textInverse = Color.White,
    brand = Color(0xFF6A2BFF), brandSoft = Color(0xFFECE5FF), accent = Color(0xFFFF8A3D), accentSoft = Color(0xFFFFE9D9), accentStrong = Color(0xFFB4500E),
    mint = Color(0xFF2FB8A4), mintSoft = Color(0xFFDDF5F1), border = Color(0xFFE2E1EA), track = Color(0xFFDEDCE8),
    danger = Color(0xFFD93B3B), dangerSoft = Color(0xFFFCEBEB), scrim = Color(0x8C0F0A29),
    dark = false,
)

val DarkColors = DsColors(
    page = Color(0xFF0E0D14), surface = Color(0xFF1A1924), surface2 = Color(0xFF252331), inverse = Color.White,
    text = Color(0xFFF4F3F8), text2 = Color(0xFFA9A6B8), text3 = Color(0xFF6F6C80), onBrand = Color.White, textInverse = Color(0xFF0F0F14),
    brand = Color(0xFF8B5CFF), brandSoft = Color(0xFF2A2045), accent = Color(0xFFFF9A55), accentSoft = Color(0xFF3A2618), accentStrong = Color(0xFFFFB27D),
    mint = Color(0xFF4FD6C1), mintSoft = Color(0xFF173430), border = Color(0xFF2C2A3A), track = Color(0xFF34314A),
    danger = Color(0xFFFF7373), dangerSoft = Color(0xFF451F21), scrim = Color(0xA6000000),
    dark = true,
)

/** Radius and spacing tokens (Figma "Dimension" collection). */
object Ds {
    val rSm = 10.dp; val rMd = 14.dp; val rLg = 20.dp; val rXl = 28.dp
    val s1 = 4.dp; val s2 = 8.dp; val s3 = 12.dp; val s4 = 16.dp; val s5 = 20.dp; val s6 = 24.dp; val s8 = 32.dp
    /** Smallest touch target. */
    val touch = 48.dp
}

val LocalDs = staticCompositionLocalOf { LightColors }

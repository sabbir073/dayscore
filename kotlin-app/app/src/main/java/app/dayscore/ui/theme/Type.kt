package app.dayscore.ui.theme

import androidx.compose.runtime.Immutable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp
import app.dayscore.R

/** Anek Bangla for headings and big numbers, Hind Siliguri for body (owner pick 2026-12-14). Subset to Bangla + Latin. */
val Anek = FontFamily(Font(R.font.anekbangla_medium, FontWeight.Medium), Font(R.font.anekbangla_semibold, FontWeight.SemiBold))
val Hind = FontFamily(
    Font(R.font.hindsiliguri_regular, FontWeight.Normal),
    Font(R.font.hindsiliguri_medium, FontWeight.Medium),
    Font(R.font.hindsiliguri_semibold, FontWeight.SemiBold),
)

/** Text styles from the Figma file. Line heights give Bangla room for its marks above and below. */
@Immutable
data class DsType(
    val display: TextStyle = TextStyle(fontFamily = Anek, fontWeight = FontWeight.Medium, fontSize = 36.sp, lineHeight = 44.sp),
    val h1: TextStyle = TextStyle(fontFamily = Anek, fontWeight = FontWeight.Medium, fontSize = 29.sp, lineHeight = 36.sp),
    val h2: TextStyle = TextStyle(fontFamily = Anek, fontWeight = FontWeight.Medium, fontSize = 22.sp, lineHeight = 30.sp),
    val title: TextStyle = TextStyle(fontFamily = Hind, fontWeight = FontWeight.SemiBold, fontSize = 16.sp, lineHeight = 24.sp),
    val body: TextStyle = TextStyle(fontFamily = Hind, fontWeight = FontWeight.Normal, fontSize = 15.sp, lineHeight = 23.sp),
    val small: TextStyle = TextStyle(fontFamily = Hind, fontWeight = FontWeight.Normal, fontSize = 13.sp, lineHeight = 19.sp),
    val caption: TextStyle = TextStyle(fontFamily = Hind, fontWeight = FontWeight.Medium, fontSize = 12.sp, lineHeight = 17.sp),
    val button: TextStyle = TextStyle(fontFamily = Hind, fontWeight = FontWeight.SemiBold, fontSize = 16.sp, lineHeight = 22.sp),
    val score: TextStyle = TextStyle(fontFamily = Anek, fontWeight = FontWeight.SemiBold, fontSize = 40.sp, lineHeight = 44.sp),
)

val LocalType = staticCompositionLocalOf { DsType() }

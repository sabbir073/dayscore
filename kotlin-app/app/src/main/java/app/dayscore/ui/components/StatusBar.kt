package app.dayscore.ui.components

import android.app.Activity
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.windowInsetsTopHeight
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.platform.LocalView
import androidx.core.view.WindowCompat

private class Ask(val light: Boolean)
private val asks = mutableListOf<Ask>()
private var before = true

/** Clock and battery icons that stay readable on [ground]; the earlier look comes back when this leaves the screen. */
@Composable
fun StatusBarFor(ground: Color) {
    val view = LocalView.current
    val dark = ground.luminance() < .4f
    DisposableEffect(dark) {
        val w = (view.context as? Activity)?.window ?: return@DisposableEffect onDispose { }
        val bars = WindowCompat.getInsetsController(w, view)
        // Two pages overlap while one slides over the other, so the newest page still on screen decides; none left: the first look.
        if (asks.isEmpty()) before = bars.isAppearanceLightStatusBars
        val mine = Ask(!dark)
        asks += mine
        bars.isAppearanceLightStatusBars = mine.light
        onDispose { asks -= mine; bars.isAppearanceLightStatusBars = asks.lastOrNull()?.light ?: before }
    }
}

/** A solid strip behind the status bar, so scrolling content never runs under the clock. */
@Composable
fun StatusBarStrip(color: Color) = Box(Modifier.fillMaxWidth().windowInsetsTopHeight(WindowInsets.statusBars).background(color))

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

/** Clock and battery icons that stay readable on [ground]; the earlier look comes back when this leaves the screen. */
@Composable
fun StatusBarFor(ground: Color) {
    val view = LocalView.current
    val dark = ground.luminance() < .4f
    DisposableEffect(dark) {
        val w = (view.context as? Activity)?.window ?: return@DisposableEffect onDispose { }
        val bars = WindowCompat.getInsetsController(w, view)
        val was = bars.isAppearanceLightStatusBars
        bars.isAppearanceLightStatusBars = !dark
        onDispose { bars.isAppearanceLightStatusBars = was }
    }
}

/** A solid strip behind the status bar, so scrolling content never runs under the clock. */
@Composable
fun StatusBarStrip(color: Color) = Box(Modifier.fillMaxWidth().windowInsetsTopHeight(WindowInsets.statusBars).background(color))

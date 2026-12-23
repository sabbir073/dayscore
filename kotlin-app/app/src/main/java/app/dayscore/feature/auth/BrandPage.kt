package app.dayscore.feature.auth

import androidx.annotation.DrawableRes
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.isImeVisible
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import app.dayscore.R
import app.dayscore.ui.components.Fill
import app.dayscore.ui.components.Gap
import app.dayscore.ui.components.IconBtn
import app.dayscore.ui.components.Tx
import app.dayscore.ui.theme.Theme
import app.dayscore.ui.theme.t

/** Figma 01-04: the purple sign-in pages with the companion character. */
@Composable
fun BrandPage(
    onBack: (() -> Unit)? = null, dots: Int = 0, dot: Int = 0, top: @Composable () -> Unit = {},
    bottom: (@Composable ColumnScope.() -> Unit)? = null,
    content: @Composable ColumnScope.() -> Unit,
) {
    val brand = Theme.c.brand
    Box(Modifier.fillMaxSize().background(Brush.verticalGradient(listOf(lerp(brand, Color.White, .22f), brand)))) {
        Column(Modifier.fillMaxSize().safeDrawingPadding().imePadding()) {
            Box(Modifier.fillMaxWidth().height(56.dp).padding(horizontal = 8.dp), contentAlignment = Alignment.Center) {
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    repeat(dots) { Box(Modifier.size(6.dp).clip(CircleShape).background(Color.White.copy(alpha = if (it == dot) 1f else .45f))) }
                }
                if (onBack != null) Box(Modifier.align(Alignment.CenterStart)) { IconBtn(R.drawable.ic_chevron_left, onBack, label = t("Back", "ফিরে যান"), bg = Color.White.copy(alpha = .2f), tint = Color.White) }
                Box(Modifier.align(Alignment.CenterEnd)) { top() }
            }
            Column(Modifier.weight(1f).fillMaxWidth().verticalScroll(rememberScrollState()).padding(horizontal = 20.dp, vertical = 8.dp), content = content)
            if (bottom != null) Column(Modifier.fillMaxWidth().padding(start = 20.dp, end = 20.dp, bottom = 12.dp, top = 8.dp), content = bottom)
        }
    }
}

/** The companion on the welcome pages. It steps aside while the keyboard is open, so the fields stay in view. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun Character(@DrawableRes id: Int = R.drawable.char_general_m_wave, size: Dp = 200.dp, modifier: Modifier = Modifier) {
    if (!WindowInsets.isImeVisible) Image(painterResource(id), contentDescription = null, modifier = modifier.size(size))
}

@Composable
fun BrandTitle(title: String, body: String?) {
    Tx(title, Theme.type.h1, Modifier.fillMaxWidth(), color = Color.White, align = TextAlign.Center)
    if (body != null) { Gap(8.dp); Tx(body, Theme.type.body, Modifier.fillMaxWidth(), color = Color.White.copy(alpha = .9f), align = TextAlign.Center) }
}

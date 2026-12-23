package app.dayscore.ui.components

import androidx.annotation.DrawableRes
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import app.dayscore.nav.LocalNav
import app.dayscore.ui.theme.Ds
import app.dayscore.ui.theme.Theme

/**
 * Every life area has the same shape: a title bar, up to four tabs at the top, then scrolling content.
 * Learning one hub teaches them all.
 */
@Composable
fun Hub(title: String, tabs: List<String>, actions: @Composable androidx.compose.foundation.layout.RowScope.() -> Unit = {}, content: @Composable ColumnScope.(Int) -> Unit) {
    val nav = LocalNav.current
    var tab by rememberSaveable(title) { mutableIntStateOf(0) }
    Column(Modifier.fillMaxSize().background(Theme.c.page)) {
        AppBar(title, onBack = { nav.popBackStack() }, actions = actions)
        if (tabs.size > 1) { Segments(tabs, tab) { tab = it }; Gap(Ds.s3) }
        Column(Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(horizontal = Ds.s4)) {
            content(tab)
            Gap(96.dp)
        }
    }
}

/** Figma segmented control: a soft track with the chosen part raised. */
@Composable
fun Segments(items: List<String>, selected: Int, modifier: Modifier = Modifier.padding(horizontal = Ds.s4), onPick: (Int) -> Unit) {
    val c = Theme.c
    Row(modifier.fillMaxWidth().clip(CircleShape).background(c.surface2).padding(4.dp).horizontalScroll(rememberScrollState())) {
        items.forEachIndexed { i, s ->
            val on = i == selected
            Box(
                Modifier.height(40.dp).clip(CircleShape).background(if (on) c.surface else Color.Transparent)
                    .semantics { this.selected = on }.clickable(role = Role.Tab) { onPick(i) }.padding(horizontal = 16.dp),
                contentAlignment = Alignment.Center,
            ) { Tx(s, Theme.type.caption, color = if (on) c.text else c.text2, maxLines = 1) }
        }
    }
}

/** A coloured tile that opens a tool or an area. */
@Composable
fun Tile(@DrawableRes icon: Int, label: String, sub: String?, bg: Color, modifier: Modifier = Modifier, onClick: () -> Unit) =
    Column(modifier.clip(RoundedCornerShape(Ds.rLg)).background(Theme.c.surface).clickable(role = Role.Button, onClick = onClick).padding(14.dp)) {
        Box(Modifier.size(40.dp).clip(RoundedCornerShape(Ds.rMd)).background(bg), contentAlignment = Alignment.Center) { Ic(icon, size = 20.dp) }
        Gap(10.dp)
        Tx(label, Theme.type.title, maxLines = 1)
        if (!sub.isNullOrBlank()) Tx(sub, Theme.type.caption, color = Theme.c.text2, maxLines = 1)
    }

/** Tiles two to a row. */
@Composable
fun TileGrid(items: List<@Composable (Modifier) -> Unit>) {
    items.chunked(2).forEach { row ->
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            row.forEach { it(Modifier.weight(1f)) }
            if (row.size == 1) Box(Modifier.weight(1f))
        }
        Gap(10.dp)
    }
}

/** A small section title inside a hub. */
@Composable
fun SectionTitle(text: String, action: String? = null, onAction: () -> Unit = {}) {
    Gap(Ds.s4)
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
        Tx(text, Theme.type.h2, Modifier.weight(1f))
        if (action != null) Tx(action, Theme.type.caption, Modifier.clip(CircleShape).clickable(onClick = onAction).padding(8.dp), color = Theme.c.brand)
    }
    Gap(Ds.s3)
}

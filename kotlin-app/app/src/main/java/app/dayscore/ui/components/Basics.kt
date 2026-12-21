package app.dayscore.ui.components

import androidx.annotation.DrawableRes
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import app.dayscore.R
import app.dayscore.ui.theme.Ds
import app.dayscore.ui.theme.Theme
import app.dayscore.ui.theme.t

/** A Lucide icon from res/drawable, tinted. */
@Composable
fun Ic(@DrawableRes id: Int, modifier: Modifier = Modifier, tint: Color = Theme.c.text, size: Dp = 22.dp, label: String? = null) =
    Icon(painterResource(id), contentDescription = label, modifier = modifier.size(size), tint = tint)

@Composable
fun Tx(text: String, style: TextStyle, modifier: Modifier = Modifier, color: Color = Theme.c.text, align: TextAlign? = null, maxLines: Int = Int.MAX_VALUE) =
    Text(text, modifier, color = color, style = style, textAlign = align, maxLines = maxLines, overflow = TextOverflow.Ellipsis)

@Composable fun Gap(h: Dp) = Spacer(Modifier.height(h))
@Composable fun RowScope.Fill() = Spacer(Modifier.weight(1f))
@Composable fun HGap(w: Dp) = Spacer(Modifier.width(w))

enum class BtnKind { Primary, Secondary, Ghost, OnBrand, OnBrandSoft, Danger }

/** Figma Button: 52 high, fully round. Shows a spinner while [busy]. */
@Composable
fun Btn(
    label: String, onClick: () -> Unit, modifier: Modifier = Modifier, kind: BtnKind = BtnKind.Primary,
    @DrawableRes icon: Int? = null, busy: Boolean = false, enabled: Boolean = true,
) {
    val c = Theme.c
    val (bg, fg) = when (kind) {
        BtnKind.Primary -> c.brand to c.onBrand
        BtnKind.Secondary -> c.surface2 to c.text
        BtnKind.Ghost -> Color.Transparent to c.brand
        BtnKind.OnBrand -> Color.White to Color(0xFF121217)
        BtnKind.OnBrandSoft -> Color.White.copy(alpha = .18f) to Color.White
        BtnKind.Danger -> c.dangerSoft to c.danger
    }
    val on = enabled && !busy
    Row(
        modifier.fillMaxWidth().height(52.dp).clip(CircleShape).background(if (enabled) bg else bg.copy(alpha = .5f))
            .clickable(enabled = on, role = Role.Button, onClick = onClick).padding(horizontal = 16.dp),
        horizontalArrangement = Arrangement.Center, verticalAlignment = Alignment.CenterVertically,
    ) {
        if (busy) CircularProgressIndicator(Modifier.size(20.dp), color = fg, strokeWidth = 2.dp)
        else {
            if (icon != null) { Ic(icon, tint = fg, size = 20.dp); HGap(8.dp) }
            Tx(label, Theme.type.button, color = if (enabled) fg else fg.copy(alpha = .6f), maxLines = 1)
        }
    }
}

/** A rounded surface card. */
@Composable
fun Card(
    modifier: Modifier = Modifier, color: Color = Theme.c.surface, radius: Dp = Ds.rLg, padding: PaddingValues = PaddingValues(Ds.s4),
    onClick: (() -> Unit)? = null, content: @Composable ColumnScope.() -> Unit,
) = Column(
    modifier.fillMaxWidth().clip(RoundedCornerShape(radius)).background(color)
        .then(if (onClick != null) Modifier.clickable(onClick = onClick) else Modifier).padding(padding),
    content = content,
)

/** Figma AppBar: 56 high, back button, title, optional actions. */
@Composable
fun AppBar(title: String, onBack: (() -> Unit)? = null, actions: @Composable RowScope.() -> Unit = {}) {
    Row(Modifier.fillMaxWidth().statusBarsPadding().height(56.dp).padding(horizontal = Ds.s2), verticalAlignment = Alignment.CenterVertically) {
        if (onBack != null) IconBtn(R.drawable.ic_arrow_left, onBack, label = t("Back", "পেছনে")) else HGap(Ds.s2)
        Tx(title, Theme.type.title.copy(fontSize = Theme.type.h2.fontSize, fontFamily = Theme.type.h2.fontFamily), Modifier.weight(1f).padding(horizontal = Ds.s2), maxLines = 1)
        actions()
    }
}

/** A round 44 dp icon button (48 dp touch area). */
@Composable
fun IconBtn(@DrawableRes icon: Int, onClick: () -> Unit, label: String, bg: Color = Color.Transparent, tint: Color = Theme.c.text) =
    Box(Modifier.size(Ds.touch).clip(CircleShape).clickable(role = Role.Button, onClickLabel = label, onClick = onClick), contentAlignment = Alignment.Center) {
        Box(Modifier.size(44.dp).clip(CircleShape).background(bg), contentAlignment = Alignment.Center) { Ic(icon, tint = tint, label = label) }
    }

/** Figma Chip: pill, 1.5 border; brand fill when selected. */
@Composable
fun Chip(label: String, selected: Boolean, onClick: () -> Unit, modifier: Modifier = Modifier) {
    val c = Theme.c
    Box(
        modifier.heightIn(min = 40.dp).clip(CircleShape).background(if (selected) c.brand else c.surface)
            .border(1.5.dp, if (selected) c.brand else c.border, CircleShape)
            .clickable(role = Role.Tab, onClick = onClick).padding(horizontal = 16.dp, vertical = 8.dp),
        contentAlignment = Alignment.Center,
    ) { Tx(label, Theme.type.caption.copy(fontSize = Theme.type.small.fontSize), color = if (selected) c.onBrand else c.text) }
}

/** Figma SelectCard: a choice with icon, title and line of help; ring when picked. */
@Composable
fun SelectCard(title: String, desc: String?, selected: Boolean, onClick: () -> Unit, @DrawableRes icon: Int? = null, modifier: Modifier = Modifier) {
    val c = Theme.c
    val shape = RoundedCornerShape(Ds.rLg)
    Row(
        modifier.fillMaxWidth().heightIn(min = 72.dp).clip(shape).background(if (selected) c.brandSoft else c.surface)
            .border(1.5.dp, if (selected) c.brand else c.border, shape)
            .clickable(role = Role.RadioButton, onClick = onClick).padding(Ds.s4),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        if (icon != null) {
            Box(Modifier.size(44.dp).clip(RoundedCornerShape(Ds.rMd)).background(if (selected) c.brand else c.surface2), contentAlignment = Alignment.Center) {
                Ic(icon, tint = if (selected) c.onBrand else c.text)
            }
            HGap(14.dp)
        }
        Column(Modifier.weight(1f)) {
            Tx(title, Theme.type.title)
            if (desc != null) Tx(desc, Theme.type.small, color = c.text2)
        }
        Box(Modifier.size(22.dp).clip(CircleShape).background(if (selected) c.brand else Color.Transparent).border(1.5.dp, if (selected) c.brand else c.text3, CircleShape), contentAlignment = Alignment.Center) {
            if (selected) Ic(R.drawable.ic_check, tint = c.onBrand, size = 14.dp)
        }
    }
}

/** Figma ListRow: icon, title, optional detail and trailing content. */
@Composable
fun ListRow(title: String, detail: String? = null, @DrawableRes icon: Int? = null, onClick: (() -> Unit)? = null, trailing: @Composable () -> Unit = {
    if (onClick != null) Ic(R.drawable.ic_chevron_right, tint = Theme.c.text3, size = 20.dp)
}) {
    val c = Theme.c
    Row(
        Modifier.fillMaxWidth().heightIn(min = 56.dp).then(if (onClick != null) Modifier.clickable(onClick = onClick) else Modifier)
            .padding(horizontal = Ds.s4, vertical = Ds.s3),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        if (icon != null) {
            Box(Modifier.size(40.dp).clip(RoundedCornerShape(Ds.rSm)).background(c.brandSoft), contentAlignment = Alignment.Center) { Ic(icon, tint = c.brand, size = 20.dp) }
            HGap(Ds.s3)
        }
        Column(Modifier.weight(1f)) {
            Tx(title, Theme.type.title.copy(fontWeight = Theme.type.caption.fontWeight))
            if (detail != null) Tx(detail, Theme.type.small, color = c.text2)
        }
        trailing()
    }
}

/** Figma Toggle: 48 x 28. */
@Composable
fun Toggle(on: Boolean, onChange: (Boolean) -> Unit, label: String) {
    val c = Theme.c
    Box(
        Modifier.size(48.dp, 28.dp).clip(CircleShape).background(if (on) c.brand else c.track)
            .clickable(role = Role.Switch, onClickLabel = label) { onChange(!on) }.padding(3.dp),
        contentAlignment = if (on) Alignment.CenterEnd else Alignment.CenterStart,
    ) { Box(Modifier.size(22.dp).clip(CircleShape).background(Color.White)) }
}

@Composable
fun ToggleRow(title: String, detail: String?, on: Boolean, onChange: (Boolean) -> Unit, @DrawableRes icon: Int? = null) =
    ListRow(title, detail, icon, onClick = { onChange(!on) }) { Toggle(on, onChange, title) }

/** Figma StatTile: a small number card. */
@Composable
fun StatTile(label: String, value: String, @DrawableRes icon: Int, bg: Color, modifier: Modifier = Modifier, onClick: (() -> Unit)? = null) =
    Card(modifier, color = bg, padding = PaddingValues(14.dp), onClick = onClick) {
        Ic(icon, size = 20.dp)
        Gap(Ds.s2)
        Tx(label, Theme.type.caption, color = Theme.c.text2)
        Tx(value, Theme.type.title, maxLines = 1)
    }

/** Empty, error and offline states: picture or icon, a title, a line, and one action. */
@Composable
fun StateView(title: String, body: String, @DrawableRes icon: Int = R.drawable.ic_circle_alert, action: String? = null, onAction: () -> Unit = {}, modifier: Modifier = Modifier) =
    Column(modifier.fillMaxWidth().padding(Ds.s6), horizontalAlignment = Alignment.CenterHorizontally) {
        Box(Modifier.size(64.dp).clip(CircleShape).background(Theme.c.brandSoft), contentAlignment = Alignment.Center) { Ic(icon, tint = Theme.c.brand, size = 28.dp) }
        Gap(Ds.s4)
        Tx(title, Theme.type.h2, align = TextAlign.Center)
        Gap(Ds.s2)
        Tx(body, Theme.type.body, color = Theme.c.text2, align = TextAlign.Center)
        if (action != null) { Gap(Ds.s5); Btn(action, onAction, Modifier.width(220.dp)) }
    }

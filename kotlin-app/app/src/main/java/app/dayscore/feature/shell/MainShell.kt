package app.dayscore.feature.shell

import androidx.annotation.DrawableRes
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.isImeVisible
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import app.dayscore.LocalGraph
import app.dayscore.R
import app.dayscore.feature.home.HomeScreen
import app.dayscore.feature.home.QuickAddSheet
import app.dayscore.nav.LocalNav
import app.dayscore.nav.MoodLog
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import app.dayscore.ui.components.Btn
import app.dayscore.ui.components.BtnKind
import app.dayscore.ui.components.Card
import app.dayscore.ui.components.Chip
import app.dayscore.ui.components.Gap
import app.dayscore.ui.components.Ic
import app.dayscore.ui.components.ListRow
import app.dayscore.ui.components.StateView
import app.dayscore.ui.components.Tx
import app.dayscore.ui.components.rememberAction
import app.dayscore.ui.theme.Ds
import app.dayscore.ui.theme.Theme
import app.dayscore.ui.theme.ThemeMode
import app.dayscore.ui.theme.t
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull

enum class Tab(@DrawableRes val icon: Int) { Home(R.drawable.ic_house), Plan(R.drawable.ic_layers), Companion(R.drawable.ic_message_circle), Report(R.drawable.ic_chart_column), Profile(R.drawable.ic_user) }

@Composable
fun Tab.label() = when (this) {
    Tab.Home -> t("Home", "হোম"); Tab.Plan -> t("Plan", "প্ল্যান"); Tab.Companion -> t("Companion", "সঙ্গী")
    Tab.Report -> t("Report", "রিপোর্ট"); Tab.Profile -> t("Profile", "প্রোফাইল")
}

/** The five tabs from Figma: Home, Plan, Companion, Report, Profile. Each tab keeps its place. */
@OptIn(androidx.compose.foundation.layout.ExperimentalLayoutApi::class)
@Composable
fun MainShell() {
    val nav = LocalNav.current
    var tab by rememberSaveable { mutableIntStateOf(0) }
    var adding by rememberSaveable { mutableStateOf(false) }
    var refresh by remember { mutableIntStateOf(0) }
    val current = Tab.entries[tab]
    Column(Modifier.fillMaxSize().background(Theme.c.page)) {
        Box(Modifier.weight(1f).fillMaxWidth().statusBarsPadding()) {
            when (current) {
                Tab.Home -> HomeScreen(refresh)
                Tab.Plan -> app.dayscore.feature.plan.PlanTab()
                Tab.Companion -> app.dayscore.feature.companion.CompanionTab()
                Tab.Report -> app.dayscore.feature.report.ReportTab()
                Tab.Profile -> ProfileTab()
            }
            if (current == Tab.Home || current == Tab.Plan) AddButton(Modifier.align(Alignment.BottomEnd).padding(Ds.s4)) { adding = true }
        }
        // While typing (the Companion chat), the keyboard takes the bar's place.
        if (!WindowInsets.isImeVisible) BottomBar(current) { tab = it.ordinal }
    }
    if (adding) QuickAddSheet(onClose = { adding = false }, onSaved = { refresh++ }, openMood = { nav.navigate(MoodLog) })
}

/** The one + for adding anything (Figma K1.03). */
@Composable
private fun AddButton(modifier: Modifier, onClick: () -> Unit) {
    val c = Theme.c
    Box(
        modifier.size(60.dp).shadow(8.dp, CircleShape).clip(CircleShape).background(c.brand).clickable(role = Role.Button, onClickLabel = t("Add", "যোগ করুন"), onClick = onClick),
        contentAlignment = Alignment.Center,
    ) { Ic(R.drawable.ic_plus, tint = c.onBrand, size = 28.dp, label = t("Add", "যোগ করুন")) }
}

/** Figma BottomNav: full width, icon over label, brand colour when active. */
@Composable
fun BottomBar(current: Tab, onPick: (Tab) -> Unit) {
    val c = Theme.c
    Row(
        Modifier.fillMaxWidth().background(c.surface).windowInsetsPadding(WindowInsets.navigationBars).height(64.dp).padding(horizontal = 12.dp),
        horizontalArrangement = Arrangement.SpaceAround, verticalAlignment = Alignment.CenterVertically,
    ) {
        Tab.entries.forEach { tab ->
            val on = tab == current
            Column(
                Modifier.weight(1f).height(64.dp).semantics { selected = on }.clickable(role = Role.Tab) { onPick(tab) },
                horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center,
            ) {
                Ic(tab.icon, tint = if (on) c.brand else c.text3, size = 24.dp)
                Gap(2.dp)
                Tx(tab.label(), Theme.type.caption, color = if (on) c.brand else c.text3, maxLines = 1)
            }
        }
    }
}

@Composable
private fun Placeholder(tab: Tab) =
    Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
        StateView(tab.label(), t("This page arrives in the next build.", "এই পাতাটি পরের বিল্ডে আসছে।"), icon = tab.icon)
    }

@Composable
private fun ProfileTab() {
    val g = LocalGraph.current
    val me = g.session.current
    val lang by g.prefs.lang.collectAsState()
    val theme by g.prefs.theme.collectAsState()
    val out = rememberAction()
    val name = (me?.get("nickname") as? JsonPrimitive)?.contentOrNull ?: (me?.get("name") as? JsonPrimitive)?.contentOrNull ?: ""
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(Ds.s4)) {
        Tx(t("Profile", "প্রোফাইল"), Theme.type.h1)
        Gap(Ds.s4)
        Card { Tx(name, Theme.type.h2); (me?.get("email") as? JsonPrimitive)?.contentOrNull?.let { Tx(it, Theme.type.small, color = Theme.c.text2) } }
        Gap(Ds.s4)
        Card(padding = androidx.compose.foundation.layout.PaddingValues(vertical = Ds.s2)) {
            ListRow(t("Language", "ভাষা"), icon = R.drawable.ic_globe, trailing = {
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    Chip("বাংলা", lang == "bn", { g.prefs.setLang("bn") }); Chip("English", lang == "en", { g.prefs.setLang("en") })
                }
            })
            ListRow(t("Look", "দেখতে"), icon = R.drawable.ic_moon, trailing = {})
            Row(Modifier.padding(horizontal = Ds.s4, vertical = Ds.s2), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                Chip(t("Phone setting", "ফোনের মতো"), theme == ThemeMode.System, { g.prefs.setTheme(ThemeMode.System) })
                Chip(t("Light", "হালকা"), theme == ThemeMode.Light, { g.prefs.setTheme(ThemeMode.Light) })
                Chip(t("Dark", "গাঢ়"), theme == ThemeMode.Dark, { g.prefs.setTheme(ThemeMode.Dark) })
            }
        }
        Gap(Ds.s6)
        Btn(t("Sign out", "সাইন আউট"), { out { g.session.signOut() } }, kind = BtnKind.Danger, icon = R.drawable.ic_log_out, busy = out.busy)
    }
}

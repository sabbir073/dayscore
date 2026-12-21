package app.dayscore.feature.shell

import kotlinx.coroutines.launch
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
    val asked by app.dayscore.nav.TabRequest.next.collectAsState()
    androidx.compose.runtime.LaunchedEffect(asked) { asked?.let { tab = it; app.dayscore.nav.TabRequest.next.value = null } }
    AskNotificationsOnce()
    var adding by rememberSaveable { mutableStateOf(false) }
    var refresh by remember { mutableIntStateOf(0) }
    val current = Tab.entries[tab]
    // Back from another tab goes to Home first; only Home leaves the app.
    androidx.activity.compose.BackHandler(enabled = current != Tab.Home) { tab = Tab.Home.ordinal }
    Column(Modifier.fillMaxSize().background(Theme.c.page)) {
        Box(Modifier.weight(1f).fillMaxWidth().statusBarsPadding()) {
            when (current) {
                Tab.Home -> HomeScreen(refresh)
                Tab.Plan -> app.dayscore.feature.plan.PlanTab()
                Tab.Companion -> app.dayscore.feature.companion.CompanionTab()
                Tab.Report -> app.dayscore.feature.report.ReportTab()
                Tab.Profile -> app.dayscore.feature.profile.ProfileTab()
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
    // Five labels share one line, so they stop growing before they get cut.
    val d = androidx.compose.ui.platform.LocalDensity.current
    androidx.compose.runtime.CompositionLocalProvider(androidx.compose.ui.platform.LocalDensity provides androidx.compose.ui.unit.Density(d.density, d.fontScale.coerceAtMost(1.05f))) {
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
}

@Composable
private fun Placeholder(tab: Tab) =
    Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
        StateView(tab.label(), t("This page arrives in the next build.", "এই পাতাটি পরের বিল্ডে আসছে।"), icon = tab.icon)
    }

/** Android 13+: people who signed in before (and skipped the first-run questions) are asked once for notifications. */
@Composable
private fun AskNotificationsOnce() {
    if (android.os.Build.VERSION.SDK_INT < 33) return
    val ctx = androidx.compose.ui.platform.LocalContext.current
    val g = app.dayscore.LocalGraph.current
    val launcher = androidx.activity.compose.rememberLauncherForActivityResult(androidx.activity.result.contract.ActivityResultContracts.RequestPermission()) { ok ->
        if (ok) g.appScope.launch { app.dayscore.core.notify.Reminders.sync(g, force = true) }
    }
    androidx.compose.runtime.LaunchedEffect(Unit) {
        val sp = ctx.getSharedPreferences("prefs", android.content.Context.MODE_PRIVATE)
        val granted = androidx.core.content.ContextCompat.checkSelfPermission(ctx, android.Manifest.permission.POST_NOTIFICATIONS) == android.content.pm.PackageManager.PERMISSION_GRANTED
        if (!granted && !sp.getBoolean("asked.notify", false)) { sp.edit().putBoolean("asked.notify", true).apply(); launcher.launch(android.Manifest.permission.POST_NOTIFICATIONS) }
    }
}


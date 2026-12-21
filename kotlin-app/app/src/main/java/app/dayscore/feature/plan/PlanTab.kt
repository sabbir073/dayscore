package app.dayscore.feature.plan

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.unit.dp
import app.dayscore.LocalGraph
import app.dayscore.R
import app.dayscore.core.net.bool
import app.dayscore.core.net.get
import app.dayscore.core.net.loc
import app.dayscore.core.net.objs
import app.dayscore.core.net.str
import app.dayscore.core.util.clock
import app.dayscore.feature.home.isDone
import app.dayscore.nav.Area
import app.dayscore.nav.FaithSpace
import app.dayscore.nav.LocalNav
import app.dayscore.nav.ManageTasks
import app.dayscore.nav.TaskDetail
import app.dayscore.ui.components.Card
import app.dayscore.ui.components.Gap
import app.dayscore.ui.components.HGap
import app.dayscore.ui.components.Ic
import app.dayscore.ui.components.SectionTitle
import app.dayscore.ui.components.Tile
import app.dayscore.ui.components.TileGrid
import app.dayscore.ui.components.Tx
import app.dayscore.ui.components.rememberGet
import app.dayscore.ui.theme.Ds
import app.dayscore.ui.theme.LocalLang
import app.dayscore.ui.theme.Theme
import app.dayscore.ui.theme.t
import kotlinx.serialization.json.JsonObject

/** The life areas, each one hub. `area` is the server's life-area code used by "Features I use". */
enum class Areas(val area: String?, val icon: Int, val en: String, val bn: String, val subEn: String, val subBn: String) {
    Fitness("FITNESS", R.drawable.ic_dumbbell, "Fitness", "ফিটনেস", "Programs, gym, steps", "প্রোগ্রাম, জিম, হাঁটা"),
    Food("FOOD", R.drawable.ic_utensils, "Food", "খাবার", "Meals, water, diet", "খাবার, পানি, ডায়েট"),
    Health("HEALTH", R.drawable.ic_heart, "Health", "স্বাস্থ্য", "Medicines, visits, readings", "ওষুধ, ডাক্তার, রিডিং"),
    Money("MONEY", R.drawable.ic_wallet, "Money", "টাকা", "Spending, bills, savings", "খরচ, বিল, সঞ্চয়"),
    Mind("MIND", R.drawable.ic_smile, "Mind & focus", "মন ও মনোযোগ", "Mood, focus, sleep", "মন, মনোযোগ, ঘুম"),
    Lists(null, R.drawable.ic_list_checks, "Lists", "তালিকা", "To-do, notes, reminders", "করণীয়, নোট, রিমাইন্ডার"),
    Family("PEOPLE", R.drawable.ic_users, "Family", "পরিবার", "Chores, bazar, children", "ঘরের কাজ, বাজার, সন্তান"),
    Trips(null, R.drawable.ic_plane, "Trips", "ভ্রমণ", "Plans and memories", "পরিকল্পনা ও স্মৃতি"),
}

/** Figma K1.02: the Plan tab. Today's routine as a timeline, then one tile per life area. */
@Composable
fun PlanTab() {
    val nav = LocalNav.current
    val g = LocalGraph.current
    val lang = LocalLang.current
    val c = Theme.c
    val home = rememberGet("/home")
    val areas = rememberGet("/areas")
    val off = areas.data?.get("areas").objs.filter { it.bool("on") == false }.mapNotNull { it.str("code") }.toSet()
    val follows = home.data?.get("faith").bool("follow") == true
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = Ds.s4)) {
        Gap(Ds.s3)
        Tx(t("Plan", "প্ল্যান"), Theme.type.h1)
        Tx(t("Your routine and every part of your life, in one place.", "আপনার রুটিন আর জীবনের সব কিছু, এক জায়গায়।"), Theme.type.small, color = c.text2)
        SectionTitle(t("My routine today", "আজকের রুটিন"), t("Manage", "সাজান")) { nav.navigate(ManageTasks) }
        val tasks = listOf("MORNING", "AFTERNOON", "EVENING").flatMap { home.data?.get("groups")?.get(it).objs }
            .filter { it.str("category") != "FAITH" && it.bool("hidden") != true }
            .sortedBy { it.str("time") ?: "99" }
        var all by rememberSaveable { mutableStateOf(false) }
        if (tasks.isEmpty()) Card { Tx(t("No tasks for today yet. Add one with +.", "আজ এখনো কোনো কাজ নেই। + চেপে যোগ করুন।"), Theme.type.body, color = c.text2) }
        else Card(padding = PaddingValues(vertical = 8.dp)) {
            val shown = if (all) tasks else tasks.take(6)
            shown.forEachIndexed { i, task -> TimelineRow(task, lang, last = i == shown.lastIndex) { nav.navigate(TaskDetail(task.str("id") ?: "")) } }
        }
        if (tasks.size > 6) androidx.compose.material3.TextButton({ all = !all }) { Tx(if (all) t("Show less", "কম দেখুন") else t("Show the whole day", "পুরো দিন দেখুন"), Theme.type.caption, color = c.brand) }
        SectionTitle(t("Life areas", "জীবনের দিক"))
        val tiles = Areas.entries.filter { it.area == null || it.area !in off }.map { a ->
            @Composable { m: Modifier -> Tile(a.icon, t(a.en, a.bn), t(a.subEn, a.subBn), tint(a), m) { nav.navigate(Area(a.name)) } }
        } + if (follows) listOf(@Composable { m: Modifier -> Tile(app.dayscore.feature.faith.faithIcon(g.session.current), t("Faith", "ধর্ম পালন"), t("Your routines", "আপনার রুটিন"), c.surface2, m) { nav.navigate(FaithSpace) } }) else emptyList()
        TileGrid(tiles)
        Gap(96.dp)
    }
}

@Composable
private fun tint(a: Areas) = when (a) {
    Areas.Fitness, Areas.Mind -> Theme.c.brandSoft
    Areas.Food, Areas.Trips -> Theme.c.mintSoft
    Areas.Health, Areas.Money -> Theme.c.accentSoft
    else -> Theme.c.surface2
}

@Composable
private fun TimelineRow(task: JsonObject, lang: String, last: Boolean, onClick: () -> Unit) {
    val c = Theme.c
    val done = task.isDone()
    Row(Modifier.fillMaxWidth().clickable(onClick = onClick).padding(horizontal = 16.dp), verticalAlignment = Alignment.Top) {
        Tx(task.str("time")?.let { clock(it, lang) } ?: "–", Theme.type.caption, Modifier.width(84.dp).padding(top = 10.dp), color = c.text2)
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            Gap(12.dp)
            Box(Modifier.size(12.dp).clip(CircleShape).background(if (done) c.brand else c.border))
            if (!last) Box(Modifier.width(2.dp).height(36.dp).background(c.border))
        }
        HGap(12.dp)
        Column(Modifier.weight(1f).padding(vertical = 8.dp)) {
            Tx(task["title"].loc(lang), Theme.type.body, color = if (done) c.text2 else c.text, maxLines = 1)
        }
        if (done) Ic(R.drawable.ic_check, Modifier.padding(top = 10.dp), tint = c.brand, size = 16.dp)
    }
}

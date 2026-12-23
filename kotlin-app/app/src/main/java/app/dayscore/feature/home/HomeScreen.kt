package app.dayscore.feature.home

import androidx.annotation.DrawableRes
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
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
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.dp
import app.dayscore.LocalGraph
import app.dayscore.R
import app.dayscore.core.net.arr
import app.dayscore.core.net.body
import app.dayscore.core.net.bool
import app.dayscore.core.net.get
import app.dayscore.core.net.int
import app.dayscore.core.net.loc
import app.dayscore.core.net.objs
import app.dayscore.core.net.str
import app.dayscore.core.util.clock
import app.dayscore.core.util.longDate
import app.dayscore.feature.faith.PRAYER_KEYS
import app.dayscore.feature.faith.prayerNames
import app.dayscore.feature.faith.prayerTimesFor
import app.dayscore.nav.FaithOptIn
import app.dayscore.nav.FaithSpace
import app.dayscore.nav.LocalNav
import app.dayscore.nav.ManageTasks
import app.dayscore.nav.Notifications
import app.dayscore.nav.Search
import app.dayscore.nav.openLink
import app.dayscore.nav.TaskDetail
import app.dayscore.ui.components.Btn
import app.dayscore.ui.components.BtnKind
import app.dayscore.ui.components.Card
import app.dayscore.ui.components.Fill
import app.dayscore.ui.components.Gap
import app.dayscore.ui.components.HGap
import app.dayscore.ui.components.Ic
import app.dayscore.ui.components.IconBtn
import app.dayscore.ui.components.LoadView
import app.dayscore.ui.components.Tx
import app.dayscore.ui.components.rememberGet
import app.dayscore.ui.theme.Ds
import app.dayscore.ui.theme.LocalLang
import app.dayscore.ui.theme.Theme
import app.dayscore.ui.theme.num
import app.dayscore.ui.theme.t
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject

/** Ticks made on this phone before the server answers, so a tap shows at once (and works offline). */
class Ticks { val map = mutableStateMapOf<String, Boolean>() }

fun JsonObject.isDone() = str("status") == "DONE" || str("status") == "DONE_LATE"

/** Figma K1.01: the same Home for everyone. Faith is only a card, for people who follow it. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun HomeScreen(refresh: Int = 0) {
    val home = rememberGet("/home")
    androidx.compose.runtime.LaunchedEffect(refresh) { if (refresh > 0) home.reload() }
    PullToRefreshBox(isRefreshing = home.loading && home.data != null, onRefresh = home::reload, modifier = Modifier.fillMaxSize()) {
        LoadView(home) { d -> HomeBody(d, home::reload) }
    }
}

@Composable
private fun HomeBody(d: JsonElement, reload: () -> Unit) {
    val g = LocalGraph.current
    val nav = LocalNav.current
    val lang = LocalLang.current
    val c = Theme.c
    val ticks = remember { Ticks() }
    val scope = rememberCoroutineScope()
    val all = listOf("MORNING", "AFTERNOON", "EVENING").flatMap { d["groups"][it].objs }.filter { it.bool("hidden") != true }
    val faithTasks = all.filter { it.str("category") == "FAITH" }
    val tasks = all.filter { it.str("category") != "FAITH" }
    fun done(task: JsonObject) = ticks.map[task.str("id")] ?: task.isDone()
    fun tick(task: JsonObject, on: Boolean) {
        val id = task.str("id") ?: return
        ticks.map[id] = on
        scope.launch {
            runCatching { g.api.sendOrQueue("POST", "/tasks/$id/log", body("status" to if (on) "DONE" else "PENDING", "date" to d.str("date"))) }
                .onSuccess { if (it != null) reload() }
                .onFailure { ticks.map.remove(id) }
        }
    }
    // The score follows local ticks too, so a tap moves the number at once.
    val counted = all.filter { it.str("status") in listOf("PENDING", "DONE", "DONE_LATE") }
    val totalW = counted.sumOf { it.int("weight") ?: 1 }
    val score = if (ticks.map.isEmpty()) d.int("score") ?: 0 else if (totalW == 0) 0 else counted.filter { done(it) }.sumOf { it.int("weight") ?: 1 } * 100 / totalW
    val follow = d["faith"].bool("follow") == true
    val female = g.session.current?.get("profile")?.get("settings").str("gender")?.uppercase() == "FEMALE"
    var faithClosed by rememberSaveable { mutableStateOf(g.prefs.flag(g.session.own("faithInviteClosed"))) }

    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = Ds.s4).padding(bottom = 96.dp)) {
        // Header
        Row(Modifier.fillMaxWidth().padding(top = Ds.s3), verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Tx(longDate(d.str("date"), lang), Theme.type.caption, color = c.text2)
                val hello = when (d.str("partOfDay")) { "MORNING" -> t("Good morning", "শুভ সকাল"); "AFTERNOON" -> t("Good afternoon", "শুভ দুপুর"); "EVENING" -> t("Good evening", "শুভ সন্ধ্যা"); else -> t("Good night", "শুভ রাত্রি") }
                Tx("$hello, ${d.str("name") ?: ""}", Theme.type.h1, maxLines = 2)
            }
            IconBtn(R.drawable.ic_search, { nav.navigate(Search) }, t("Search", "খুঁজুন"), bg = c.surface)
            Box {
                IconBtn(R.drawable.ic_bell, { nav.navigate(Notifications) }, t("Notifications", "নোটিফিকেশন"), bg = c.surface)
                if ((d.int("unread") ?: 0) > 0) Box(Modifier.align(Alignment.TopEnd).padding(10.dp).size(9.dp).clip(CircleShape).background(c.accent))
            }
        }
        Gap(Ds.s4)
        ScoreCard(d, score, female)
        Gap(Ds.s3)
        NowCard(d, tasks, ::done, ::tick)
        val easy by g.prefs.easyHome.collectAsState()
        if (!easy) { Gap(Ds.s5); MoodRow(d, female) }
        Gap(Ds.s5)
        TaskList(tasks, ::done, ::tick)
        if (follow) { Gap(Ds.s4); FaithCard(faithTasks, ::done, ::tick) { nav.navigate(FaithSpace) } }
        else if (!faithClosed && !easy) { Gap(Ds.s4); FaithInvite(open = { nav.navigate(FaithOptIn) }, close = { faithClosed = true; g.prefs.setFlag(g.session.own("faithInviteClosed")) }) }
        if (!easy) { Gap(Ds.s5); AtAGlance(d, reload) }
    }
}

@Composable
private fun ScoreCard(d: JsonElement, score: Int, female: Boolean) {
    val c = Theme.c
    val lang = LocalLang.current
    // An untouched today must not pull the average down every morning.
    val week = d["week"].objs.filterNot { it.bool("today") == true && it.int("score") == 0 }.mapNotNull { it.int("score") }
    val weekAvg = d.int("avg7") ?: if (week.isEmpty()) null else kotlin.math.round(week.average()).toInt()
    Card(radius = Ds.rXl) {
        Row {
            Column(Modifier.weight(1f)) {
                Box(Modifier.clip(CircleShape).background(c.brandSoft).padding(horizontal = 10.dp, vertical = 4.dp)) { Tx(t("Today's score", "আজকের স্কোর"), Theme.type.caption, color = c.brand) }
                Row(verticalAlignment = Alignment.Bottom) {
                    Tx(num(score), Theme.type.display.copy(fontSize = Theme.type.display.fontSize * 1.6f, lineHeight = Theme.type.display.lineHeight * 1.5f))
                    Tx("/" + num(100), Theme.type.title, Modifier.padding(bottom = 14.dp), color = c.text2)
                }
                // Nothing done yet: invite one small step instead of praise for the day.
                val body = if (score == 0) t("Start with one small task. Every tick adds to your score.", "একটি ছোট কাজ দিয়ে শুরু করুন। প্রতিটি টিকে স্কোর বাড়বে।") else d["companion"]["body"].loc(lang)
                body.takeIf { it.isNotBlank() }?.let { Tx(it, Theme.type.small, color = c.text2, maxLines = 3) }
            }
            val pic = when { score == 0 -> if (female) R.drawable.char_general_f_wave else R.drawable.char_general_m_wave; score < 50 -> if (female) R.drawable.char_general_f_calm else R.drawable.char_general_m_calm; else -> if (female) R.drawable.char_general_f_joy else R.drawable.char_general_m_joy }
            Image(painterResource(pic), null, Modifier.size(110.dp, 150.dp))
        }
        Gap(Ds.s3)
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Pill(R.drawable.ic_flame, t("${d.int("streak") ?: 0}-day streak", "${num(d.int("streak") ?: 0)} দিনের ধারা"), c.accentSoft, c.accentStrong)
            if (weekAvg != null) Pill(R.drawable.ic_clock, t("7 days $weekAvg%", "৭ দিনে ${num(weekAvg)}%"), c.surface2, c.text2)
        }
    }
}

@Composable
fun Pill(@DrawableRes icon: Int, text: String, bg: Color, fg: Color) =
    Row(Modifier.clip(CircleShape).background(bg).padding(horizontal = 10.dp, vertical = 6.dp), verticalAlignment = Alignment.CenterVertically) {
        Ic(icon, tint = fg, size = 14.dp); HGap(4.dp); Tx(text, Theme.type.caption, color = fg)
    }

/** "এখন যা করার": the next thing, with start and later. */
@Composable
private fun NowCard(d: JsonElement, tasks: List<JsonObject>, done: (JsonObject) -> Boolean, tick: (JsonObject, Boolean) -> Unit) {
    val lang = LocalLang.current
    var skipped by rememberSaveable { mutableStateOf(setOf<String>()) }
    val serverNext = (d["nextUp"] as? JsonObject)?.str("id")
    val pending = tasks.filter { !done(it) && it.str("id") !in skipped }
    val next = pending.firstOrNull { it.str("id") == serverNext } ?: pending.firstOrNull() ?: return
    val ink = Color.White
    Card(color = Theme.c.inverse.takeIf { !Theme.c.dark } ?: Theme.c.surface2, radius = Ds.rXl) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.size(44.dp).clip(RoundedCornerShape(Ds.rMd)).background(Theme.c.brand), contentAlignment = Alignment.Center) { Ic(R.drawable.ic_footprints, tint = ink) }
            HGap(Ds.s3)
            Column(Modifier.weight(1f)) {
                Tx(t("Now", "এখন যা করার"), Theme.type.caption, color = ink.copy(alpha = .7f))
                Tx(next.get("title").loc(lang), Theme.type.title, color = ink, maxLines = 2)
                next.str("time")?.let { Tx(clock(it, lang), Theme.type.caption, color = ink.copy(alpha = .7f)) }
            }
        }
        Gap(Ds.s3)
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            Btn(t("Done", "করেছি"), { tick(next, true) }, Modifier.weight(1f), icon = R.drawable.ic_check)
            Btn(t("Later", "পরে করব"), { skipped = skipped + (next.str("id") ?: "") }, Modifier.weight(1f), kind = BtnKind.OnBrand)
        }
    }
}

internal data class Mood(val v: Int, val en: String, val bn: String, val m: Int, val f: Int)
internal val MOODS = listOf(
    Mood(5, "Happy", "আনন্দ", R.drawable.char_general_m_joy, R.drawable.char_general_f_joy),
    Mood(4, "Calm", "শান্ত", R.drawable.char_general_m_calm, R.drawable.char_general_f_calm),
    Mood(2, "Worried", "চিন্তিত", R.drawable.char_general_m_worried, R.drawable.char_general_f_worried),
    Mood(1, "Sad", "মন খারাপ", R.drawable.char_general_m_sad, R.drawable.char_general_f_sad),
)

/** "আজ মন কেমন?": one tap saves today's mood. */
@Composable
private fun MoodRow(d: JsonElement, female: Boolean) {
    val g = LocalGraph.current
    val c = Theme.c
    val scope = rememberCoroutineScope()
    var picked by rememberSaveable { mutableStateOf(d.int("mood")) }
    Tx(t("How are you today?", "আজ মন কেমন?"), Theme.type.h2)
    Tx(t("Tap one. Your companion will answer to it.", "একটিতে চাপুন, সঙ্গী সেভাবে কথা বলবে।"), Theme.type.small, color = c.text2)
    Gap(Ds.s3)
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        MOODS.forEach { m ->
            val on = picked == m.v || (picked == 3 && m.v == 4)
            Column(
                Modifier.weight(1f).clip(RoundedCornerShape(40.dp)).background(if (on) c.brand else c.surface)
                    .clickable(role = Role.RadioButton) {
                        picked = m.v
                        scope.launch { runCatching { g.api.sendOrQueue("POST", "/r/moods", body("date" to d.str("date"), "mood" to m.v)) } }
                    }.padding(vertical = 10.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                Image(painterResource(if (female) m.f else m.m), null, Modifier.size(56.dp, 76.dp))
                Tx(t(m.en, m.bn), Theme.type.caption, color = if (on) c.onBrand else c.text)
            }
        }
    }
}

/** Today's everyday tasks (faith tasks are not here). */
@Composable
private fun TaskList(tasks: List<JsonObject>, done: (JsonObject) -> Boolean, tick: (JsonObject, Boolean) -> Unit) {
    val nav = LocalNav.current
    val c = Theme.c
    var all by rememberSaveable { mutableStateOf(false) }
    Row(verticalAlignment = Alignment.CenterVertically) {
        Tx(t("Today's tasks", "আজকের কাজ"), Theme.type.h2, Modifier.weight(1f))
        Tx(t("${tasks.count(done)}/${tasks.size} done", "${num(tasks.count(done))}/${num(tasks.size)} শেষ"), Theme.type.caption, color = c.text2)
    }
    Gap(Ds.s3)
    if (tasks.isEmpty()) {
        Card { Tx(t("No tasks yet. Add your first one with +.", "এখনো কোনো কাজ নেই। + চেপে প্রথম কাজ যোগ করুন।"), Theme.type.body, color = c.text2) }
        return
    }
    Card(padding = PaddingValues(vertical = 6.dp)) {
        val shown = if (all) tasks else tasks.take(5)
        shown.forEach { task -> TaskRow(task, done(task), { tick(task, it) }) { nav.navigate(TaskDetail(task.str("id") ?: "")) } }
        Row(Modifier.fillMaxWidth().padding(top = 4.dp), horizontalArrangement = Arrangement.Center) {
            if (tasks.size > 5) Tx(if (all) t("Show less", "কম দেখুন") else t("See all tasks", "সব কাজ দেখুন"), Theme.type.caption, Modifier.clip(CircleShape).clickable { all = !all }.padding(12.dp), color = c.brand)
            Tx(t("Manage", "সাজান"), Theme.type.caption, Modifier.clip(CircleShape).clickable { nav.navigate(ManageTasks) }.padding(12.dp), color = c.brand)
        }
    }
}

/** Figma TaskRow: round check, title, time. */
@Composable
fun TaskRow(task: JsonObject, done: Boolean, onTick: (Boolean) -> Unit, onOpen: () -> Unit) {
    val c = Theme.c
    val lang = LocalLang.current
    val title = task.get("title").loc(lang)
    Row(Modifier.fillMaxWidth().clickable(onClick = onOpen).padding(horizontal = 14.dp, vertical = 10.dp), verticalAlignment = Alignment.CenterVertically) {
        Box(
            Modifier.size(28.dp).clip(CircleShape).background(if (done) c.brand else Color.Transparent).border(2.dp, if (done) c.brand else c.text3, CircleShape)
                .clickable(role = Role.Checkbox, onClickLabel = title) { onTick(!done) }.semantics { contentDescription = title },
            contentAlignment = Alignment.Center,
        ) { if (done) Ic(R.drawable.ic_check, tint = c.onBrand, size = 16.dp) }
        HGap(12.dp)
        Tx(title, Theme.type.body.copy(textDecoration = if (done) TextDecoration.LineThrough else null), Modifier.weight(1f), color = if (done) c.text2 else c.text, maxLines = 2)
        task.str("time")?.let { Tx(clock(it, lang), Theme.type.caption, color = c.text2) }
    }
}

/** "ধর্ম পালন": only for people who follow faith; ticks here count in the score. */
@Composable
private fun FaithCard(tasks: List<JsonObject>, done: (JsonObject) -> Boolean, tick: (JsonObject, Boolean) -> Unit, open: () -> Unit) {
    val c = Theme.c
    val lang = LocalLang.current
    // Prayers show their short name and today's time; other routines show their own time.
    val times = prayerTimesFor(rememberGet("/faith/today").data, LocalGraph.current.session.current?.get("profile")?.get("settings"))
    val names = prayerNames()
    Card(onClick = open) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.size(40.dp).clip(RoundedCornerShape(Ds.rSm)).background(c.brand), contentAlignment = Alignment.Center) { Ic(app.dayscore.feature.faith.faithIcon(LocalGraph.current.session.current), tint = c.onBrand, size = 20.dp) }
            HGap(Ds.s3)
            Column(Modifier.weight(1f)) {
                Tx(t("Faith", "ধর্ম পালন"), Theme.type.title)
                Tx(t("${tasks.count(done)} of ${tasks.size} done · counts in your score", "${num(tasks.size)}টির ${num(tasks.count(done))}টি · স্কোরে যোগ হয়"), Theme.type.caption, color = c.text2)
            }
            Ic(R.drawable.ic_chevron_right, tint = c.text3)
        }
        if (tasks.isNotEmpty()) {
            Gap(Ds.s3)
            Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                tasks.forEach { task ->
                    val on = done(task)
                    val p = PRAYER_KEYS.indexOfFirst { task["title"].str("en")?.lowercase()?.startsWith(it.lowercase()) == true }
                    val at = if (p >= 0) times?.getOrNull(p)?.let { "%02d:%02d".format(it.hour, it.minute) } else task.str("time")
                    Column(
                        Modifier.widthIn(min = 72.dp, max = 132.dp).clip(RoundedCornerShape(Ds.rMd)).background(if (on) c.brandSoft else c.surface2)
                            .clickable(role = Role.Checkbox) { tick(task, !on) }.padding(vertical = 8.dp, horizontal = 10.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                    ) {
                        Tx(if (p >= 0) names[p] else task.get("title").loc(lang), Theme.type.caption, color = if (on) c.brand else c.text, maxLines = 1)
                        if (on) Ic(R.drawable.ic_check, tint = c.brand, size = 16.dp) else Tx(clock(at, lang).ifBlank { "–" }, Theme.type.caption, color = c.text2)
                    }
                }
            }
        }
    }
}

/** For people who don't follow faith: one quiet line they can open or close for good. */
@Composable
private fun FaithInvite(open: () -> Unit, close: () -> Unit) {
    val c = Theme.c
    Card(color = c.surface2, padding = PaddingValues(start = 16.dp, top = 6.dp, bottom = 6.dp, end = 4.dp), onClick = open) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Ic(R.drawable.ic_sparkles, tint = c.text2, size = 18.dp)
            HGap(Ds.s3)
            Column(Modifier.weight(1f)) {
                Tx(t("Religious routines (optional)", "ধর্মীয় রুটিন (ঐচ্ছিক)"), Theme.type.body)
                Tx(t("Turn on if you want them in your day", "চাইলে আপনার দিনে যোগ করুন"), Theme.type.caption, color = c.text2)
            }
            IconBtn(R.drawable.ic_x, close, t("Close", "বন্ধ"), tint = c.text3)
        }
    }
}

/** "এক নজরে": water (tap to add a glass), medicine and money. */
@Composable
private fun AtAGlance(d: JsonElement, reload: () -> Unit) {
    val g = LocalGraph.current
    val nav = LocalNav.current
    val c = Theme.c
    val lang = LocalLang.current
    val scope = rememberCoroutineScope()
    var glasses by rememberSaveable { mutableStateOf(d["water"].int("glasses") ?: 0) }
    val goal = d["water"].int("goal") ?: 8
    val money = d["tiles"].objs.firstOrNull { it.str("key") == "MONEY" }
    Tx(t("At a glance", "এক নজরে"), Theme.type.h2)
    Gap(Ds.s3)
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        Glance(R.drawable.ic_droplet, t("Water", "পানি"), t("$glasses/$goal glasses", "${num(glasses)}/${num(goal)} গ্লাস"), c.mintSoft, Modifier.weight(1f), t("Add a glass", "এক গ্লাস যোগ")) {
            glasses += 1
            scope.launch { runCatching { g.api.sendOrQueue("PUT", "/water", body("glasses" to glasses)) } }
        }
        Glance(R.drawable.ic_pill, t("Medicine", "ওষুধ"), t("Open", "দেখুন"), c.accentSoft, Modifier.weight(1f)) { openLink(nav, "/health/medicines") }
        Glance(R.drawable.ic_wallet, t("Money", "টাকা"), money?.get("sub").loc(lang) ?: "", c.brandSoft, Modifier.weight(1f)) { openLink(nav, money?.str("route") ?: "/finance") }
    }
}

@Composable
private fun Glance(@DrawableRes icon: Int, label: String, value: String, bg: Color, modifier: Modifier, action: String? = null, onClick: () -> Unit) =
    Card(modifier.height(112.dp), color = bg, padding = PaddingValues(14.dp), onClick = onClick) {
        Ic(icon, size = 20.dp)
        Fill2()
        Tx(label, Theme.type.caption, color = Theme.c.text2)
        Tx(value, Theme.type.title, maxLines = 1)
        if (action != null) Tx("+ $action", Theme.type.caption, color = Theme.c.brand, maxLines = 1)
    }

@Composable private fun androidx.compose.foundation.layout.ColumnScope.Fill2() = androidx.compose.foundation.layout.Spacer(Modifier.weight(1f))


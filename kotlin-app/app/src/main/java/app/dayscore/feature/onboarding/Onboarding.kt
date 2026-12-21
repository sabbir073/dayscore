package app.dayscore.feature.onboarding

import android.Manifest
import android.os.Build
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import app.dayscore.LocalGraph
import app.dayscore.R
import app.dayscore.core.net.body
import app.dayscore.core.net.get
import app.dayscore.core.net.loc
import app.dayscore.core.net.objs
import app.dayscore.core.net.str
import app.dayscore.core.util.clock
import app.dayscore.ui.components.Btn
import app.dayscore.ui.components.BtnKind
import app.dayscore.ui.components.Card
import app.dayscore.ui.components.Chip
import app.dayscore.ui.components.Field
import app.dayscore.ui.components.Gap
import app.dayscore.ui.components.HGap
import app.dayscore.ui.components.Ic
import app.dayscore.ui.components.IconBtn
import app.dayscore.ui.components.ListRow
import app.dayscore.ui.components.LoadView
import app.dayscore.ui.components.SelectCard
import app.dayscore.ui.components.TimePick
import app.dayscore.ui.components.Tx
import app.dayscore.ui.components.rememberAction
import app.dayscore.ui.components.rememberGet
import app.dayscore.ui.theme.Ds
import app.dayscore.ui.theme.LocalLang
import app.dayscore.ui.theme.Theme
import app.dayscore.ui.theme.num
import app.dayscore.ui.theme.t
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

private const val STEPS = 6
private val NO_FAITH = setOf("NONE", "OTHER", "GENERAL")

/**
 * First run, six short steps: language and name, about you, faith (default "not now"),
 * your day, starter tasks, reminders. Everything can be changed later in Profile.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun OnboardingFlow() {
    val g = LocalGraph.current
    val c = Theme.c
    val me = g.session.current
    val lang by g.prefs.lang.collectAsState()
    var step by rememberSaveable { mutableIntStateOf(0) }
    var nick by rememberSaveable { mutableStateOf(me.str("nickname") ?: me.str("name")?.substringBefore(' ') ?: "") }
    var gender by rememberSaveable { mutableStateOf<String?>(null) }
    var job by rememberSaveable { mutableStateOf<String?>(null) }
    var follow by rememberSaveable { mutableStateOf(false) }
    var religion by rememberSaveable { mutableStateOf<String?>(null) }
    var wake by rememberSaveable { mutableStateOf("06:30") }
    var sleep by rememberSaveable { mutableStateOf("23:00") }
    var picked by rememberSaveable { mutableStateOf<Set<String>?>(null) }
    val cfg = rememberGet("/config")
    val act = rememberAction()
    val rel = if (follow) religion else null

    fun finish() = act {
        // Settings go first: once onboarding is done this screen closes and takes any unfinished work with it.
        val settings = buildMap<String, kotlinx.serialization.json.JsonElement> {
            put("followFaith", JsonPrimitive(follow))
            gender?.let { put("gender", JsonPrimitive(it)) }
        }
        g.session.saveSettings(*settings.toList().toTypedArray())
        val m = g.api.post("/me/onboarding", body(
            "nickname" to nick.trim().ifBlank { null }, "locale" to lang, "religionCode" to (rel ?: "GENERAL"), "professionCode" to job,
            "wakeTime" to wake, "sleepTime" to sleep, "templateIds" to (picked ?: emptySet()).toList(),
        ))
        g.session.onboarded(m as JsonObject)
    }

    BackHandler(enabled = step > 0) { step-- }
    Column(Modifier.fillMaxSize().background(c.page).safeDrawingPadding().imePadding()) {
        // Top: back and the step dots.
        Row(Modifier.fillMaxWidth().height(56.dp).padding(horizontal = Ds.s2), verticalAlignment = Alignment.CenterVertically) {
            if (step > 0) IconBtn(R.drawable.ic_arrow_left, { step-- }, t("Back", "পেছনে")) else HGap(48.dp)
            Row(Modifier.weight(1f), horizontalArrangement = Arrangement.Center) {
                repeat(STEPS) { i -> Box(Modifier.padding(3.dp).size(if (i == step) 22.dp else 8.dp, 8.dp).clip(CircleShape).background(if (i <= step) c.brand else c.border)) }
            }
            HGap(48.dp)
        }
        AnimatedContent(step, Modifier.weight(1f), transitionSpec = { fadeIn() togetherWith fadeOut() }, label = "step") { s ->
            Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = Ds.s5)) {
                Gap(Ds.s3)
                when (s) {
                    0 -> {
                        Tx(t("Welcome to DayScore", "ডে-স্কোরে স্বাগতম"), Theme.type.h1)
                        Gap(Ds.s2)
                        Tx(t("A few quick questions to set up your day. It takes a minute.", "আপনার দিন সাজাতে কয়েকটি ছোট প্রশ্ন। এক মিনিট লাগবে।"), Theme.type.body, color = c.text2)
                        Gap(Ds.s5)
                        Tx(t("Language", "ভাষা"), Theme.type.title); Gap(Ds.s3)
                        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                            SelectCard("বাংলা", null, lang == "bn", { g.prefs.setLang("bn") }, modifier = Modifier.weight(1f))
                            SelectCard("English", null, lang == "en", { g.prefs.setLang("en") }, modifier = Modifier.weight(1f))
                        }
                        Gap(Ds.s5)
                        Field(nick, { nick = it.take(30) }, t("What should we call you?", "আপনাকে কী নামে ডাকব?"))
                    }
                    1 -> {
                        Tx(t("About you", "আপনার সম্পর্কে"), Theme.type.h1)
                        Gap(Ds.s2)
                        Tx(t("This picks your companion's look and fitting tasks. You can skip it.", "এতে সঙ্গীর চেহারা আর মানানসই কাজ ঠিক হয়। চাইলে বাদ দিতে পারেন।"), Theme.type.body, color = c.text2)
                        Gap(Ds.s5)
                        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                            Person(R.drawable.char_general_m_wave, t("Man", "পুরুষ"), gender == "MALE", Modifier.weight(1f)) { gender = "MALE" }
                            Person(R.drawable.char_general_f_wave, t("Woman", "নারী"), gender == "FEMALE", Modifier.weight(1f)) { gender = "FEMALE" }
                        }
                        Gap(Ds.s5)
                        Tx(t("What do you do?", "আপনি কী করেন?"), Theme.type.title); Gap(Ds.s3)
                        LoadView(cfg) { d ->
                            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                d["professions"].objs.forEach { p -> Chip(p["name"].loc(lang), job == p.str("code"), { job = if (job == p.str("code")) null else p.str("code") }) }
                            }
                        }
                    }
                    2 -> {
                        Tx(t("Religious routines?", "ধর্মীয় রুটিন মানবেন?"), Theme.type.h1)
                        Gap(Ds.s2)
                        Tx(t("Only if you want. Followed routines get their own card on Home and count in your score.", "শুধু চাইলে। মানলে হোমে আলাদা কার্ডে থাকবে আর স্কোরে যোগ হবে।"), Theme.type.body, color = c.text2)
                        Gap(Ds.s5)
                        SelectCard(t("Not now", "এখন না"), t("No religious tasks in the app.", "অ্যাপে কোনো ধর্মীয় কাজ থাকবে না।"), !follow, { follow = false }, R.drawable.ic_circle)
                        Gap(10.dp)
                        SelectCard(t("Yes, I'll follow", "হ্যাঁ, মানব"), t("Add my religion's daily routines.", "আমার ধর্মের দৈনিক রুটিন যোগ করুন।"), follow, { follow = true }, R.drawable.ic_sparkles)
                        if (follow) {
                            Gap(Ds.s4)
                            LoadView(cfg) { d ->
                                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                    d["religions"].objs.filter { (it.str("code") ?: "") !in NO_FAITH }.forEach { r ->
                                        SelectCard(r["name"].loc(lang), null, religion == r.str("code"), { religion = r.str("code") })
                                    }
                                }
                            }
                        }
                    }
                    3 -> {
                        Tx(t("Your day", "আপনার দিন"), Theme.type.h1)
                        Gap(Ds.s2)
                        Tx(t("Tasks and reminders fit around these times.", "কাজ আর রিমাইন্ডার এই সময়ের সাথে মিলিয়ে বসবে।"), Theme.type.body, color = c.text2)
                        Gap(Ds.s5)
                        var which by rememberSaveable { mutableStateOf<String?>(null) }
                        Card(padding = PaddingValues(vertical = 4.dp)) {
                            ListRow(t("I wake up at", "ঘুম থেকে উঠি"), icon = R.drawable.ic_sunrise, onClick = { which = "wake" }, trailing = { Tx(clock(wake, lang), Theme.type.title, color = c.brand) })
                            ListRow(t("I go to sleep at", "ঘুমাতে যাই"), icon = R.drawable.ic_moon, onClick = { which = "sleep" }, trailing = { Tx(clock(sleep, lang), Theme.type.title, color = c.brand) })
                        }
                        which?.let { w -> TimePick(if (w == "wake") wake else sleep, { if (w == "wake") wake = it else sleep = it }) { which = null } }
                    }
                    4 -> Starter(rel, job, picked) { picked = it }
                    else -> Reminders()
                }
                Gap(Ds.s6)
            }
        }
        act.error?.let { Tx(it, Theme.type.small, Modifier.padding(horizontal = Ds.s5), color = c.danger) }
        Box(Modifier.padding(Ds.s4)) {
            val ok = when (step) { 2 -> !follow || religion != null; else -> true }
            if (step < STEPS - 1) Btn(t("Next", "পরের ধাপ"), { step++ }, enabled = ok)
            else Btn(t("Start my day", "আমার দিন শুরু করি"), { finish() }, busy = act.busy)
        }
    }
}

@Composable
private fun Person(icon: Int, label: String, on: Boolean, modifier: Modifier, onClick: () -> Unit) {
    val c = Theme.c
    Column(
        modifier.clip(androidx.compose.foundation.shape.RoundedCornerShape(Ds.rLg)).background(if (on) c.brandSoft else c.surface)
            .clickable(role = Role.RadioButton, onClick = onClick).padding(vertical = Ds.s3),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        androidx.compose.foundation.Image(painterResource(icon), null, Modifier.size(84.dp, 114.dp))
        Gap(6.dp)
        Tx(label, Theme.type.title, color = if (on) c.brand else c.text)
    }
}

/** Starter tasks that fit the person; the core ones (and the chosen faith's) are ticked already. */
@Composable
private fun Starter(religion: String?, job: String?, picked: Set<String>?, onChange: (Set<String>) -> Unit) {
    val lang = LocalLang.current
    val c = Theme.c
    val l = rememberGet("/onboarding/starter?" + listOfNotNull(religion?.let { "religion=$it" }, job?.let { "profession=$it" }).joinToString("&"))
    Tx(t("Pick a few to start", "শুরুতে কয়েকটি বেছে নিন"), Theme.type.h1)
    Gap(Ds.s2)
    Tx(t("We picked a few that suit you. Untick what you don't want; add more any time with +.", "আপনার জন্য কয়েকটি বেছে রেখেছি। যেটি চান না, টিক তুলে দিন। পরে + চেপে আরও যোগ করা যাবে।"), Theme.type.body, color = c.text2)
    Gap(Ds.s4)
    LoadView(l) { d ->
        // Without faith, no faith templates are offered at all.
        val all = d.objs.filter { religion != null || it.str("category") != "FAITH" }
        val sel = picked ?: all.filter { (it["preselected"] as? JsonPrimitive)?.content == "true" }.mapNotNull { it.str("id") }.toSet()
        LaunchedEffect(all.size) { if (picked == null) onChange(sel) }
        Tx(t("${sel.size} picked", "${num(sel.size)}টি বাছা হয়েছে"), Theme.type.caption, color = c.brand)
        Gap(Ds.s3)
        val (faith, rest) = all.partition { it.str("category") == "FAITH" }
        Group(rest, sel, onChange, lang)
        if (faith.isNotEmpty()) {
            Gap(Ds.s4); Tx(t("Faith", "ধর্ম পালন"), Theme.type.title); Gap(Ds.s3)
            Group(faith, sel, onChange, lang)
        }
    }
}

@Composable
private fun Group(items: List<JsonObject>, sel: Set<String>, onChange: (Set<String>) -> Unit, lang: String) {
    val c = Theme.c
    Card(padding = PaddingValues(vertical = 4.dp)) {
        items.forEach { tpl ->
            val id = tpl.str("id") ?: return@forEach
            val on = id in sel
            Row(Modifier.fillMaxWidth().clickable(role = Role.Checkbox) { onChange(if (on) sel - id else sel + id) }.padding(horizontal = 14.dp, vertical = 12.dp), verticalAlignment = Alignment.CenterVertically) {
                Tx(tpl["title"].loc(lang), Theme.type.body, Modifier.weight(1f))
                Box(Modifier.size(24.dp).clip(CircleShape).background(if (on) c.brand else c.surface2), contentAlignment = Alignment.Center) {
                    if (on) Ic(R.drawable.ic_check, tint = c.onBrand, size = 14.dp)
                }
            }
        }
    }
}

/** Android 13+ asks before an app may send notifications; reminders need them. */
@Composable
private fun Reminders() {
    val c = Theme.c
    var asked by rememberSaveable { mutableStateOf(false) }
    var granted by rememberSaveable { mutableStateOf(Build.VERSION.SDK_INT < 33) }
    val ask = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted = it; asked = true }
    Tx(t("Gentle reminders", "হালকা রিমাইন্ডার"), Theme.type.h1)
    Gap(Ds.s2)
    Tx(t("A short note when a task is due. You choose which ones, and quiet hours keep the night silent.", "কাজের সময় হলে ছোট একটা নোট। কোনগুলো পাবেন আপনি ঠিক করবেন, আর রাতে চুপ থাকবে।"), Theme.type.body, color = c.text2)
    Gap(Ds.s5)
    Card(color = c.brandSoft) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Ic(R.drawable.ic_bell_ring, tint = c.brand)
            HGap(Ds.s3)
            Tx(
                if (granted) t("Reminders are on.", "রিমাইন্ডার চালু আছে।") else if (asked) t("Off for now. Turn them on later in Profile.", "এখন বন্ধ। পরে প্রোফাইলে চালু করতে পারবেন।")
                else t("Allow DayScore to send reminders?", "ডে-স্কোরকে রিমাইন্ডার পাঠাতে দেবেন?"), Theme.type.body, Modifier.weight(1f),
            )
        }
        if (!granted && !asked && Build.VERSION.SDK_INT >= 33) {
            Gap(Ds.s3)
            Btn(t("Allow reminders", "রিমাইন্ডার চালু করুন"), { ask.launch(Manifest.permission.POST_NOTIFICATIONS) }, kind = BtnKind.Primary)
        }
    }
}

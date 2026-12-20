package app.dayscore.feature.faith

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.unit.dp
import app.dayscore.LocalGraph
import app.dayscore.R
import app.dayscore.core.net.body
import app.dayscore.core.net.get
import app.dayscore.core.net.loc
import app.dayscore.core.net.objs
import app.dayscore.core.net.str
import app.dayscore.feature.home.TaskRow
import app.dayscore.feature.home.Ticks
import app.dayscore.feature.home.isDone
import app.dayscore.nav.FaithOptIn
import app.dayscore.nav.LocalNav
import app.dayscore.nav.TaskDetail
import app.dayscore.ui.components.AppBar
import app.dayscore.ui.components.Btn
import app.dayscore.ui.components.BtnKind
import app.dayscore.ui.components.Card
import app.dayscore.ui.components.Gap
import app.dayscore.ui.components.Ic
import app.dayscore.ui.components.IconBtn
import app.dayscore.ui.components.LoadView
import app.dayscore.ui.components.SelectCard
import app.dayscore.ui.components.Tx
import app.dayscore.ui.components.rememberAction
import app.dayscore.ui.components.rememberGet
import app.dayscore.ui.theme.Ds
import app.dayscore.ui.theme.LocalLang
import app.dayscore.ui.theme.Theme
import app.dayscore.ui.theme.num
import app.dayscore.ui.theme.t
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

private val NO_FAITH = setOf("NONE", "OTHER", "GENERAL")

/** Does this person follow faith tasks? The same rule as the server's followsFaith. */
fun followsFaith(me: JsonObject?): Boolean {
    val p = me?.get("profile")
    val f = p["settings"]?.let { (it as? JsonObject)?.get("followFaith") as? JsonPrimitive }
    if (f != null && !f.isString) return f.content == "true"
    val r = p.str("religionCode")?.uppercase() ?: return false
    return r !in NO_FAITH
}

/**
 * Figma K1.04: faith is a choice. "Not now" is the default and nothing religious shows.
 * Following adds the person's own religion's routines to a Faith card on Home; they count in the score.
 */
@Composable
fun FaithOptInScreen(onDone: () -> Unit, showBack: Boolean = true) {
    val g = LocalGraph.current
    val lang = LocalLang.current
    val c = Theme.c
    val me = g.session.current
    val cfg = rememberGet("/config")
    val now = me?.get("profile").str("religionCode")?.uppercase()
    var religion by rememberSaveable { mutableStateOf(now?.takeIf { it !in NO_FAITH }) }
    var follow by rememberSaveable { mutableStateOf(followsFaith(me)) }
    val act = rememberAction()
    Column(Modifier.fillMaxSize().background(c.page)) {
        AppBar(t("Religious routines", "ধর্মীয় রুটিন"), onBack = if (showBack) onDone else null)
        Column(Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(horizontal = Ds.s4)) {
            Tx(t("Do you want to follow religious routines?", "আপনি কি ধর্মীয় রুটিন মানতে চান?"), Theme.type.h1)
            Gap(Ds.s2)
            Tx(t("It's up to you. If you follow, prayers or rituals sit in their own card on Home and count in your score. You can change this any time.",
                "এটা আপনার ইচ্ছা। মানলে নামাজ বা উপাসনা হোমে আলাদা কার্ডে থাকবে, আর স্কোরে যোগ হবে। যেকোনো সময় বদলাতে পারবেন।"), Theme.type.body, color = c.text2)
            Gap(Ds.s5)
            SelectCard(t("Not now", "এখন না"), t("Keep the app free of religious tasks.", "অ্যাপে কোনো ধর্মীয় কাজ থাকবে না।"), !follow, { follow = false }, R.drawable.ic_circle)
            Gap(10.dp)
            SelectCard(t("Yes, I'll follow", "হ্যাঁ, মানব"), t("Add my religion's daily routines.", "আমার ধর্মের দৈনিক রুটিন যোগ করুন।"), follow, { follow = true }, R.drawable.ic_moon)
            if (follow) {
                Gap(Ds.s5)
                Tx(t("Your religion", "আপনার ধর্ম"), Theme.type.title)
                Gap(Ds.s3)
                LoadView(cfg) { d ->
                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        d["religions"].objs.filter { (it.str("code") ?: "") !in NO_FAITH }.forEach { r ->
                            SelectCard(r["name"].loc(lang), null, religion == r.str("code"), { religion = r.str("code") })
                        }
                    }
                }
            }
            act.error?.let { Gap(Ds.s3); Tx(it, Theme.type.small, color = c.danger) }
            Gap(Ds.s6)
        }
        Box(Modifier.padding(Ds.s4)) {
            Btn(t("Save", "সেভ করুন"), {
                act {
                    val old = (me?.get("profile")?.get("settings") as? JsonObject) ?: JsonObject(emptyMap())
                    val settings = JsonObject(old + ("followFaith" to JsonPrimitive(follow)))
                    val profile = buildMap {
                        put("settings", settings)
                        if (follow && religion != null && religion != now) put("religionCode", JsonPrimitive(religion))
                    }
                    g.session.patchMe(JsonObject(mapOf("profile" to JsonObject(profile))))
                    onDone()
                }
            }, busy = act.busy, enabled = !follow || religion != null)
        }
    }
}

/**
 * The Faith space, only for people who follow. This first build holds today's faith tasks;
 * prayers, Quran, duas and the other faith tools join it in Wave 4.
 */
@Composable
fun FaithSpaceScreen() {
    val nav = LocalNav.current
    val g = LocalGraph.current
    val lang = LocalLang.current
    val c = Theme.c
    val home = rememberGet("/home")
    val ticks = remember { Ticks() }
    val scope = rememberCoroutineScope()
    Column(Modifier.fillMaxSize().background(c.page)) {
        AppBar(t("Faith", "ধর্ম পালন"), onBack = { nav.popBackStack() }) {
            IconBtn(R.drawable.ic_settings, { nav.navigate(FaithOptIn) }, t("Faith settings", "ধর্মীয় সেটিং"))
        }
        LoadView(home) { d ->
            val tasks = listOf("MORNING", "AFTERNOON", "EVENING").flatMap { d["groups"][it].objs }.filter { it.str("category") == "FAITH" }
            fun done(x: JsonObject) = ticks.map[x.str("id")] ?: x.isDone()
            Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = Ds.s4)) {
                Card(color = c.brand, radius = Ds.rXl) {
                    Box(Modifier.size(44.dp).clip(RoundedCornerShape(Ds.rMd)).background(c.onBrand.copy(alpha = .18f)), contentAlignment = Alignment.Center) { Ic(R.drawable.ic_moon, tint = c.onBrand) }
                    Gap(Ds.s3)
                    Tx(t("Today", "আজ"), Theme.type.caption, color = c.onBrand.copy(alpha = .8f))
                    Tx(t("${tasks.count(::done)} of ${tasks.size} done", "${num(tasks.size)}টির ${num(tasks.count(::done))}টি হয়েছে"), Theme.type.h1, color = c.onBrand)
                    Tx(t("These count in your day score.", "এগুলো দিনের স্কোরে যোগ হয়।"), Theme.type.small, color = c.onBrand.copy(alpha = .8f))
                }
                Gap(Ds.s5)
                Tx(t("Routines I follow", "যে কাজগুলো মানছি"), Theme.type.h2)
                Gap(Ds.s3)
                if (tasks.isEmpty()) Card { Tx(t("No faith routines for today.", "আজ কোনো ধর্মীয় রুটিন নেই।"), Theme.type.body, color = c.text2) }
                else Card(padding = PaddingValues(vertical = 6.dp)) {
                    tasks.forEach { task ->
                        TaskRow(task, done(task), { on ->
                            val id = task.str("id") ?: return@TaskRow
                            ticks.map[id] = on
                            scope.launch { runCatching { g.api.sendOrQueue("POST", "/tasks/$id/log", body("status" to if (on) "DONE" else "PENDING", "date" to d.str("date"))) }.onFailure { ticks.map.remove(id) } }
                        }) { nav.navigate(TaskDetail(task.str("id") ?: "")) }
                    }
                }
                Gap(Ds.s6)
                Btn(t("Stop following", "আর মানব না"), { nav.navigate(FaithOptIn) }, kind = BtnKind.Ghost)
                Gap(Ds.s6)
            }
        }
    }
}

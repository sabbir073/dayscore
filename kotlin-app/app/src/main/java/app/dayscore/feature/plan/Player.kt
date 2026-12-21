package app.dayscore.feature.plan

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.unit.dp
import app.dayscore.LocalGraph
import app.dayscore.R
import app.dayscore.core.net.arr
import app.dayscore.core.net.body
import app.dayscore.core.net.get
import app.dayscore.core.net.int
import app.dayscore.core.net.loc
import app.dayscore.core.net.objs
import app.dayscore.core.net.str
import app.dayscore.core.util.digits
import app.dayscore.nav.LocalNav
import app.dayscore.ui.components.AppBar
import app.dayscore.ui.components.Btn
import app.dayscore.ui.components.BtnKind
import app.dayscore.ui.components.Card
import app.dayscore.ui.components.Gap
import app.dayscore.ui.components.LoadView
import app.dayscore.ui.components.Progress
import app.dayscore.ui.components.StateView
import app.dayscore.ui.components.Tx
import app.dayscore.ui.components.rememberAction
import app.dayscore.ui.components.rememberGet
import app.dayscore.ui.theme.Ds
import app.dayscore.ui.theme.LocalLang
import app.dayscore.ui.theme.Theme
import app.dayscore.ui.theme.num
import app.dayscore.ui.theme.t
import kotlinx.coroutines.delay
import kotlinx.serialization.json.JsonObject

/** One player for every guided routine: exercise, breathing, stretching. One step at a time, with a timer where a step is timed. */
@Composable
fun PlayerScreen(slug: String) {
    val nav = LocalNav.current
    val g = LocalGraph.current
    val lang = LocalLang.current
    val c = Theme.c
    val l = rememberGet("/routines/$slug")
    var step by rememberSaveable { mutableIntStateOf(-1) }
    var session by rememberSaveable { mutableStateOf<String?>(null) }
    var startedAt by rememberSaveable { mutableLongStateOf(0L) }
    var finished by rememberSaveable { mutableStateOf(false) }
    val act = rememberAction()
    // Keep the screen on while a routine plays.
    val view = LocalView.current
    androidx.compose.runtime.DisposableEffect(step >= 0 && !finished) { view.keepScreenOn = step >= 0 && !finished; onDispose { view.keepScreenOn = false } }
    Column(Modifier.fillMaxSize().background(c.page)) {
        AppBar("", onBack = { nav.popBackStack() })
        LoadView(l) { d ->
            val steps = d["steps"].objs
            Column(Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(horizontal = Ds.s4)) {
                when {
                    finished -> Box(Modifier.fillMaxWidth().padding(top = 48.dp), contentAlignment = Alignment.Center) {
                        StateView(t("Well done!", "দারুণ হয়েছে!"), t("Saved. It counts in today's score.", "সেভ হলো। আজকের স্কোরে যোগ হয়েছে।"), R.drawable.ic_trophy, t("Close", "বন্ধ করুন"), { nav.popBackStack() })
                    }
                    step < 0 -> {
                        Tx(d["title"].loc(lang), Theme.type.h1)
                        Tx(t("${d.int("durationMin") ?: 10} min · ${steps.size} steps", "${num(d.int("durationMin") ?: 10)} মিনিট · ${num(steps.size)} ধাপ"), Theme.type.small, color = c.text2)
                        Gap(Ds.s3)
                        d["summary"].loc(lang).takeIf { it.isNotBlank() }?.let { Tx(it, Theme.type.body, color = c.text2); Gap(Ds.s3) }
                        if (d["safety"].str("level") == "RED") {
                            Card(color = c.dangerSoft) { Tx(t("This may not be safe for you right now. Please choose a gentler routine or ask your doctor.", "এটি এখন আপনার জন্য নিরাপদ নাও হতে পারে। হালকা রুটিন বেছে নিন বা ডাক্তারকে জিজ্ঞেস করুন।"), Theme.type.body, color = c.danger) }
                            Gap(Ds.s3)
                        }
                        steps.forEachIndexed { i, s -> Tx("${num(i + 1)}. " + s["item"]["name"].loc(lang) + " · " + dose(s, lang), Theme.type.body, Modifier.padding(vertical = 4.dp)) }
                    }
                    else -> StepView(steps[step], step, steps.size, lang)
                }
            }
            if (!finished) Box(Modifier.padding(Ds.s4)) {
                when {
                    step < 0 -> Btn(t("Start", "শুরু করুন"), { act { session = g.api.post("/sessions", body("routine" to slug)).str("id"); startedAt = System.currentTimeMillis(); step = 0 } }, icon = R.drawable.ic_play, busy = act.busy)
                    else -> Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        if (step > 0) Btn(t("Back", "আগের"), { step-- }, Modifier.weight(1f), kind = BtnKind.Secondary)
                        Btn(if (step == steps.lastIndex) t("Finish", "শেষ") else t("Next", "পরের"), {
                            if (step < steps.lastIndex) step++
                            else act {
                                val mins = ((System.currentTimeMillis() - startedAt) / 60000).toInt().coerceAtLeast(1)
                                session?.let { g.api.post("/sessions/$it/finish", body("stepsDone" to steps.size, "minutes" to mins)) }
                                finished = true
                            }
                        }, Modifier.weight(1f), busy = act.busy)
                    }
                }
            }
        }
    }
}

private fun dose(s: JsonObject, lang: String): String {
    val plan = s["plan"]
    val per = plan["perSet"].arr.mapNotNull { it.toString().toIntOrNull() }
    val unit = plan.str("unit")
    val en = lang == "en"
    return when {
        per.isNotEmpty() && unit == "reps" -> digits("${per.size} × ${per.first()}", lang) + if (en) " reps" else " বার"
        per.isNotEmpty() -> digits("${per.size} × ${per.first()}", lang) + if (en) " sec" else " সেকেন্ড"
        s.int("count") != null -> digits("${s.int("count")}", lang) + if (en) " times" else " বার"
        else -> ""
    }
}

@Composable
private fun StepView(s: JsonObject, i: Int, total: Int, lang: String) {
    val c = Theme.c
    val item = s["item"]
    val secs = s.int("durationSec")
    var left by rememberSaveable(i) { mutableIntStateOf(secs ?: 0) }
    var running by rememberSaveable(i) { mutableStateOf(false) }
    LaunchedEffect(running, i) { while (running && left > 0) { delay(1000); left-- }; if (left == 0) running = false }
    Progress((i + 1) / total.toFloat())
    Gap(Ds.s2)
    Tx(t("Step ${i + 1} of $total", "${num(total)} ধাপের ${num(i + 1)} নম্বর"), Theme.type.caption, color = c.text2)
    Gap(Ds.s4)
    Tx(item["name"].loc(lang), Theme.type.h1)
    Gap(Ds.s2)
    Tx(dose(s, lang), Theme.type.title, color = c.brand)
    Gap(Ds.s4)
    item["steps"].arr.forEachIndexed { n, st -> Tx("${num(n + 1)}. " + st.loc(lang), Theme.type.body, Modifier.padding(vertical = 3.dp)) }
    item["formCue"].loc(lang).takeIf { it.isNotBlank() }?.let { Gap(Ds.s3); Card(color = c.brandSoft) { Tx(it, Theme.type.body) } }
    item["safetyNote"].loc(lang).takeIf { it.isNotBlank() }?.let { Gap(Ds.s3); Card(color = c.accentSoft) { Tx(it, Theme.type.small) } }
    if (secs != null && secs > 0) {
        Gap(Ds.s5)
        Card {
            Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally) {
                Tx(digits("%d:%02d".format(left / 60, left % 60), lang), Theme.type.display)
                Gap(Ds.s3)
                Btn(if (running) t("Pause", "থামান") else if (left == 0) t("Again", "আবার") else t("Start timer", "টাইমার চালু"),
                    { if (left == 0) left = secs; running = !running }, kind = BtnKind.Secondary, icon = if (running) R.drawable.ic_pause else R.drawable.ic_timer)
            }
        }
    }
}

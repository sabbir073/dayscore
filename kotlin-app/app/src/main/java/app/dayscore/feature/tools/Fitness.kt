package app.dayscore.feature.tools

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import app.dayscore.LocalGraph
import app.dayscore.R
import app.dayscore.core.net.arr
import app.dayscore.core.net.bool
import app.dayscore.core.net.body
import app.dayscore.core.net.dbl
import app.dayscore.core.net.int
import app.dayscore.core.net.loc
import app.dayscore.core.net.obj
import app.dayscore.core.net.objs
import app.dayscore.core.net.str
import app.dayscore.core.util.clock
import app.dayscore.nav.LocalNav
import app.dayscore.nav.Player
import app.dayscore.nav.Tool
import app.dayscore.ui.components.Btn
import app.dayscore.ui.components.BtnKind
import app.dayscore.ui.components.Card
import app.dayscore.ui.components.Chip
import app.dayscore.ui.components.Field
import app.dayscore.ui.components.Gap
import app.dayscore.ui.components.HGap
import app.dayscore.ui.components.Hub
import app.dayscore.ui.components.Ic
import app.dayscore.ui.components.ListRow
import app.dayscore.ui.components.LoadView
import app.dayscore.ui.components.Progress
import app.dayscore.ui.components.SectionTitle
import app.dayscore.ui.components.SelectCard
import app.dayscore.ui.components.StateView
import app.dayscore.ui.components.TimePick
import app.dayscore.ui.components.Tx
import app.dayscore.ui.components.rememberAction
import app.dayscore.ui.components.rememberGet
import app.dayscore.ui.theme.Ds
import app.dayscore.ui.theme.LocalLang
import app.dayscore.ui.theme.Theme
import app.dayscore.ui.theme.num
import app.dayscore.ui.theme.t
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

private val WEEK = listOf("SA", "SU", "MO", "TU", "WE", "TH", "FR")
@Composable private fun dayName(code: String) = when (code) {
    "SA" -> t("Sat", "শনি"); "SU" -> t("Sun", "রবি"); "MO" -> t("Mon", "সোম"); "TU" -> t("Tue", "মঙ্গল")
    "WE" -> t("Wed", "বুধ"); "TH" -> t("Thu", "বৃহঃ"); else -> t("Fri", "শুক্র")
}

// ---- Programs: weeks-long plans ------------------------------------------------------------------------------------------

@Composable
fun ProgramsScreen() {
    val nav = LocalNav.current
    val lang = LocalLang.current
    val c = Theme.c
    // The faith programs are Quran programs, so only Muslims who follow their faith see them.
    val quran = app.dayscore.feature.faith.myFaith() == "ISLAM" && app.dayscore.feature.faith.followsFaith(LocalGraph.current.session.current)
    var cat by rememberSaveable { mutableStateOf<String?>(null) }
    val l = rememberGet("/programs" + (cat?.let { "?category=$it" } ?: ""))
    Hub(t("Programs", "প্রোগ্রাম"), emptyList()) {
        Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            listOfNotNull(null to t("All", "সব"), "FITNESS" to t("Fitness", "ফিটনেস"), "MIND" to t("Mind", "মন"), "SLEEP" to t("Sleep", "ঘুম"), "FOOD" to t("Food", "খাবার"), "STUDY" to t("Study", "পড়া"), ("FAITH" to t("Faith", "ধর্ম")).takeIf { quran })
                .forEach { (k, v) -> Chip(v, cat == k, { cat = k }) }
        }
        Gap(Ds.s3)
        LoadView(l) { d ->
            val all = d.arr.mapNotNull { it as? JsonObject }.filter { quran || it.str("category") != "FAITH" }
            val mine = all.filter { it["enrollment"] is JsonObject }
            if (mine.isNotEmpty()) {
                SectionTitle(t("Doing now", "চলছে"))
                mine.forEach { p -> ProgramCard(p, lang) { nav.navigate(Tool("program:${p.str("id")}")) }; Gap(Ds.s2) }
                SectionTitle(t("More programs", "আরও প্রোগ্রাম"))
            }
            val rest = all - mine.toSet()
            if (all.isEmpty()) StateView(t("No programs here yet", "এখানে এখনো প্রোগ্রাম নেই"), t("Try another kind.", "অন্য ধরন দেখুন।"), R.drawable.ic_flame)
            rest.forEach { p -> ProgramCard(p, lang) { nav.navigate(Tool("program:${p.str("id")}")) }; Gap(Ds.s2) }
        }
    }
}

private fun programIcon(category: String?) = when (category) {
    "FITNESS" -> R.drawable.ic_dumbbell; "FOOD" -> R.drawable.ic_utensils; "MIND" -> R.drawable.ic_smile; "SLEEP" -> R.drawable.ic_moon
    "STUDY" -> R.drawable.ic_graduation_cap; "FAITH" -> R.drawable.ic_book_open; "FINANCE" -> R.drawable.ic_wallet; else -> R.drawable.ic_flame
}

@Composable
private fun ProgramCard(p: JsonObject, lang: String, onClick: () -> Unit) {
    val c = Theme.c
    val e = p["enrollment"] as? JsonObject
    Card(onClick = onClick) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.size(44.dp).clip(RoundedCornerShape(Ds.rSm)).background(c.brandSoft), contentAlignment = Alignment.Center) { Ic(programIcon(p.str("category")), tint = c.brand) }
            HGap(Ds.s3)
            Column(Modifier.weight(1f)) {
                Tx(p["title"].loc(lang), Theme.type.title, maxLines = 2)
                Tx(t("${p.int("durationDays")} days · ${p.int("minutes")} min a day", "${num(p.int("durationDays") ?: 0)} দিন · দিনে ${num(p.int("minutes") ?: 0)} মিনিট"), Theme.type.small, color = c.text2)
            }
        }
        if (e != null) {
            Gap(Ds.s3)
            Progress((e.int("percent") ?: 0) / 100f)
            Gap(4.dp)
            Tx(if (e.str("status") == "PAUSED") t("Paused", "থামানো") else t("Day ${e.int("day")} of ${e.int("of")}", "${num(e.int("of") ?: 0)} দিনের ${num(e.int("day") ?: 0)} নম্বর দিন"), Theme.type.caption, color = c.text2)
        } else p["summary"].loc(lang).takeIf { it.isNotBlank() }?.let { Gap(6.dp); Tx(it, Theme.type.small, color = c.text2, maxLines = 2) }
    }
}

@Composable
fun ProgramDetailScreen(id: String) {
    val g = LocalGraph.current
    val nav = LocalNav.current
    val lang = LocalLang.current
    val c = Theme.c
    val l = rememberGet("/programs/$id")
    val act = rememberAction()
    var wizard by rememberSaveable { mutableStateOf(false) }
    var days by rememberSaveable { mutableStateOf(listOf("SA", "SU", "MO", "TU", "WE")) }
    var time by rememberSaveable { mutableStateOf("06:30") }
    var minutes by rememberSaveable { mutableIntStateOf(0) }
    var pickTime by remember { mutableStateOf(false) }
    Hub(t("Program", "প্রোগ্রাম"), emptyList()) {
        LoadView(l) { d ->
            val p = d.obj
            val e = p["enrollment"] as? JsonObject
            Tx(p["title"].loc(lang), Theme.type.h1)
            Gap(Ds.s2)
            Tx(p["summary"].loc(lang), Theme.type.body, color = c.text2)
            Gap(Ds.s3)
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                Chip(t("${p.int("durationDays")} days", "${num(p.int("durationDays") ?: 0)} দিন"), false, {})
                Chip(t("${p.int("minutes")} min", "${num(p.int("minutes") ?: 0)} মিনিট"), false, {})
                Chip(when (p.str("level")) { "ADVANCED" -> t("Hard", "কঠিন"); "INTERMEDIATE" -> t("Medium", "মাঝারি"); else -> t("Easy start", "সহজ শুরু") }, false, {})
            }
            Gap(Ds.s4)
            if (e != null) {
                Card(color = c.brandSoft) {
                    Tx(t("Day ${e.int("day")} of ${e.int("of")}", "${num(e.int("of") ?: 0)} দিনের ${num(e.int("day") ?: 0)} নম্বর দিন"), Theme.type.h2)
                    Gap(Ds.s2); Progress((e.int("percent") ?: 0) / 100f); Gap(Ds.s2)
                    Tx(e["days"].arr.map { dayName((it as? JsonPrimitive)?.content ?: "") }.joinToString(", ") + " · " + clock(e.str("time"), lang), Theme.type.small, color = c.text2)
                }
                Gap(Ds.s3)
                if (e.str("status") == "ACTIVE") Btn(t("Do today's session", "আজকের সেশন করুন"), {
                    act {
                        val s = g.api.get("/enrollments/${e.str("id")}/session")
                        val r = s.str("routine")
                        if (r != null) nav.navigate(Player(r)) else throw IllegalStateException()
                    }
                }, icon = R.drawable.ic_play, busy = act.busy)
                Gap(Ds.s2)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    val paused = e.str("status") == "PAUSED"
                    Btn(if (paused) t("Resume", "আবার শুরু") else t("Pause", "থামান"), { act { g.api.patch("/enrollments/${e.str("id")}", body("status" to if (paused) "ACTIVE" else "PAUSED")); l.reload() } }, Modifier.weight(1f), kind = BtnKind.Secondary)
                    Btn(t("Leave", "ছেড়ে দিন"), { act { g.api.patch("/enrollments/${e.str("id")}", body("status" to "ENDED")); l.reload() } }, Modifier.weight(1f), kind = BtnKind.Danger)
                }
                if (act.error != null) Tx(t("Today is a rest day, or the session could not open.", "আজ বিশ্রামের দিন, অথবা সেশন খোলা গেল না।"), Theme.type.small, Modifier.padding(top = Ds.s2), color = c.text2)
            } else if (!wizard) {
                Btn(t("Start this program", "প্রোগ্রাম শুরু করুন"), { wizard = true; if (minutes == 0) minutes = p.int("minutes") ?: 20 })
            } else {
                Card {
                    Tx(t("Which days?", "কোন কোন দিন?"), Theme.type.title); Gap(Ds.s2)
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        WEEK.forEach { w -> Chip(dayName(w), w in days, { days = if (w in days) days - w else days + w }) }
                    }
                    Gap(Ds.s3)
                    ListRow(t("At what time?", "কখন?"), null, R.drawable.ic_clock, onClick = { pickTime = true }, trailing = { Tx(clock(time, lang), Theme.type.title, color = c.brand) })
                    Tx(t("Minutes a day", "দিনে কত মিনিট"), Theme.type.title); Gap(Ds.s2)
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) { listOf(10, 15, 20, 30, 45).forEach { m -> Chip(num(m), minutes == m, { minutes = m }) } }
                }
                Gap(Ds.s3)
                Btn(t("Start and add to my day", "শুরু করুন, দিনে যোগ করুন"), {
                    act { g.api.post("/programs/$id/enroll", body("days" to JsonArray(WEEK.filter { it in days }.map { JsonPrimitive(it) }), "time" to time, "minutes" to minutes)); wizard = false; l.reload() }
                }, busy = act.busy, enabled = days.isNotEmpty())
            }
            val steps = p["steps"].objs
            if (steps.isNotEmpty()) {
                steps.groupBy { it.int("week") ?: 1 }.forEach { (w, list) ->
                    SectionTitle(t("Week $w", "সপ্তাহ ${num(w)}"))
                    Card {
                        list.forEachIndexed { i, s ->
                            if (i > 0) Gap(Ds.s3)
                            Tx(s["title"].loc(lang), Theme.type.title); s["detail"].loc(lang).takeIf { it.isNotBlank() }?.let { Tx(it, Theme.type.small, color = c.text2) }
                        }
                    }
                }
            }
        }
    }
    if (pickTime) TimePick(time, { time = it }) { pickTime = false }
}

// ---- Gym: a program built from the gym's equipment, then a set-by-set session --------------------------------------------

@Composable
fun GymScreen() {
    val g = LocalGraph.current
    val lang = LocalLang.current
    val c = Theme.c
    val prog = rememberGet("/gym/program")
    val sess = rememberGet("/gym/session")
    var setup by rememberSaveable { mutableStateOf(false) }
    val act = rememberAction()
    Hub(t("Gym", "জিম"), emptyList(), actions = {
        if (prog.data.obj["program"] is JsonObject) TextButton({ setup = !setup }) { Tx(if (setup) t("Session", "সেশন") else t("Change plan", "প্ল্যান বদলান"), Theme.type.caption, color = c.brand) }
    }) {
        LoadView(prog) { pd ->
            val program = pd.obj["program"] as? JsonObject
            if (program == null || setup) GymSetup(pd.obj, program) { setup = false; prog.reload(); sess.reload() }
            else LoadView(sess) { sd ->
                val s = sd.obj["session"] as? JsonObject
                when {
                    sd.bool("gym") == false -> StateView(t("Home workouts only", "শুধু বাসায় ব্যায়াম"), t("Your plan is set for home. Change the plan to add gym days.", "আপনার প্ল্যান বাসার জন্য। জিমের দিন যোগ করতে প্ল্যান বদলান।"), R.drawable.ic_dumbbell)
                    s == null -> {
                        Card(color = c.mintSoft) { Tx(t("Rest day today. Next session at ${clock(sd.str("time"), lang)}.", "আজ বিশ্রামের দিন। পরের সেশন ${clock(sd.str("time"), lang)}-এ।"), Theme.type.body) }
                        SectionTitle(t("Or start a day now", "অথবা এখনই একটা দিন শুরু করুন"))
                        Card(padding = androidx.compose.foundation.layout.PaddingValues(vertical = 4.dp)) {
                            sd.obj["days"].objs.forEach { d ->
                                ListRow(d["title"].loc(lang), t("${d.int("minutes")} min", "${num(d.int("minutes") ?: 0)} মিনিট"), R.drawable.ic_dumbbell, onClick = {
                                    act { sess.data = g.api.get("/gym/session?start=${d.str("key")}") }
                                })
                            }
                        }
                    }
                    else -> GymSession(s) { sess.data = JsonObject(sd.obj + ("session" to it)) }
                }
            }
        }
    }
}

@Composable
private fun GymSetup(d: JsonObject, cur: JsonObject?, onSaved: () -> Unit) {
    val g = LocalGraph.current
    val lang = LocalLang.current
    val c = Theme.c
    val act = rememberAction()
    var place by rememberSaveable { mutableStateOf(cur.str("place") ?: "GYM") }
    var exp by rememberSaveable { mutableStateOf(cur.str("experience") ?: "NEW") }
    var goal by rememberSaveable { mutableStateOf(cur.str("goal") ?: "FITNESS") }
    var days by rememberSaveable { mutableIntStateOf(cur.int("days") ?: 3) }
    var time by rememberSaveable { mutableStateOf(cur.str("time") ?: "18:30") }
    var eq by rememberSaveable { mutableStateOf(cur?.get("equipment").arr.mapNotNull { (it as? JsonPrimitive)?.content }) }
    var pick by remember { mutableStateOf(false) }
    Tx(t("Tell me about your gym and I'll build the plan.", "আপনার জিমের কথা বলুন, আমি প্ল্যান বানিয়ে দেব।"), Theme.type.body, color = c.text2)
    SectionTitle(t("Where do you train?", "কোথায় ব্যায়াম করেন?"))
    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        listOf("GYM" to t("Gym", "জিম"), "BOTH" to t("Gym and home", "জিম ও বাসা"), "HOME" to t("Home", "বাসা")).forEach { (k, v) -> Chip(v, place == k, { place = k }) }
    }
    SectionTitle(t("Your goal", "আপনার লক্ষ্য"))
    FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        listOf("FITNESS" to t("Stay fit", "ফিট থাকা"), "LOSS" to t("Lose weight", "ওজন কমানো"), "MUSCLE" to t("Build muscle", "পেশি বাড়ানো"), "STRENGTH" to t("Get stronger", "শক্তি বাড়ানো")).forEach { (k, v) -> Chip(v, goal == k, { goal = k }) }
    }
    SectionTitle(t("Experience", "অভিজ্ঞতা"))
    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        listOf("NEW" to t("New", "নতুন"), "MID" to t("Some", "কিছুটা"), "EXPERT" to t("A lot", "অনেক")).forEach { (k, v) -> Chip(v, exp == k, { exp = k }) }
    }
    SectionTitle(t("Days a week", "সপ্তাহে কত দিন"))
    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) { (2..6).forEach { n -> Chip(num(n), days == n, { days = n }) } }
    Gap(Ds.s3)
    Card(padding = androidx.compose.foundation.layout.PaddingValues(vertical = 4.dp)) {
        ListRow(t("Time", "সময়"), null, R.drawable.ic_clock, onClick = { pick = true }, trailing = { Tx(clock(time, lang), Theme.type.title, color = c.brand) })
    }
    if (place != "HOME") {
        SectionTitle(t("What does your gym have?", "আপনার জিমে কী কী আছে?"))
        FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            d["equipment"].objs.forEach { e -> val k = e.str("key") ?: ""; Chip(e["label"].loc(lang), k in eq, { eq = if (k in eq) eq - k else eq + k }) }
        }
    }
    act.error?.let { Gap(Ds.s3); Tx(it, Theme.type.small, color = c.danger) }
    Gap(Ds.s4)
    Btn(t("Build my plan", "প্ল্যান বানান"), {
        act { g.api.put("/gym/program", body("place" to place, "experience" to exp, "goal" to goal, "days" to days, "time" to time, "equipment" to JsonArray(eq.map { JsonPrimitive(it) }))); onSaved() }
    }, busy = act.busy)
    Gap(Ds.s3)
    Tx(d["stop"].loc(lang), Theme.type.small, color = c.text2)
    if (pick) TimePick(time, { time = it }) { pick = false }
}

@Composable
private fun GymSession(s: JsonObject, onChange: (JsonObject) -> Unit) {
    val g = LocalGraph.current
    val lang = LocalLang.current
    val c = Theme.c
    val act = rememberAction()
    val id = s.str("id")
    val pr = s["progress"]
    val done = s.str("status") == "DONE"
    Tx(s["title"].loc(lang), Theme.type.h1)
    Gap(Ds.s2)
    Progress(((pr.int("done") ?: 0).toFloat() / (pr.int("total") ?: 1).coerceAtLeast(1)))
    Tx(t("${pr.int("done")} of ${pr.int("total")} sets", "${num(pr.int("total") ?: 0)} সেটের ${num(pr.int("done") ?: 0)}টি"), Theme.type.caption, Modifier.padding(top = 4.dp), color = c.text2)
    Gap(Ds.s3)
    Card(color = c.accentSoft) { Tx(t("Warm up: ", "ওয়ার্ম আপ: ") + s["warmup"].loc(lang), Theme.type.small) }
    s["items"].objs.forEach { it ->
        val slug = it.str("slug") ?: ""
        Gap(Ds.s3)
        Card {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Tx(it["name"].loc(lang), Theme.type.title)
                    Tx(listOfNotNull(it.str("muscle")?.let { m -> muscleName(m, lang).ifBlank { null } }, it["note"].loc(lang).ifBlank { null }).joinToString(" · "), Theme.type.small, color = c.text2)
                }
                if (!done && it.bool("skipped") != true) {
                    TextButton({ act { onChange(g.api.post("/gym/session/$id/swap", body("slug" to slug)).obj) } }) { Tx(t("Swap", "বদলান"), Theme.type.caption, color = c.brand) }
                    TextButton({ act { onChange(g.api.post("/gym/session/$id/skip", body("slug" to slug)).obj) } }) { Tx(t("Skip", "বাদ"), Theme.type.caption, color = c.text2) }
                }
            }
            if (it.bool("skipped") == true) Tx(t("Skipped", "বাদ দেওয়া হয়েছে"), Theme.type.small, color = c.text3)
            else it["sets"].objs.forEachIndexed { i, set -> SetRow(i, set, it.str("unit") ?: "REPS", done) { b -> act { onChange(g.api.post("/gym/session/$id/set", body("slug" to slug, "index" to i, *b)).obj) } } }
        }
    }
    Gap(Ds.s4)
    Card(color = c.surface2) { Tx(t("Cool down: ", "কুল ডাউন: ") + s["cooldown"].loc(lang), Theme.type.small) }
    act.error?.let { Gap(Ds.s2); Tx(it, Theme.type.small, color = c.danger) }
    Gap(Ds.s4)
    if (!done) Btn(t("Finish workout", "ব্যায়াম শেষ"), { act { onChange(g.api.post("/gym/session/$id/finish", body()).obj.let { r -> (r["session"] as? JsonObject) ?: r }) } }, busy = act.busy)
    else Card(color = c.mintSoft) {
        Tx(t("Workout done. Well done!", "ব্যায়াম শেষ। দারুণ!"), Theme.type.title)
        s["summary"].obj.let { m -> m.int("minutes")?.let { Tx(t("$it minutes · ${m.int("sets") ?: 0} sets", "${num(it)} মিনিট · ${num(m.int("sets") ?: 0)} সেট"), Theme.type.small, color = c.text2) } }
    }
    Gap(Ds.s3)
    Tx(s["stop"].loc(lang), Theme.type.small, color = c.text2)
}

@Composable
private fun SetRow(i: Int, set: JsonObject, unit: String, locked: Boolean, send: (Array<Pair<String, Any?>>) -> Unit) {
    val c = Theme.c
    var reps by remember(set) { mutableStateOf(set.int("reps")?.toString() ?: "") }
    var kg by remember(set) { mutableStateOf(set.dbl("kg")?.let { if (it % 1.0 == 0.0) it.toInt().toString() else it.toString() } ?: "") }
    val on = set.bool("done") == true
    Row(Modifier.fillMaxWidth().padding(top = Ds.s2), verticalAlignment = Alignment.Bottom, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        Box(Modifier.size(32.dp).clip(CircleShape).background(c.surface2), contentAlignment = Alignment.Center) { Tx(num(i + 1), Theme.type.caption) }
        Field(reps, { reps = it.filter(Char::isDigit) }, if (unit == "REPS") t("Reps", "বার") else t("Time", "সময়"), Modifier.weight(1f), type = KeyboardType.Number)
        if (unit == "REPS") Field(kg, { kg = it.filter { ch -> ch.isDigit() || ch == '.' } }, t("kg", "কেজি"), Modifier.weight(1f), type = KeyboardType.Decimal)
        Box(
            Modifier.size(52.dp).clip(RoundedCornerShape(Ds.rSm)).background(if (on) c.brand else c.surface2)
                .then(if (locked) Modifier else Modifier.clickable { send(arrayOf("reps" to reps.toIntOrNull(), "kg" to kg.toDoubleOrNull(), "done" to !on)) }),
            contentAlignment = Alignment.Center,
        ) { Ic(R.drawable.ic_check, tint = if (on) c.onBrand else c.text3, label = "✓") }
    }
}

/** Which part of the body an exercise trains. */
internal fun muscleName(code: String, lang: String): String {
    val (en, bn) = when (code) {
        "CHEST" -> "Chest" to "বুক"; "BACK" -> "Back" to "পিঠ"; "LEGS" -> "Legs" to "পা"; "SHOULDERS" -> "Shoulders" to "কাঁধ"
        "ARMS" -> "Arms" to "হাত"; "CORE" -> "Core" to "পেট ও কোমর"; "GLUTES" -> "Glutes" to "নিতম্ব"; "CARDIO" -> "Cardio" to "দম বাড়ানো"
        "RECOVERY" -> "Recovery" to "শরীর শিথিল"; else -> "" to ""
    }
    return if (lang == "en") en else bn
}

package app.dayscore.feature.plan

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import app.dayscore.LocalGraph
import app.dayscore.R
import app.dayscore.core.net.body
import app.dayscore.core.net.bool
import app.dayscore.core.net.dbl
import app.dayscore.core.net.get
import app.dayscore.core.net.int
import app.dayscore.core.net.loc
import app.dayscore.core.net.objs
import app.dayscore.core.net.str
import app.dayscore.core.util.clock
import app.dayscore.core.util.dayLetter
import app.dayscore.core.util.digits
import app.dayscore.core.util.longDate
import app.dayscore.feature.res.ResList
import app.dayscore.feature.res.mealName
import app.dayscore.nav.LocalNav
import app.dayscore.nav.MedicineAdd
import app.dayscore.nav.MoodLog
import app.dayscore.nav.Player
import app.dayscore.nav.VisitEdit
import app.dayscore.nav.openLink
import app.dayscore.ui.components.Bars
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
import app.dayscore.ui.components.StatTile
import app.dayscore.ui.components.TimePick
import app.dayscore.ui.components.Tx
import app.dayscore.ui.components.rememberAction
import app.dayscore.ui.components.rememberGet
import app.dayscore.ui.theme.Ds
import app.dayscore.ui.theme.LocalLang
import app.dayscore.ui.theme.Theme
import app.dayscore.ui.theme.num
import app.dayscore.ui.theme.t
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonObject
import java.time.LocalDate

/** Opens the hub for one life area. */
@Composable
fun AreaScreen(name: String) = when (runCatching { Areas.valueOf(name) }.getOrNull()) {
    Areas.Lists -> ListsHub()
    Areas.Money -> MoneyHub()
    Areas.Health -> HealthHub()
    Areas.Mind -> MindHub()
    Areas.Food -> FoodHub()
    Areas.Fitness -> FitnessHub()
    Areas.Family -> FamilyHub()
    Areas.Trips -> TripsHub()
    null -> app.dayscore.feature.misc.SoonScreen(name)
}

/** Taka with thousands grouped, e.g. ৳২৬,৭৬০. */
fun money(v: String?, lang: String): String {
    val n = (v ?: "0").toDoubleOrNull() ?: return "৳" + (v ?: "")
    val whole = java.text.DecimalFormat(if (n % 1.0 == 0.0) "#,##0" else "#,##0.00").format(n)
    return (if (n < 0) "-" else "") + "৳" + digits(whole.removePrefix("-"), lang)
}

// ---- Lists ------------------------------------------------------------------------------------------------

@Composable
fun ListsHub() = Hub(t("Lists", "তালিকা"), listOf(t("To-do", "করণীয়"), t("Notes", "নোট"), t("Reminders", "রিমাইন্ডার"), t("Shopping", "বাজার"))) { tab ->
    val r = app.dayscore.feature.res.RES
    when (tab) {
        0 -> ResList(r.getValue("todos"), empty = t("Nothing to do. Add something with the button below.", "করার কিছু নেই। নিচের বোতাম দিয়ে যোগ করুন।"))
        1 -> ResList(r.getValue("notes"))
        2 -> ResList(r.getValue("reminders"))
        else -> ResList(r.getValue("shopping"))
    }
}

// ---- Money --------------------------------------------------------------------------------------------------

@Composable
fun MoneyHub() = Hub(t("Money", "টাকা"), listOf(t("Overview", "সারসংক্ষেপ"), t("Entries", "লেনদেন"), t("Bills", "বিল"), t("Savings", "সঞ্চয়"))) { tab ->
    val r = app.dayscore.feature.res.RES
    when (tab) {
        0 -> MoneyOverview()
        1 -> ResList(r.getValue("transactions"))
        2 -> ResList(r.getValue("bills"))
        else -> ResList(r.getValue("savings"))
    }
}

@Composable
private fun MoneyOverview() {
    val lang = LocalLang.current
    val c = Theme.c
    val nav = LocalNav.current
    val l = rememberGet("/finance/summary")
    LoadView(l) { d ->
        val cats = d["categories"].objs.associateBy { it.str("id") }
        Card(color = c.brand, radius = Ds.rXl) {
            Tx(t("Left this month", "এই মাসে বাকি"), Theme.type.caption, color = c.onBrand.copy(alpha = .8f))
            Tx(money(d.str("balance"), lang), Theme.type.display, color = c.onBrand)
            Gap(Ds.s3)
            Row {
                Column(Modifier.weight(1f)) { Tx(t("Income", "আয়"), Theme.type.caption, color = c.onBrand.copy(alpha = .8f)); Tx(money(d.str("income"), lang), Theme.type.title, color = c.onBrand) }
                Column(Modifier.weight(1f)) { Tx(t("Spent", "খরচ"), Theme.type.caption, color = c.onBrand.copy(alpha = .8f)); Tx(money(d.str("expense"), lang), Theme.type.title, color = c.onBrand) }
                Column(Modifier.weight(1f)) { Tx(t("Saved", "জমা"), Theme.type.caption, color = c.onBrand.copy(alpha = .8f)); Tx(money(d.str("savedThisMonth"), lang), Theme.type.title, color = c.onBrand) }
            }
        }
        val byCat = d["byCategory"].objs
        if (byCat.isNotEmpty()) {
            SectionTitle(t("Where it went", "কোথায় খরচ হলো"))
            Card {
                byCat.take(6).forEach { x ->
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Tx(cats[x.str("categoryId")]?.get("name").loc(lang).ifBlank { t("Other", "অন্যান্য") }, Theme.type.body, Modifier.weight(1f))
                        Tx(money(x.str("amount"), lang), Theme.type.title)
                    }
                    Gap(6.dp); Progress((x.int("percent") ?: 0) / 100f); Gap(Ds.s3)
                }
            }
        }
        val bills = d["bills"].objs.filter { it.bool("paid") != true }
        if (bills.isNotEmpty()) {
            SectionTitle(t("Bills to pay", "যে বিল বাকি"))
            Card(padding = PaddingValues(vertical = 4.dp)) {
                bills.forEach { b ->
                    val days = b.int("dueInDays") ?: 0
                    ListRow(b.str("title") ?: "", (money(b.str("amount"), lang) + " · " + when {
                        days < 0 -> t("overdue", "সময় পেরিয়েছে"); days == 0 -> t("due today", "আজ দিতে হবে"); else -> t("in $days days", "${num(days)} দিন পর") }),
                        icon = R.drawable.ic_receipt, trailing = { PayButton(b.str("id") ?: "", l::reload) })
                }
            }
        }
        val goals = d["goals"].objs
        if (goals.isNotEmpty()) {
            SectionTitle(t("Savings goals", "সঞ্চয়ের লক্ষ্য"))
            goals.forEach { gl ->
                Card(Modifier.padding(bottom = 10.dp)) {
                    Row { Tx(gl.str("title") ?: "", Theme.type.title, Modifier.weight(1f)); Tx(num(gl.int("percent") ?: 0) + "%", Theme.type.title, color = c.brand) }
                    Gap(6.dp); Progress((gl.int("percent") ?: 0) / 100f)
                    Gap(4.dp); Tx(money(gl.str("saved"), lang) + " / " + money(gl.str("target"), lang), Theme.type.caption, color = c.text2)
                }
            }
        }
        SectionTitle(t("Recent", "সাম্প্রতিক"))
        val recent = d["recent"].objs
        if (recent.isEmpty()) Card { Tx(t("No entries this month yet. Add the first one below.", "এ মাসে এখনো কোনো লেনদেন নেই। নিচের বোতামে প্রথমটি যোগ করুন।"), Theme.type.body, color = c.text2) }
        else Card(padding = PaddingValues(vertical = 4.dp)) {
            recent.forEach { x ->
                val inc = x.str("type") == "INCOME"
                ListRow(x.str("note") ?: cats[x.str("categoryId")]?.get("name").loc(lang).ifBlank { if (inc) t("Income", "আয়") else t("Expense", "খরচ") },
                    longDate(x.str("date"), lang), trailing = { Tx((if (inc) "+" else "−") + money(x.str("amount"), lang), Theme.type.title, color = if (inc) c.mint else c.text) })
            }
        }
        Gap(Ds.s3)
        Btn(t("Add an entry", "লেনদেন যোগ করুন"), { nav.navigate(app.dayscore.nav.ResEdit("transactions")) }, icon = R.drawable.ic_plus)
        Gap(Ds.s2)
        Btn(t("Reports and more tools", "রিপোর্ট ও অন্যান্য"), { openLink(nav, "/finance/reports") }, kind = BtnKind.Ghost)
    }
}

@Composable
private fun PayButton(id: String, reload: () -> Unit) {
    val g = LocalGraph.current
    val act = rememberAction()
    Chip(if (act.busy) "…" else t("Paid", "দিয়েছি"), false, { act { g.api.post("/finance/bills/$id/pay", body("log" to true)); reload() } })
}

// ---- Health -------------------------------------------------------------------------------------------------

@Composable
fun HealthHub() = Hub(t("Health", "স্বাস্থ্য"), listOf(t("Medicines", "ওষুধ"), t("Doctor visits", "ডাক্তার"), t("Readings", "রিডিং"), t("Care", "যত্ন"))) { tab ->
    when (tab) {
        0 -> Medicines()
        1 -> Visits()
        2 -> ResList(app.dayscore.feature.res.RES.getValue("vitals"))
        else -> CareLinks()
    }
}

/** The less frequent health tools, one tap each: sick days, the period cycle, pregnancy and children. */
@Composable
private fun CareLinks() {
    val nav = LocalNav.current
    val male = LocalGraph.current.session.current?.get("profile")?.get("settings").str("gender")?.uppercase() == "MALE"
    Card {
    ListRow(t("Feeling unwell", "অসুস্থ বোধ করছি"), t("A rest plan, check-ins and when to see a doctor", "বিশ্রামের পরিকল্পনা, খোঁজ নেওয়া আর কখন ডাক্তার দেখাবেন"), R.drawable.ic_thermometer, onClick = { nav.navigate(app.dayscore.nav.Tool("sick")) })
    if (!male) ListRow(t("Period cycle", "মাসিক চক্র"), t("Private tracking and a lighter plan on hard days", "গোপন ট্র্যাকিং, কঠিন দিনে হালকা পরিকল্পনা"), R.drawable.ic_droplet, onClick = { nav.navigate(app.dayscore.nav.Tool("cycle")) })
    if (!male) ListRow(t("Pregnancy", "গর্ভাবস্থা"), t("Week by week care and check-ups", "সপ্তাহে সপ্তাহে যত্ন ও চেকআপ"), R.drawable.ic_heart, onClick = { nav.navigate(app.dayscore.nav.Tool("pregnancy")) })
    ListRow(t("Children", "সন্তান"), t("Vaccines, growth and milestones", "টিকা, বৃদ্ধি ও মাইলফলক"), R.drawable.ic_users, onClick = { nav.navigate(app.dayscore.nav.Tool("kids")) })
    }
}

@Composable
private fun Medicines() {
    val g = LocalGraph.current
    val nav = LocalNav.current
    val lang = LocalLang.current
    val c = Theme.c
    val l = rememberGet("/health/medicines")
    val scope = rememberCoroutineScope()
    val local = remember { mutableStateMapOf<String, String>() }
    LoadView(l) { d ->
        val items = d["items"].objs
        val adh = d["adherence"].int("percent")
        if (adh != null) {
            Card(color = c.mintSoft) { Tx(t("Taken on time (30 days)", "সময়মতো খাওয়া (৩০ দিন)"), Theme.type.caption, color = c.text2); Tx(num(adh) + "%", Theme.type.display) }
            Gap(Ds.s4)
        }
        if (items.isEmpty()) Card { Tx(t("No medicines yet. Add one and we'll remind you at each time.", "এখনো কোনো ওষুধ নেই। যোগ করলে প্রতিটি সময়ে মনে করিয়ে দেব।"), Theme.type.body, color = c.text2) }
        items.forEach { m ->
            val id = m.str("id") ?: return@forEach
            Card(Modifier.padding(bottom = 10.dp), color = if (m.bool("active") == false) c.surface2 else c.surface) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Box(Modifier.size(40.dp).clip(RoundedCornerShape(Ds.rMd)).background(c.accentSoft), contentAlignment = Alignment.Center) { Ic(R.drawable.ic_pill, size = 20.dp) }
                    HGap(Ds.s3)
                    Column(Modifier.weight(1f)) {
                        Tx(listOfNotNull(m.str("name"), m.str("strength")).joinToString(" "), Theme.type.title)
                        val left = m.int("daysLeft")
                        Tx(listOfNotNull(m.str("generic"), left?.let { t("$it days left", "${num(it)} দিনের বাকি") }, m.str("until")?.let { t("until ", "চলবে ") + longDate(it, lang) }).joinToString(" · "),
                            Theme.type.caption, color = if (m.bool("low") == true) c.danger else c.text2)
                    }
                }
                val doses = m["doses"].objs.filter { it.str("status") != "OFF" }
                if (doses.isNotEmpty() && m.bool("active") != false) {
                    Gap(Ds.s3)
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        doses.forEach { ds ->
                            val slot = ds.str("slot") ?: ""
                            val st = local["$id/$slot"] ?: ds.str("status")
                            val taken = st == "TAKEN"
                            Column(
                                Modifier.weight(1f).clip(RoundedCornerShape(Ds.rMd)).background(if (taken) c.brand else c.surface2).clickable(role = Role.Checkbox) {
                                    val next = if (taken) "UNDO" else "TAKEN"
                                    local["$id/$slot"] = if (taken) "PENDING" else "TAKEN"
                                    scope.launch { runCatching { g.api.sendOrQueue("POST", "/health/medicines/$id/dose", body("slot" to slot, "status" to next)) }.onFailure { local.remove("$id/$slot") } }
                                }.padding(vertical = 8.dp),
                                horizontalAlignment = Alignment.CenterHorizontally,
                            ) {
                                Tx(slotName(slot, ds.str("time"), lang), Theme.type.caption, color = if (taken) c.onBrand else c.text)
                                Tx(if (taken) t("Taken", "খেয়েছি") else foodName(ds.str("food"), lang), Theme.type.caption, color = if (taken) c.onBrand else c.text2)
                            }
                        }
                    }
                }
            }
        }
        Gap(Ds.s3)
        Btn(t("Add medicine", "ওষুধ যোগ করুন"), { nav.navigate(MedicineAdd) }, kind = BtnKind.Secondary, icon = R.drawable.ic_plus)
        Gap(Ds.s3)
        Tx(t("DayScore never suggests a dose. Follow your doctor.", "ডে-স্কোর কখনো ডোজ বলে দেয় না। ডাক্তারের কথা মানুন।"), Theme.type.caption, color = c.text3)
    }
}

fun slotName(k: String, time: String?, lang: String) = when (k) {
    "MORNING" -> if (lang == "en") "Morning" else "সকাল"; "NOON" -> if (lang == "en") "Noon" else "দুপুর"; "NIGHT" -> if (lang == "en") "Night" else "রাত"
    else -> clock(time ?: (k.drop(1).chunked(2).joinToString(":")), lang)
}
fun foodName(k: String?, lang: String) = when (k) { "BEFORE" -> if (lang == "en") "before food" else "খাওয়ার আগে"; "AFTER" -> if (lang == "en") "after food" else "খাওয়ার পরে"; else -> if (lang == "en") "any time" else "যেকোনো সময়" }

/** Add a medicine by name: which times of day, before or after food, for how many days, and pills in hand. */
@Composable
fun MedicineAddScreen() {
    val g = LocalGraph.current
    val nav = LocalNav.current
    val c = Theme.c
    var name by rememberSaveable { mutableStateOf("") }
    var strength by rememberSaveable { mutableStateOf("") }
    var slots by rememberSaveable { mutableStateOf(setOf("MORNING", "NIGHT")) }
    var food by rememberSaveable { mutableStateOf("AFTER") }
    var days by rememberSaveable { mutableStateOf("") }
    var pills by rememberSaveable { mutableStateOf("") }
    val act = rememberAction()
    Column(Modifier.background(c.page)) {
        app.dayscore.ui.components.AppBar(t("Add medicine", "ওষুধ যোগ করুন"), onBack = { nav.popBackStack() })
        Column(Modifier.weight(1f).padding(horizontal = Ds.s4).verticalScroll(rememberScrollState())) {
            Field(name, { name = it }, t("Medicine name", "ওষুধের নাম"), placeholder = "Napa")
            Gap(Ds.s4); Field(strength, { strength = it }, t("Strength (optional)", "মাত্রা (ঐচ্ছিক)"), placeholder = "500 mg")
            SectionTitle(t("When", "কখন"))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                listOf("MORNING" to t("Morning", "সকাল"), "NOON" to t("Noon", "দুপুর"), "NIGHT" to t("Night", "রাত")).forEach { (k, v) ->
                    Chip(v, k in slots, { slots = if (k in slots) slots - k else slots + k })
                }
            }
            SectionTitle(t("With food", "খাবারের সাথে"))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                listOf("BEFORE" to t("Before", "আগে"), "AFTER" to t("After", "পরে"), "ANY" to t("Any time", "যেকোনো")).forEach { (k, v) -> Chip(v, food == k, { food = k }) }
            }
            Gap(Ds.s4); Field(days, { days = it.filter(Char::isDigit) }, t("For how many days (empty = no end)", "কত দিন (খালি = চলতে থাকবে)"), type = KeyboardType.Number)
            Gap(Ds.s4); Field(pills, { pills = it.filter(Char::isDigit) }, t("Pills in hand (for refill alerts)", "হাতে কয়টি আছে (ফুরানোর আগে জানাতে)"), type = KeyboardType.Number)
            act.error?.let { Gap(Ds.s3); Tx(it, Theme.type.small, color = c.danger) }
            Gap(Ds.s6)
        }
        Box(Modifier.padding(Ds.s4)) {
            Btn(t("Save", "সেভ করুন"), {
                act {
                    val sch = kotlinx.serialization.json.buildJsonObject {
                        put("slots", kotlinx.serialization.json.JsonArray(slots.map { k -> body("key" to k, "food" to food) }))
                        days.toIntOrNull()?.let { put("days", kotlinx.serialization.json.JsonPrimitive(it)) }
                    }
                    g.api.post("/health/medicines", body("name" to name.trim(), "strength" to strength.ifBlank { null }, "schedule" to sch, "pillsLeft" to pills.toIntOrNull(), "confirmed" to true))
                    nav.popBackStack()
                }
            }, busy = act.busy, enabled = name.isNotBlank() && slots.isNotEmpty())
        }
    }
}

@Composable
private fun Visits() {
    val nav = LocalNav.current
    val lang = LocalLang.current
    val c = Theme.c
    val l = rememberGet("/health/visits")
    LoadView(l) { d ->
        val list = d.objs
        if (list.isEmpty()) Card { Tx(t("Keep each visit: why you went, questions to ask, what the doctor said.", "প্রতিটি ভিজিট রাখুন: কেন গেলেন, কী জিজ্ঞেস করবেন, ডাক্তার কী বললেন।"), Theme.type.body, color = c.text2) }
        else Card(padding = PaddingValues(vertical = 4.dp)) {
            list.forEach { v -> ListRow(v.str("doctor")?.ifBlank { null } ?: v.str("reason")?.ifBlank { null } ?: t("Visit", "ভিজিট"), listOfNotNull(longDate(v.str("date"), lang), v.str("place")?.ifBlank { null }).joinToString(" · "), R.drawable.ic_calendar, { nav.navigate(VisitEdit(v.str("id"))) }) }
        }
        Gap(Ds.s3)
        Btn(t("Add visit", "ভিজিট যোগ করুন"), { nav.navigate(VisitEdit()) }, kind = BtnKind.Secondary, icon = R.drawable.ic_plus)
    }
}

/** One doctor visit: date, doctor, place, reason, questions to ask, notes, next visit. */
@Composable
fun VisitEditScreen(id: String?) {
    val g = LocalGraph.current
    val nav = LocalNav.current
    val c = Theme.c
    val lang = LocalLang.current
    val v = id?.let { i -> g.api.cached("/health/visits").objs.firstOrNull { it.str("id") == i } }
    var date by rememberSaveable { mutableStateOf(v.str("date") ?: LocalDate.now().toString()) }
    var doctor by rememberSaveable { mutableStateOf(v.str("doctor") ?: "") }
    var place by rememberSaveable { mutableStateOf(v.str("place") ?: "") }
    var reason by rememberSaveable { mutableStateOf(v.str("reason") ?: "") }
    var qs by rememberSaveable { mutableStateOf(v?.get("questions").objs.mapNotNull { it.str("q") }.joinToString("\n")) }
    var notes by rememberSaveable { mutableStateOf(v.str("notes") ?: "") }
    val act = rememberAction()
    val del = rememberAction()
    Column(Modifier.background(c.page)) {
        app.dayscore.ui.components.AppBar(if (id == null) t("New visit", "নতুন ভিজিট") else t("Visit", "ভিজিট"), onBack = { nav.popBackStack() })
        Column(Modifier.weight(1f).padding(horizontal = Ds.s4).verticalScroll(rememberScrollState())) {
            app.dayscore.ui.components.DateField(date, { date = it }, t("Date", "তারিখ"))
            Gap(Ds.s4); Field(doctor, { doctor = it }, t("Doctor", "ডাক্তার"))
            Gap(Ds.s4); Field(place, { place = it }, t("Hospital or chamber", "হাসপাতাল বা চেম্বার"))
            Gap(Ds.s4); Field(reason, { reason = it }, t("Why you're going", "কেন যাচ্ছেন"))
            Gap(Ds.s4); Field(qs, { qs = it }, t("Questions to ask (one per line)", "যা জিজ্ঞেস করবেন (প্রতি লাইনে একটি)"), lines = 3)
            Gap(Ds.s4); Field(notes, { notes = it }, t("What the doctor said", "ডাক্তার কী বললেন"), lines = 3)
            if (id != null) { Gap(Ds.s4); Btn(t("Delete", "মুছে ফেলুন"), { del { g.api.delete("/health/visits/$id"); nav.popBackStack() } }, kind = BtnKind.Danger, busy = del.busy) }
            Gap(Ds.s6)
        }
        act.error?.let { Tx(it, Theme.type.small, Modifier.padding(start = Ds.s4, end = Ds.s4, top = Ds.s3), color = c.danger) }
        Box(Modifier.padding(Ds.s4)) {
            Btn(t("Save", "সেভ করুন"), {
                act {
                    val b = body("date" to date.trim(), "doctor" to doctor, "place" to place, "reason" to reason, "notes" to notes,
                        "questions" to kotlinx.serialization.json.JsonArray(qs.lines().filter { it.isNotBlank() }.map { kotlinx.serialization.json.JsonPrimitive(it.trim()) }))
                    if (id == null) g.api.post("/health/visits", b) else g.api.patch("/health/visits/$id", b)
                    nav.popBackStack()
                }
            }, busy = act.busy, enabled = listOf(doctor, place, reason, qs, notes).any { it.isNotBlank() })
        }
    }
}

// ---- Mind & focus -----------------------------------------------------------------------------------------

@Composable
fun MindHub() = Hub(t("Mind & focus", "মন ও মনোযোগ"), listOf(t("Mood", "মন"), t("Focus", "মনোযোগ"), t("Sleep", "ঘুম"))) { tab ->
    when (tab) { 0 -> MoodTab(); 1 -> FocusTab(); else -> SleepTab() }
}

@Composable
private fun MoodTab() {
    val nav = LocalNav.current
    val lang = LocalLang.current
    val c = Theme.c
    val l = rememberGet("/mind")
    LoadView(l) { d ->
        val hist = d["history"].objs
        Card {
            Tx(t("Last 30 days", "গত ৩০ দিন"), Theme.type.title); Gap(Ds.s3)
            if (hist.isEmpty()) Tx(t("Nothing logged yet. Tell us how you feel today in one tap.", "এখনো মনের কথা লেখা হয়নি। আজ কেমন আছেন, এক চাপে জানান।"), Theme.type.body, color = c.text2)
            else Bars(hist.takeLast(14).map { (it.int("mood") ?: 3) * 20 }, hist.takeLast(14).map { dayLetter(it.str("date") ?: "", lang) })
        }
        Gap(Ds.s3)
        Btn(t("How do I feel now?", "এখন মন কেমন?"), { nav.navigate(MoodLog) }, icon = R.drawable.ic_smile)
        if (d.bool("showSupport") == true) {
            SectionTitle(t("You've had a hard few days", "কয়েকটা দিন কঠিন গেছে"))
            Card(color = c.accentSoft) {
                Tx(t("Talking helps. These are free and kind.", "কথা বললে হালকা লাগে। এগুলো বিনামূল্যে, সহানুভূতিশীল।"), Theme.type.body)
                d["help"].objs.forEach { h -> Gap(Ds.s2); Tx(h["name"].loc(lang) + " · " + (h.str("phone") ?: ""), Theme.type.title) }
            }
        }
        val noted = hist.reversed().filter { !it.str("note").isNullOrBlank() }.take(10)
        if (noted.isNotEmpty()) SectionTitle(t("Notes", "নোট"))
        noted.forEach { m ->
            Card(Modifier.padding(bottom = 8.dp)) { Tx(longDate(m.str("date"), lang), Theme.type.caption, color = c.text2); Tx(m.str("note") ?: "", Theme.type.body) }
        }
    }
}

/** One timer for focus and study. Finished minutes are saved as a study session. */
@Composable
private fun FocusTab() {
    val g = LocalGraph.current
    val c = Theme.c
    val lang = LocalLang.current
    var minutes by rememberSaveable { mutableIntStateOf(25) }
    var left by rememberSaveable { mutableIntStateOf(25 * 60) }
    var running by rememberSaveable { mutableStateOf(false) }
    var subject by rememberSaveable { mutableStateOf("") }
    var saved by rememberSaveable { mutableStateOf(false) }
    LaunchedEffect(running) {
        while (running && left > 0) { delay(1000); left-- }
        if (running && left == 0) {
            running = false
            runCatching { g.api.sendOrQueue("POST", "/r/study", body("date" to LocalDate.now().toString(), "subject" to subject.ifBlank { if (lang == "en") "Focus" else "মনোযোগ" }, "minutes" to minutes, "kind" to "STUDY")) }
            saved = true
        }
    }
    Card(radius = Ds.rXl) {
        Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally) {
            Tx(digits("%02d:%02d".format(left / 60, left % 60), lang), Theme.type.display.copy(fontSize = Theme.type.display.fontSize * 1.6f, lineHeight = Theme.type.display.lineHeight * 1.5f))
            Progress(1f - left / (minutes * 60f))
            Gap(Ds.s4)
            if (!running && left == minutes * 60) Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                listOf(15, 25, 45, 60).forEach { m -> Chip(t("$m min", "${num(m)} মি"), minutes == m, { minutes = m; left = m * 60 }) }
            }
        }
    }
    Gap(Ds.s4)
    Field(subject, { subject = it }, t("What are you focusing on?", "কিসে মন দিচ্ছেন?"))
    Gap(Ds.s4)
    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        Btn(if (running) t("Pause", "থামান") else t("Start", "শুরু"), { running = !running; saved = false }, Modifier.weight(1f), icon = if (running) R.drawable.ic_pause else R.drawable.ic_play)
        Btn(t("Reset", "আবার"), { running = false; left = minutes * 60 }, Modifier.weight(1f), kind = BtnKind.Secondary)
    }
    if (saved) { Gap(Ds.s3); Tx(t("Well done. Saved to your study log.", "দারুণ! পড়াশোনার খাতায় রাখা হলো।"), Theme.type.body, color = c.mint) }
    SectionTitle(t("Sessions", "সেশন"))
    ResList(app.dayscore.feature.res.RES.getValue("study"))
}

@Composable
private fun SleepTab() {
    val g = LocalGraph.current
    val lang = LocalLang.current
    val c = Theme.c
    val l = rememberGet("/sleep")
    var bed by rememberSaveable { mutableStateOf("23:00") }
    var wake by rememberSaveable { mutableStateOf("06:30") }
    var pick by rememberSaveable { mutableStateOf<String?>(null) }
    val act = rememberAction()
    LoadView(l) { d ->
        Card(color = c.inverse) {
            Tx(t("Average this week", "এই সপ্তাহের গড়"), Theme.type.caption, color = c.onBrand.copy(alpha = .7f))
            val avg = d.dbl("avgHours") ?: 0.0
            Tx(if (avg == 0.0) t("Not logged yet", "এখনো লেখা হয়নি") else t("$avg hours", "${digits(avg.toString(), lang)} ঘণ্টা"), Theme.type.display, color = c.onBrand)
            Gap(Ds.s3)
            val nights = d["nights"].objs
            if (nights.isNotEmpty()) Bars(nights.map { ((it.dbl("hours") ?: 0.0) * 10).toInt() }, nights.map { dayLetter(it.str("date") ?: "", lang) }, color = c.brand, max = 100)
        }
        SectionTitle(t("Last night", "গত রাত"))
        Card(padding = PaddingValues(vertical = 4.dp)) {
            ListRow(t("Went to bed", "ঘুমাতে গেলাম"), icon = R.drawable.ic_moon, onClick = { pick = "bed" }, trailing = { Tx(clock(bed, lang), Theme.type.title, color = c.brand) })
            ListRow(t("Woke up", "উঠলাম"), icon = R.drawable.ic_sunrise, onClick = { pick = "wake" }, trailing = { Tx(clock(wake, lang), Theme.type.title, color = c.brand) })
        }
        Gap(Ds.s3)
        Btn(t("Save sleep", "ঘুম সেভ করুন"), { act { g.api.put("/sleep", body("bedTime" to bed, "wakeTime" to wake)); l.reload() } }, busy = act.busy)
        pick?.let { w -> TimePick(if (w == "bed") bed else wake, { if (w == "bed") bed = it else wake = it }) { pick = null } }
    }
}

// ---- Food ---------------------------------------------------------------------------------------------------

@Composable
fun FoodHub() = Hub(t("Food", "খাবার"), listOf(t("Today", "আজ"), t("Meal plan", "খাবারের পরিকল্পনা"), t("Diet chart", "ডায়েট চার্ট"))) { tab ->
    when (tab) {
        0 -> FoodToday()
        1 -> ResList(app.dayscore.feature.res.RES.getValue("meals"), query = "?from=" + LocalDate.now() + "&to=" + LocalDate.now().plusDays(6))
        else -> {
            val nav = LocalNav.current
            Card { Tx(t("A personal diet chart from your body and goals, ready to print.", "আপনার শরীর ও লক্ষ্য অনুযায়ী ডায়েট চার্ট, প্রিন্টের জন্য তৈরি।"), Theme.type.body, color = Theme.c.text2) }
            Gap(Ds.s3); Btn(t("Open diet chart", "ডায়েট চার্ট খুলুন"), { openLink(nav, "/diet") })
        }
    }
}

@Composable
private fun FoodToday() {
    val g = LocalGraph.current
    val lang = LocalLang.current
    val c = Theme.c
    val water = rememberGet("/water")
    val food = rememberGet("/food-log")
    var glasses by remember(water.data) { mutableIntStateOf(water.data.int("glasses") ?: 0) }
    val goal = water.data.int("goal") ?: 8
    val scope = rememberCoroutineScope()
    Card(color = c.mintSoft) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Tx(t("Water", "পানি"), Theme.type.caption, color = c.text2)
                Tx(t("$glasses of $goal glasses", "${num(goal)} গ্লাসের মধ্যে ${num(glasses)}"), Theme.type.h2)
            }
            Btn("−", { if (glasses > 0) { glasses--; scope.launch { runCatching { g.api.sendOrQueue("PUT", "/water", body("glasses" to glasses)) } } } }, Modifier.size(52.dp), kind = BtnKind.Secondary)
            HGap(8.dp)
            Btn("+", { glasses++; scope.launch { runCatching { g.api.sendOrQueue("PUT", "/water", body("glasses" to glasses)) } } }, Modifier.size(52.dp))
        }
        Gap(Ds.s3); Progress(glasses / goal.toFloat().coerceAtLeast(1f))
    }
    SectionTitle(t("What I ate", "আজ যা খেলাম"))
    var title by rememberSaveable { mutableStateOf("") }
    var grams by rememberSaveable { mutableStateOf("") }
    var slot by rememberSaveable { mutableStateOf(when (java.time.LocalTime.now().hour) { in 4..10 -> "BREAKFAST"; in 11..15 -> "LUNCH"; in 16..18 -> "SNACK"; else -> "DINNER" }) }
    val act = rememberAction()
    LoadView(food) { d ->
        val target = d.int("target")
        Card {
            Row { Tx(t("Calories", "ক্যালরি"), Theme.type.body, Modifier.weight(1f)); Tx(num(d.int("kcal") ?: 0) + (target?.let { " / " + num(it) } ?: ""), Theme.type.title) }
            if (target != null) { Gap(6.dp); Progress((d.int("kcal") ?: 0) / target.toFloat()) }
            d["logs"].objs.forEach { x -> Gap(Ds.s2); Row { Tx(x.str("title") ?: "", Theme.type.body, Modifier.weight(1f)); Tx(mealName(x.str("slot"), lang) + " · " + num(x.int("kcal") ?: 0), Theme.type.caption, color = c.text2) } }
        }
    }
    Gap(Ds.s3)
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        listOf("BREAKFAST", "LUNCH", "SNACK", "DINNER").forEach { k -> Chip(mealName(k, lang), slot == k, { slot = k }) }
    }
    Gap(Ds.s3)
    Field(title, { title = it }, t("Food", "খাবার"), placeholder = t("e.g. Rice and fish", "যেমন: ভাত-মাছ"))
    Gap(Ds.s3)
    Field(grams, { grams = it.filter(Char::isDigit) }, t("About how many grams", "আনুমানিক কত গ্রাম"), type = KeyboardType.Number)
    act.error?.let { Gap(6.dp); Tx(it, Theme.type.small, color = c.danger) }
    Gap(Ds.s3)
    Btn(t("Add food", "খাবার যোগ করুন"), { act { g.api.post("/food-log", body("title" to title.trim(), "grams" to (grams.toIntOrNull() ?: 200), "slot" to slot)); title = ""; grams = ""; food.reload() } }, busy = act.busy, enabled = title.isNotBlank())
}

// ---- Fitness --------------------------------------------------------------------------------------------------

@Composable
fun FitnessHub() = Hub(t("Fitness", "ফিটনেস"), listOf(t("Today", "আজ"), t("Routines", "রুটিন"), t("Log", "খাতা"))) { tab ->
    when (tab) {
        0 -> FitnessToday()
        1 -> Routines("EXERCISE")
        else -> ResList(app.dayscore.feature.res.RES.getValue("workouts"))
    }
}

@Composable
private fun FitnessToday() {
    val g = LocalGraph.current
    val lang = LocalLang.current
    val c = Theme.c
    val nav = LocalNav.current
    val l = rememberGet("/fitness")
    var typed by rememberSaveable { mutableStateOf("") }
    val act = rememberAction()
    LoadView(l) { d ->
        val steps = d["today"].int("steps") ?: 0
        val goal = d["today"].int("goal") ?: 6000
        Card(color = c.brandSoft, radius = Ds.rXl) {
            Tx(t("Steps today", "আজকের হাঁটা"), Theme.type.caption, color = c.text2)
            Tx(num(steps) + " / " + num(goal), Theme.type.display)
            Gap(6.dp); Progress(steps / goal.toFloat())
            val week = d["steps"].objs.takeLast(7)
            if (week.isNotEmpty()) { Gap(Ds.s3); Bars(week.map { (it.int("steps") ?: 0) * 100 / goal.coerceAtLeast(1) }, week.map { dayLetter(it.str("date") ?: "", lang) }) }
        }
        Gap(Ds.s3)
        Row(verticalAlignment = Alignment.Bottom, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Field(typed, { typed = it.filter(Char::isDigit) }, t("Enter steps", "হাঁটার সংখ্যা লিখুন"), Modifier.weight(1f), type = KeyboardType.Number)
            Btn(t("Save", "সেভ"), { act { g.api.post("/steps", body("steps" to (typed.toIntOrNull() ?: 0), "source" to "MANUAL")); typed = ""; l.reload() } }, Modifier.size(width = 96.dp, height = 52.dp), busy = act.busy, enabled = typed.isNotBlank())
        }
        Gap(Ds.s4)
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            StatTile(t("Sessions this week", "এ সপ্তাহে সেশন"), num(d.int("sessionsWeek") ?: 0), R.drawable.ic_flame, c.accentSoft, Modifier.weight(1f))
            StatTile(t("Gym", "জিম"), t("Open", "খুলুন"), R.drawable.ic_dumbbell, c.surface, Modifier.weight(1f)) { openLink(nav, "/gym") }
        }
        SectionTitle(t("Programs", "প্রোগ্রাম"), t("See all", "সব দেখুন")) { openLink(nav, "/programs") }
        Card { Tx(t("Step-by-step plans for weeks, from walking to strength.", "হাঁটা থেকে শক্তি পর্যন্ত, সপ্তাহ ধরে ধাপে ধাপে পরিকল্পনা।"), Theme.type.body, color = c.text2) }
    }
}

/** Guided routines of one type (exercise, breathing, stretching); each opens the player. */
@Composable
fun Routines(type: String) {
    val nav = LocalNav.current
    val lang = LocalLang.current
    val c = Theme.c
    val l = rememberGet("/routines?type=$type")
    LoadView(l) { d ->
        d.objs.forEach { r ->
            val red = r["safety"].str("level") == "RED"
            Card(Modifier.padding(bottom = 10.dp), onClick = { nav.navigate(Player(r.str("slug") ?: "")) }) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Box(Modifier.size(44.dp).clip(RoundedCornerShape(Ds.rMd)).background(if (red) c.dangerSoft else c.brandSoft), contentAlignment = Alignment.Center) { Ic(R.drawable.ic_play, tint = if (red) c.danger else c.brand, size = 20.dp) }
                    HGap(Ds.s3)
                    Column(Modifier.weight(1f)) {
                        Tx(r["title"].loc(lang), Theme.type.title)
                        Tx(t("${r.int("durationMin") ?: 10} min · ${r.int("steps") ?: 0} steps", "${num(r.int("durationMin") ?: 10)} মিনিট · ${num(r.int("steps") ?: 0)} ধাপ") +
                            if (red) t(" · not for you now", " · এখন আপনার জন্য নয়") else "", Theme.type.caption, color = if (red) c.danger else c.text2)
                    }
                }
            }
        }
    }
}

// ---- Family & trips (first build: open the parts in turn) -----------------------------------------------------

@Composable
fun FamilyHub() = Hub(t("Family", "পরিবার"), listOf(t("Household", "সংসার"), t("Dates", "দিনগুলো"))) { tab ->
    when (tab) {
        0 -> FamilyHousehold()
        else -> ResList(app.dayscore.feature.res.RES.getValue("dates"))
    }
}

@Composable
fun TripsHub() = TripsScreen()


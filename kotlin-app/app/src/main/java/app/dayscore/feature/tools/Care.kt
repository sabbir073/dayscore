package app.dayscore.feature.tools

import android.content.Intent
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.width
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.core.net.toUri
import app.dayscore.LocalGraph
import app.dayscore.R
import app.dayscore.core.net.arr
import app.dayscore.core.net.bool
import app.dayscore.core.net.body
import app.dayscore.core.net.dbl
import app.dayscore.core.net.get
import app.dayscore.core.net.int
import app.dayscore.core.net.loc
import app.dayscore.core.net.obj
import app.dayscore.core.net.objs
import app.dayscore.core.net.str
import app.dayscore.core.util.clock
import app.dayscore.core.util.digits
import app.dayscore.core.util.longDate
import app.dayscore.nav.LocalNav
import app.dayscore.nav.Tool
import app.dayscore.ui.components.Btn
import app.dayscore.ui.components.BtnKind
import app.dayscore.ui.components.Card
import app.dayscore.ui.components.Chip
import app.dayscore.ui.components.DateField
import app.dayscore.ui.components.Field
import app.dayscore.ui.components.Gap
import app.dayscore.ui.components.Hub
import app.dayscore.ui.components.ListRow
import app.dayscore.ui.components.LoadView
import app.dayscore.ui.components.Progress
import app.dayscore.ui.components.SectionTitle
import app.dayscore.ui.components.StateView
import app.dayscore.ui.components.Toggle
import app.dayscore.ui.components.ToggleRow
import app.dayscore.ui.components.Tx
import app.dayscore.ui.components.rememberAction
import app.dayscore.ui.components.rememberGet
import app.dayscore.ui.theme.Ds
import app.dayscore.ui.theme.LocalLang
import app.dayscore.ui.theme.Theme
import app.dayscore.ui.theme.num
import app.dayscore.ui.theme.t
import java.time.LocalDate

private fun today() = LocalDate.now().toString()
private fun daysAgo(n: Long) = LocalDate.now().minusDays(n).toString()
private val DATE = Regex("""\d{4}-\d{2}-\d{2}""")

/** A soft notice card with a coloured edge: used for doctor advice and red flags. */
@Composable
private fun Notice(title: String, text: String?, danger: Boolean = false, action: (@Composable () -> Unit)? = null) {
    val c = Theme.c
    Card(Modifier.fillMaxWidth(), color = if (danger) c.dangerSoft else c.accentSoft) {
        Tx(title, Theme.type.title, color = if (danger) c.danger else c.text)
        if (!text.isNullOrBlank()) { Gap(Ds.s1); Tx(text, Theme.type.body, color = c.text2) }
        if (action != null) { Gap(Ds.s3); action() }
    }
}

@Composable
private fun CallBtn(number: String, label: String) {
    val ctx = LocalContext.current
    Btn(label, { ctx.startActivity(Intent(Intent.ACTION_DIAL, "tel:$number".toUri())) }, kind = BtnKind.Danger, icon = R.drawable.ic_phone)
}

/** Bulleted list of localised lines. */
@Composable
private fun Lines(items: List<kotlinx.serialization.json.JsonElement>, lang: String) {
    items.forEach { Tx("•  " + it.loc(lang), Theme.type.body, color = Theme.c.text2) ; Gap(Ds.s1) }
}

private fun ageText(months: Int, lang: String): String {
    val y = months / 12; val m = months % 12
    val en = when { y == 0 -> "$m months"; m == 0 -> "$y yr"; else -> "$y yr $m mo" }
    val bn = when { y == 0 -> "$m মাস"; m == 0 -> "$y বছর"; else -> "$y বছর $m মাস" }
    return app.dayscore.core.util.digits(if (lang == "en") en else bn, lang)
}

// ---------------------------------------------------------------------------------------------------------------------
// Children
// ---------------------------------------------------------------------------------------------------------------------

/** Every child in one list: age, the next vaccine, growth check and this month's milestones. */
@Composable
fun KidsScreen() {
    val g = LocalGraph.current
    val nav = LocalNav.current
    val lang = LocalLang.current
    val c = Theme.c
    val l = rememberGet("/kids")
    val act = rememberAction()
    var adding by rememberSaveable { mutableStateOf(false) }
    var name by rememberSaveable { mutableStateOf("") }
    var birth by rememberSaveable { mutableStateOf("") }
    var sex by rememberSaveable { mutableStateOf("") }
    Hub(t("Children", "সন্তান"), emptyList()) {
        LoadView(l) { d ->
            val kids = d["children"].objs
            if (kids.isEmpty() && !adding) {
                StateView(t("Add your child", "সন্তানের তথ্য দিন"), t("Track vaccines on the national schedule, growth on WHO charts and each month's milestones.", "জাতীয় সূচিতে টিকা, WHO চার্টে বৃদ্ধি আর প্রতি মাসের মাইলফলক দেখুন।"), R.drawable.ic_heart, t("Add a child", "সন্তান যোগ করুন"), { adding = true })
            }
            kids.forEach { k ->
                val id = k.str("id") ?: return@forEach
                Card(Modifier.fillMaxWidth(), onClick = { nav.navigate(Tool("kid:$id")) }) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Tx(k.str("name") ?: "", Theme.type.title)
                            Tx(if (k.bool("needsSetup") == true) t("Add the birth date to start", "শুরু করতে জন্মতারিখ দিন") else ageText(k.int("ageMonths") ?: 0, lang), Theme.type.caption, color = c.text2)
                        }
                        val od = k.int("overdue") ?: 0
                        if (od > 0) Tx(t("${num(od)} vaccine late", "${num(od)}টি টিকা বাকি"), Theme.type.caption, color = c.danger)
                    }
                    k["nextVaccine"]?.let { v ->
                        Gap(Ds.s2)
                        ListRow(v["name"].loc(lang), t("Due ", "তারিখ ") + longDate(v.str("due"), lang), R.drawable.ic_shield_check, onClick = null)
                    }
                    k["milestones"]?.let { m ->
                        val of = m.int("of") ?: 0
                        if (of > 0) {
                            Gap(Ds.s2)
                            Tx(t("Milestones this stage: ${num(m.int("done") ?: 0)} of ${num(of)}", "এই ধাপের মাইলফলক: ${num(of)}টির ${num(m.int("done") ?: 0)}টি"), Theme.type.caption, color = c.text2)
                            Gap(Ds.s1); Progress((m.int("done") ?: 0).toFloat() / of, c.mint)
                        }
                    }
                }
                Gap(Ds.s3)
            }
            if (adding) {
                SectionTitle(t("Add a child", "সন্তান যোগ করুন"))
                Field(name, { name = it }, t("Name", "নাম"))
                Gap(Ds.s2)
                DateField(birth, { birth = it }, t("Birth date", "জন্মতারিখ"), year = true)
                Gap(Ds.s2)
                Row(horizontalArrangement = Arrangement.spacedBy(Ds.s2)) {
                    Chip(t("Girl", "মেয়ে"), sex == "FEMALE", { sex = "FEMALE" })
                    Chip(t("Boy", "ছেলে"), sex == "MALE", { sex = "MALE" })
                }
                Gap(Ds.s3)
                Btn(t("Save", "সংরক্ষণ"), {
                    act { g.api.post("/kids", body("name" to name.trim(), "birthDate" to birth.trim(), "sex" to sex.ifBlank { null })); adding = false; name = ""; birth = ""; l.reload() }
                }, enabled = name.isNotBlank() && DATE.matches(birth.trim()), busy = act.busy)
                act.error?.let { Tx(it, Theme.type.caption, color = c.danger) }
            } else if (kids.isNotEmpty()) {
                Btn(t("Add another child", "আরেকজন সন্তান যোগ করুন"), { adding = true }, kind = BtnKind.Secondary, icon = R.drawable.ic_plus)
            }
        }
    }
}

/** One child: vaccines, growth and milestones as three tabs. */
@Composable
fun KidScreen(id: String) {
    val tabs = listOf(t("Vaccines", "টিকা"), t("Growth", "বৃদ্ধি"), t("Milestones", "মাইলফলক"))
    val name = rememberGet("/kids").data?.get("children").objs.firstOrNull { it.str("id") == id }.str("name")
    Hub(name ?: t("Child", "সন্তান"), tabs) { tab ->
        when (tab) {
            0 -> KidVaccines(id)
            1 -> KidGrowth(id)
            else -> KidMilestones(id)
        }
    }
}

@Composable
private fun KidVaccines(id: String) {
    val g = LocalGraph.current
    val lang = LocalLang.current
    val c = Theme.c
    val l = rememberGet("/kids/$id/vaccines")
    val act = rememberAction()
    LoadView(l) { d ->
        if (d.bool("needsBirth") == true) { StateView(t("Birth date needed", "জন্মতারিখ দরকার"), t("Add the birth date to see when each vaccine is due.", "কোন টিকা কবে তা দেখতে জন্মতারিখ দিন।")); return@LoadView }
        val given = d.int("given") ?: 0; val of = d.int("of") ?: 0
        Tx(t("${num(given)} of ${num(of)} given", "${num(of)}টির ${num(given)}টি দেওয়া হয়েছে"), Theme.type.title)
        Gap(Ds.s2); Progress(if (of > 0) given.toFloat() / of else 0f, c.mint); Gap(Ds.s4)
        d["items"].objs.forEach { v ->
            val st = v.str("status") ?: ""
            val done = st == "GIVEN"
            val sub = when (st) {
                "GIVEN" -> t("Given ", "দেওয়া হয়েছে ") + longDate(v.str("givenOn"), lang)
                "OVERDUE" -> t("Late, due ", "দেরি হয়েছে, তারিখ ছিল ") + longDate(v.str("due"), lang)
                "DUE" -> t("Due now", "এখন দেওয়ার সময়")
                "CAMPAIGN" -> t("Campaign day ", "ক্যাম্পেইন ") + longDate(v.str("due"), lang)
                else -> longDate(v.str("due"), lang)
            }
            val vid = v.str("id") ?: return@forEach
            ToggleRow(v["name"].loc(lang), sub, done, { on ->
                act { if (on) g.api.post("/kids/$id/vaccines/$vid", body("givenOn" to today())) else g.api.delete("/kids/$id/vaccines/$vid"); l.reload() }
            }, icon = if (st == "OVERDUE") R.drawable.ic_circle_alert else R.drawable.ic_shield_check)
        }
        act.error?.let { Tx(it, Theme.type.caption, color = c.danger) }
    }
}

@Composable
private fun KidGrowth(id: String) {
    val g = LocalGraph.current
    val lang = LocalLang.current
    val c = Theme.c
    val l = rememberGet("/kids/$id/growth")
    val act = rememberAction()
    var w by rememberSaveable { mutableStateOf("") }
    var h by rememberSaveable { mutableStateOf("") }
    var hc by rememberSaveable { mutableStateOf("") }
    LoadView(l) { d ->
        d["alerts"].objs.forEach { a -> Notice(a["message"].loc(lang), null, danger = true); Gap(Ds.s3) }
        d.str("nextCheck")?.let { Tx(t("Next measure: ", "পরের মাপ: ") + longDate(it, lang), Theme.type.body, color = c.text2); Gap(Ds.s3) }
        val rs = d["readings"].objs
        if (rs.size >= 2) {
            val ws = rs.mapNotNull { it.dbl("weightKg") }
            if (ws.size >= 2) {
                val max = ws.max()
                SectionTitle(t("Weight over time", "সময়ের সাথে ওজন"))
                app.dayscore.ui.components.AreaChart(ws.map { ((it / max) * 100).toInt() }, Modifier.fillMaxWidth())
            }
        }
        SectionTitle(t("Readings", "মাপ"))
        if (rs.isEmpty()) Tx(t("No measurements yet.", "এখনও কোনো মাপ নেই।"), Theme.type.body, color = c.text2)
        rs.reversed().take(8).forEach { r ->
            val parts = listOfNotNull(r.dbl("weightKg")?.let { "$it kg" }, r.dbl("heightCm")?.let { "$it cm" }, r.dbl("headCm")?.let { t("head ", "মাথা ") + "$it cm" })
            ListRow(longDate(r.str("date"), lang), app.dayscore.core.util.digits(parts.joinToString(" · "), lang), R.drawable.ic_trending_up, onClick = null)
        }
        SectionTitle(t("Add today's measure", "আজকের মাপ যোগ করুন"))
        Row(horizontalArrangement = Arrangement.spacedBy(Ds.s2)) {
            Field(w, { w = it }, t("Weight kg", "ওজন কেজি"), Modifier.weight(1f), type = KeyboardType.Decimal)
            Field(h, { h = it }, t("Height cm", "উচ্চতা সেমি"), Modifier.weight(1f), type = KeyboardType.Decimal)
        }
        Gap(Ds.s2)
        Field(hc, { hc = it }, t("Head cm (optional)", "মাথার মাপ সেমি (ঐচ্ছিক)"), type = KeyboardType.Decimal)
        Gap(Ds.s3)
        Btn(t("Save", "সংরক্ষণ"), {
            act { g.api.post("/kids/$id/growth", body("date" to today(), "weightKg" to w.toDoubleOrNull(), "heightCm" to h.toDoubleOrNull(), "headCm" to hc.toDoubleOrNull())); w = ""; h = ""; hc = ""; l.reload() }
        }, enabled = w.toDoubleOrNull() != null || h.toDoubleOrNull() != null, busy = act.busy)
        act.error?.let { Tx(it, Theme.type.caption, color = c.danger) }
    }
}

@Composable
private fun KidMilestones(id: String) {
    val g = LocalGraph.current
    val lang = LocalLang.current
    val c = Theme.c
    val l = rememberGet("/kids/$id/milestones")
    val act = rememberAction()
    var show by rememberSaveable { mutableStateOf<Int?>(null) }
    LoadView(l) { d ->
        val bands = d["bands"].objs
        val cur = show ?: d.int("current") ?: bands.firstOrNull()?.int("band") ?: 0
        if (d["concern"].arr.isNotEmpty()) {
            Notice(t("Talk to a doctor", "ডাক্তারের সাথে কথা বলুন"), t("Some milestones from an earlier stage are not ticked yet. Every child grows at their own pace, but a check-up gives peace of mind.", "আগের ধাপের কিছু মাইলফলক এখনও হয়নি। প্রতিটি শিশু নিজের গতিতে বাড়ে, তবু একবার দেখিয়ে নিলে নিশ্চিন্ত থাকবেন।"))
            Gap(Ds.s3)
        }
        FlowRow(horizontalArrangement = Arrangement.spacedBy(Ds.s2), verticalArrangement = Arrangement.spacedBy(Ds.s2)) {
            bands.forEach { b -> val n = b.int("band") ?: 0; Chip(t("${num(n)} months", "${num(n)} মাস"), n == cur, { show = n }) }
        }
        Gap(Ds.s3)
        bands.firstOrNull { it.int("band") == cur }?.get("items").objs.forEach { m ->
            val mid = m.str("id") ?: return@forEach
            ToggleRow(m["text"].loc(lang), when (m.str("domain")) { "SOCIAL" -> t("Social", "মেলামেশা"); "LANGUAGE" -> t("Language", "কথা ও শোনা"); "THINKING" -> t("Thinking", "বোঝা"); "MOVEMENT" -> t("Movement", "নড়াচড়া"); else -> null }, m.bool("done") == true, { on ->
                act { g.api.post("/kids/$id/milestones/$mid", body("done" to on)); l.reload() }
            })
        }
        act.error?.let { Tx(it, Theme.type.caption, color = c.danger) }
    }
}

// ---------------------------------------------------------------------------------------------------------------------
// Sick-day care
// ---------------------------------------------------------------------------------------------------------------------

/** Two taps to start: what you feel and since when. Then a gentle day plan, check-ins and when to see a doctor. */
@Composable
fun SickCareScreen() {
    val g = LocalGraph.current
    val lang = LocalLang.current
    val c = Theme.c
    val l = rememberGet("/health/sick-care")
    val act = rememberAction()
    var feel by rememberSaveable { mutableStateOf("") }
    var since by rememberSaveable { mutableStateOf(0) }
    var temp by rememberSaveable { mutableStateOf("") }
    Hub(t("Feeling unwell", "অসুস্থ বোধ"), emptyList()) {
        LoadView(l) { d ->
            val active = d.bool("active") == true
            val watching = d.bool("watching") == true
            if (!active && !watching) {
                if (d.bool("recovering") == true) { Notice(t("Welcome back", "ফিরে আসায় স্বাগতম"), t("Your plan returns over two days, a little lighter.", "আপনার পরিকল্পনা দুই দিনে ধীরে ধীরে ফিরবে।")); Gap(Ds.s4) }
                Tx(t("What do you feel?", "কেমন লাগছে?"), Theme.type.title)
                Gap(Ds.s1)
                Tx(t("Your plan rests and your streak is kept safe while you get better.", "সুস্থ হওয়া পর্যন্ত পরিকল্পনা বিশ্রামে থাকবে, ধারা নিরাপদ থাকবে।"), Theme.type.body, color = c.text2)
                Gap(Ds.s3)
                FlowRow(horizontalArrangement = Arrangement.spacedBy(Ds.s2), verticalArrangement = Arrangement.spacedBy(Ds.s2)) {
                    d["guides"].objs.forEach { gd -> val gid = gd.str("id") ?: ""; Chip(gd["title"].loc(lang), feel == gid, { feel = gid }) }
                }
                SectionTitle(t("Since when?", "কবে থেকে?"))
                Row(horizontalArrangement = Arrangement.spacedBy(Ds.s2)) {
                    listOf(t("Today", "আজ"), t("Yesterday", "গতকাল"), t("2+ days", "২+ দিন")).forEachIndexed { i, s -> Chip(s, since == i, { since = i }) }
                }
                Gap(Ds.s4)
                Btn(t("Start sick-day care", "অসুস্থতার যত্ন শুরু করুন"), { act { g.api.post("/health/sick-care/start", body("feel" to feel, "since" to daysAgo(since.toLong()))); l.reload() } }, enabled = feel.isNotBlank(), busy = act.busy)
                act.error?.let { Tx(it, Theme.type.caption, color = c.danger) }
                return@LoadView
            }
            val ep = d["episode"]
            val gd = d["guide"]
            Card(Modifier.fillMaxWidth(), color = c.brandSoft) {
                Tx(gd["title"].loc(lang), Theme.type.title)
                Tx(if (watching) t("Watching for ${num(d.int("watchLeft") ?: 0)} more days", "আরও ${num(d.int("watchLeft") ?: 0)} দিন খেয়াল রাখছি") else t("Day ${num(ep.int("day") ?: 1)}", "দিন ${num(ep.int("day") ?: 1)}"), Theme.type.caption, color = c.text2)
                Gap(Ds.s1)
                Tx(if (watching) t("Exercise is back on. Start gently. Your streak is safe.", "ব্যায়াম আবার চালু। হালকাভাবে শুরু করুন। আপনার ধারাবাহিকতা ঠিক আছে।") else d["paused"].loc(lang), Theme.type.body, color = c.text2)
            }
            Gap(Ds.s3)
            d["safety"]?.let {
                Notice(t("Getting worse? Get help now", "অবস্থা খারাপ হচ্ছে? এখনই সাহায্য নিন"), t("If breathing is hard, there is bleeding, confusion or fainting, call 999 or go to the nearest hospital.", "শ্বাসকষ্ট, রক্তপাত, বিভ্রান্তি বা অজ্ঞান হলে ৯৯৯-এ ফোন করুন বা কাছের হাসপাতালে যান।"), danger = true) { CallBtn(it.str("emergency") ?: "999", t("Call 999", "৯৯৯-এ ফোন")) }
                Gap(Ds.s3)
            }
            d["doctorCard"]?.let { Notice(t("Please see a doctor", "ডাক্তার দেখান"), it["text"].loc(lang)); Gap(Ds.s3) }
            if (d.str("ask") != null) {
                SectionTitle(t("How are you now?", "এখন কেমন লাগছে?"))
                Field(temp, { temp = it }, t("Temperature °F (optional)", "তাপমাত্রা °F (ঐচ্ছিক)"), type = KeyboardType.Decimal)
                Gap(Ds.s2)
                Row(horizontalArrangement = Arrangement.spacedBy(Ds.s2)) {
                    listOf("BETTER" to t("Better", "ভালো"), "SAME" to t("Same", "একই"), "WORSE" to t("Worse", "খারাপ")).forEach { (k, s) ->
                        Btn(s, { act { g.api.post("/health/sick-care/checkin", body("state" to k, "temp" to temp.toDoubleOrNull()?.let { f -> if (f > 50) (f - 32) * 5 / 9 else f })); temp = ""; l.reload() } }, Modifier.weight(1f), kind = if (k == "WORSE") BtnKind.Danger else BtnKind.Secondary)
                    }
                }
            }
            // Near the top: someone who feels better should not have to scroll past the whole plan.
            if (active) {
                Gap(Ds.s3)
                Btn(t("I am well now", "আমি এখন সুস্থ"), { act { g.api.post("/health/sick-care/recover", body()); l.reload() } }, kind = BtnKind.Secondary, busy = act.busy, icon = R.drawable.ic_circle_check)
            }
            val whole = d["plan"].objs
            var showAll by rememberSaveable { mutableStateOf(false) }
            val clockNow = java.time.LocalTime.now().toString().take(5)
            val plan = if (showAll) whole else whole.filter { (it.str("at") ?: "99") >= clockNow }.take(6)
            if (whole.isNotEmpty() && plan.isEmpty()) { SectionTitle(t("Today's gentle plan", "আজকের হালকা পরিকল্পনা")); Tx(t("Today's plan is done. Rest well tonight.", "আজকের পরিকল্পনা শেষ। রাতে ভালো করে বিশ্রাম নিন।"), Theme.type.body, color = c.text2) }
            if (plan.isNotEmpty()) {
                SectionTitle(t("Today's gentle plan", "আজকের হালকা পরিকল্পনা"))
                plan.forEach { p ->
                    val ic = when (p.str("kind")) { "FLUID" -> R.drawable.ic_droplet; "REST" -> R.drawable.ic_moon; "MEAL" -> R.drawable.ic_utensils; else -> R.drawable.ic_notebook_pen }
                    ListRow(p["title"].loc(lang), clock(p.str("at"), lang), ic, onClick = null)
                }
            }
            if (!showAll && plan.size < whole.size) Btn(t("See the whole day", "পুরো দিনেরটা দেখুন"), { showAll = true }, kind = BtnKind.Ghost)
            gd["homeCare"].arr.takeIf { it.isNotEmpty() }?.let { SectionTitle(t("Care at home", "বাড়িতে যত্ন")); Lines(it, lang) }
            gd["food"].arr.takeIf { it.isNotEmpty() }?.let { SectionTitle(t("What to eat", "কী খাবেন")); Lines(it, lang) }
            d["softMeals"].objs.takeIf { it.isNotEmpty() }?.let { m -> Tx(t("Soft dishes: ", "নরম খাবার: ") + m.joinToString(", ") { it["name"].loc(lang) }, Theme.type.body, color = c.text2) }
            gd["doctorWhen"].arr.takeIf { it.isNotEmpty() }?.let { SectionTitle(t("See a doctor if", "ডাক্তার দেখাবেন যদি")); Lines(it, lang) }
            Gap(Ds.s3)
            Tx(d["note"].loc(lang), Theme.type.caption, color = c.text3)
            act.error?.let { Tx(it, Theme.type.caption, color = c.danger) }
        }
    }
}

// ---------------------------------------------------------------------------------------------------------------------
// Period cycle
// ---------------------------------------------------------------------------------------------------------------------

/** Private period tracking: off until she gives consent; then today's phase, the next window, and a two-tap log. */
@Composable
fun CycleScreen() {
    val g = LocalGraph.current
    val lang = LocalLang.current
    val c = Theme.c
    val o = rememberGet("/health/cycle")
    val act = rememberAction()
    var consent by rememberSaveable { mutableStateOf(false) }
    var last by rememberSaveable { mutableStateOf("") }
    val five = num(5)
    val month = num(28)
    var pl by rememberSaveable { mutableStateOf(five) }
    var cl by rememberSaveable { mutableStateOf(month) }
    var irregular by rememberSaveable { mutableStateOf(false) }
    Hub(t("Period cycle", "মাসিক চক্র"), emptyList()) {
        LoadView(o) { ov ->
            if (ov.bool("available") == false) {
                StateView(t("Not available", "পাওয়া যাচ্ছে না"), t("Cycle tracking is offered from the health profile for women aged 13 and over.", "স্বাস্থ্য প্রোফাইলে ১৩ বছর বা তার বেশি বয়সী নারীদের জন্য মাসিক চক্র ট্র্যাকিং আছে।"))
                return@LoadView
            }
            if (ov.bool("enabled") != true) {
                Tx(t("Know when your next period may come, and let your plan go easier on hard days.", "পরের মাসিক কবে আসতে পারে জানুন, আর কঠিন দিনগুলোতে পরিকল্পনা হালকা রাখুন।"), Theme.type.body, color = c.text2)
                Gap(Ds.s3)
                Notice(t("Private by design", "সম্পূর্ণ গোপন"), t("What you log is sealed and only you can see it. Turn it off or delete everything at any time.", "যা লিখবেন তা সিল করা থাকে, শুধু আপনি দেখতে পান। যেকোনো সময় বন্ধ বা সব মুছে ফেলতে পারবেন।"))
                SectionTitle(t("Set up", "সেটআপ"))
                DateField(last, { last = it }, t("First day of the last period", "শেষ মাসিকের প্রথম দিন"))
                Gap(Ds.s2)
                Row(horizontalArrangement = Arrangement.spacedBy(Ds.s2)) {
                    Field(pl, { pl = it }, t("Period days", "মাসিকের দিন"), Modifier.weight(1f), type = KeyboardType.Number)
                    Field(cl, { cl = it }, t("Cycle days", "চক্রের দিন"), Modifier.weight(1f), type = KeyboardType.Number)
                }
                ToggleRow(t("My cycle is irregular", "আমার চক্র অনিয়মিত"), null, irregular, { irregular = it })
                ToggleRow(t("I agree to keep this health data in DayScore", "আমি এই স্বাস্থ্য তথ্য DayScore-এ রাখতে রাজি"), null, consent, { consent = it }, icon = R.drawable.ic_shield_check)
                Gap(Ds.s3)
                Btn(t("Turn on", "চালু করুন"), {
                    act { g.api.post("/health/cycle/enable", body("consent" to true, "lastStart" to last.trim().ifBlank { null }, "periodLength" to pl.toIntOrNull(), "cycleLength" to cl.toIntOrNull(), "irregular" to irregular)); o.reload() }
                }, enabled = consent && (last.isBlank() || DATE.matches(last.trim())), busy = act.busy)
                act.error?.let { Tx(it, Theme.type.caption, color = c.danger) }
                return@LoadView
            }
            CycleToday(ov) { o.reload() }
        }
    }
}

@Composable
private fun CycleToday(ov: kotlinx.serialization.json.JsonElement, reloadAll: () -> Unit) {
    val g = LocalGraph.current
    val lang = LocalLang.current
    val c = Theme.c
    val l = rememberGet("/health/cycle/today")
    val act = rememberAction()
    var confirmOff by remember { mutableStateOf(false) }
    LoadView(l) { d ->
        val phase = d.str("phase") ?: "UNKNOWN"
        val (pn, pd) = when (phase) {
            "PERIOD" -> t("Period", "মাসিক চলছে") to t("Go gently. Your plan is lighter today.", "ধীরে চলুন। আজ পরিকল্পনা হালকা।")
            "FOLLICULAR" -> t("Rising energy", "শক্তি বাড়ছে") to t("A good time for harder tasks.", "কঠিন কাজের ভালো সময়।")
            "MID" -> t("Mid-cycle", "চক্রের মাঝামাঝি") to t("Energy is usually at its best.", "সাধারণত শক্তি সবচেয়ে বেশি থাকে।")
            "LUTEAL" -> t("Before the period", "মাসিকের আগে") to t("Rest more if you feel low.", "খারাপ লাগলে বেশি বিশ্রাম নিন।")
            else -> t("Learning your cycle", "আপনার চক্র শিখছি") to t("Log your next period to see predictions.", "পূর্বাভাস দেখতে পরের মাসিক লিখে রাখুন।")
        }
        Card(Modifier.fillMaxWidth(), color = c.accentSoft) {
            Tx(pn + (d.int("day")?.let { t(" · day ${num(it)}", " · দিন ${num(it)}") } ?: ""), Theme.type.title)
            Gap(Ds.s1); Tx(pd, Theme.type.body, color = c.text2)
            d["prediction"]?.let { p ->
                Gap(Ds.s3)
                Tx(t("Next period: ", "পরের মাসিক: ") + longDate(p.str("from"), lang) + " – " + longDate(p.str("to"), lang), Theme.type.body)
                if ((p.int("late") ?: 0) > 0) Tx(t("${num(p.int("late") ?: 0)} days late", "${num(p.int("late") ?: 0)} দিন দেরি"), Theme.type.caption, color = c.danger)
                if (p.bool("reliable") == false) Tx(t("A rough guess while I learn your pattern.", "আপনার ধরন শেখার সময় এটি আনুমানিক।"), Theme.type.caption, color = c.text3)
            }
        }
        d["coach"]?.let { Gap(Ds.s3); Tx(it.loc(lang), Theme.type.body, color = c.text2) }
        d["alerts"].objs.forEach { a -> Gap(Ds.s3); Notice(a["name"].loc(lang), a["help"].loc(lang), danger = true) }
        val tips = d["tips"].objs
        if (tips.isNotEmpty()) {
            // Three are enough at a glance: logging today must not be pushed off the screen.
            var allTips by rememberSaveable { mutableStateOf(false) }
            SectionTitle(t("For today", "আজকের জন্য"))
            (if (allTips) tips else tips.take(3)).forEach { tp -> Tx("•  " + tp["text"].loc(lang), Theme.type.body, color = c.text2); Gap(Ds.s1) }
            if (!allTips && tips.size > 3) Btn(t("${tips.size - 3} more", "আরও ${num(tips.size - 3)}টি"), { allTips = true }, kind = BtnKind.Ghost)
        }
        d["faith"]?.takeIf { it.bool("paused") == true }?.let { f ->
            SectionTitle(t("Prayer and fasting", "নামাজ ও রোজা"))
            Tx(t("Prayer and fasting tasks are paused during your period and do not lower your score.", "মাসিকের সময় নামাজ ও রোজার কাজ বিরতিতে থাকে, স্কোর কমে না।"), Theme.type.body, color = c.text2)
            f["alternatives"].objs.forEach { a -> ListRow(a["title"].loc(lang), null, R.drawable.ic_heart, onClick = null) }
        }

        // Today's log
        val e = d["entry"]
        SectionTitle(t("Log today", "আজ লিখুন"))
        Row(horizontalArrangement = Arrangement.spacedBy(Ds.s2)) {
            Btn(t("Period started", "মাসিক শুরু"), { act { l.data = g.api.post("/health/cycle/log", body("date" to today(), "start" to (e.bool("start") != true))) } }, Modifier.weight(1f), kind = if (e.bool("start") == true) BtnKind.Primary else BtnKind.Secondary)
            Btn(t("Period ended", "মাসিক শেষ"), { act { l.data = g.api.post("/health/cycle/log", body("date" to today(), "end" to (e.bool("end") != true))) } }, Modifier.weight(1f), kind = if (e.bool("end") == true) BtnKind.Primary else BtnKind.Secondary)
        }
        if (d.bool("inPeriod") == true) {
            Gap(Ds.s3)
            Tx(t("Flow", "রক্তপাত"), Theme.type.caption, color = c.text2)
            Row(horizontalArrangement = Arrangement.spacedBy(Ds.s2)) {
                listOf("LIGHT" to t("Light", "কম"), "MEDIUM" to t("Medium", "মাঝারি"), "HEAVY" to t("Heavy", "বেশি")).forEach { (k, s) ->
                    Chip(s, e.str("flow") == k, { act { l.data = g.api.post("/health/cycle/log", body("date" to today(), "flow" to if (e.str("flow") == k) null else k)) } })
                }
            }
        }
        val picked = e["symptoms"].arr.mapNotNull { (it as? kotlinx.serialization.json.JsonPrimitive)?.content }.toSet()
        val chips = ov["symptoms"].objs.filter { it.str("kind") == "SYMPTOM" }
        if (chips.isNotEmpty()) {
            Gap(Ds.s3)
            Tx(t("How do you feel?", "কেমন লাগছে?"), Theme.type.caption, color = c.text2)
            Gap(Ds.s1)
            FlowRow(horizontalArrangement = Arrangement.spacedBy(Ds.s2), verticalArrangement = Arrangement.spacedBy(Ds.s2)) {
                chips.forEach { s ->
                    val code = s.str("code") ?: return@forEach
                    Chip(s["name"].loc(lang), code in picked, {
                        val next = if (code in picked) picked - code else picked + code
                        act { l.data = g.api.post("/health/cycle/log", body("date" to today(), "symptoms" to next.toList())) }
                    })
                }
            }
        }
        Gap(Ds.s3)
        Tx(t("Energy (1 low, 5 high)", "শক্তি (১ কম, ৫ বেশি)"), Theme.type.caption, color = c.text2)
        Row(horizontalArrangement = Arrangement.spacedBy(Ds.s2)) {
            (1..5).forEach { n -> Chip(num(n), e.int("energy") == n, { act { l.data = g.api.post("/health/cycle/log", body("date" to today(), "energy" to n)) } }) }
        }
        act.error?.let { Tx(it, Theme.type.caption, color = c.danger) }

        SectionTitle(t("Settings", "সেটিংস"))
        val st = ov["settings"]
        ToggleRow(t("Adjust my plan to my cycle", "চক্র অনুযায়ী পরিকল্পনা বদলান"), t("Lighter workouts and more rest on period days", "মাসিকের দিনে হালকা ব্যায়াম ও বেশি বিশ্রাম"), st.bool("plans") != false, { on -> act { g.api.patch("/health/cycle/settings", body("plans" to on)); reloadAll() } })
        if (ov["faith"].bool("shown") == true) {
            ToggleRow(t("Pause prayer and fasting on period days", "মাসিকের দিনে নামাজ ও রোজা বিরতি"), null, st.str("faithPause") == "ON", { on -> act { g.api.patch("/health/cycle/settings", body("faithPause" to if (on) "ON" else "OFF")); reloadAll() } })
        }
        Gap(Ds.s3)
        if (!confirmOff) Btn(t("Turn off or delete", "বন্ধ করুন বা মুছুন"), { confirmOff = true }, kind = BtnKind.Secondary)
        else {
            Row(horizontalArrangement = Arrangement.spacedBy(Ds.s2)) {
                Btn(t("Turn off, keep data", "বন্ধ, তথ্য রাখুন"), { act { g.api.post("/health/cycle/off", body("keep" to true)); reloadAll() } }, Modifier.weight(1f), kind = BtnKind.Secondary)
                Btn(t("Delete everything", "সব মুছুন"), { act { g.api.delete("/health/cycle"); reloadAll() } }, Modifier.weight(1f), kind = BtnKind.Danger)
            }
        }
    }
}

// ---------------------------------------------------------------------------------------------------------------------
// Pregnancy
// ---------------------------------------------------------------------------------------------------------------------

/** Week by week: the baby's size, check-ups, kick counter, simple health logs and when to go to hospital. */
@Composable
fun PregnancyScreen() {
    val nav = LocalNav.current
    val g = LocalGraph.current
    val lang = LocalLang.current
    val c = Theme.c
    val l = rememberGet("/pregnancy")
    val act = rememberAction()
    var lmp by rememberSaveable { mutableStateOf("") }
    var useDue by rememberSaveable { mutableStateOf(false) }
    var kg by rememberSaveable { mutableStateOf("") }
    Hub(t("Pregnancy", "গর্ভাবস্থা"), emptyList()) {
        LoadView(l) { d ->
            if (d.bool("active") != true) {
                if (d.bool("canStart") == false) { StateView(t("For women aged 15 to 50", "১৫ থেকে ৫০ বছরের নারীদের জন্য"), t("If your details are wrong, correct them in your profile.", "আপনার তথ্য ভুল থাকলে প্রোফাইলে ঠিক করে নিন।"), action = t("Open my details", "আমার তথ্য খুলুন"), onAction = { nav.navigate(app.dayscore.nav.Settings("edit")) }); return@LoadView }
                Tx(t("Week by week care, check-up reminders and a clear plan for the delivery.", "সপ্তাহে সপ্তাহে যত্ন, চেকআপের রিমাইন্ডার আর প্রসবের পরিষ্কার পরিকল্পনা।"), Theme.type.body, color = c.text2)
                SectionTitle(t("Start", "শুরু করুন"))
                Row(horizontalArrangement = Arrangement.spacedBy(Ds.s2)) {
                    Chip(t("Last period date", "শেষ মাসিকের তারিখ"), !useDue, { useDue = false })
                    Chip(t("Doctor's due date", "ডাক্তারের দেওয়া তারিখ"), useDue, { useDue = true })
                }
                Gap(Ds.s2)
                DateField(lmp, { lmp = it }, if (useDue) t("Due date", "প্রসবের তারিখ") else t("First day of last period", "শেষ মাসিকের প্রথম দিন"))
                Gap(Ds.s2)
                Field(kg, { kg = it }, t("Weight now, kg (optional)", "এখনকার ওজন, কেজি (ঐচ্ছিক)"), type = KeyboardType.Decimal)
                Gap(Ds.s3)
                Btn(t("Start", "শুরু করুন"), {
                    act { g.api.post("/pregnancy/start", body((if (useDue) "dueDate" else "lmp") to lmp.trim(), "weightKg" to kg.toDoubleOrNull())); l.reload() }
                }, enabled = DATE.matches(lmp.trim()), busy = act.busy)
                act.error?.let { Tx(it, Theme.type.caption, color = c.danger) }
                return@LoadView
            }
            if (d.str("status") == "POSTPARTUM") { Postpartum(d); return@LoadView }
            PregnancyHome(d) { l.data = it }
        }
    }
}

@Composable
private fun PregnancyHome(d: kotlinx.serialization.json.JsonElement, set: (kotlinx.serialization.json.JsonElement) -> Unit) {
    val g = LocalGraph.current
    val lang = LocalLang.current
    val c = Theme.c
    val act = rememberAction()
    val focus = androidx.compose.ui.platform.LocalFocusManager.current
    var w by rememberSaveable { mutableStateOf("") }
    var sys by rememberSaveable { mutableStateOf("") }
    var dia by rememberSaveable { mutableStateOf("") }
    var flag by remember { mutableStateOf<kotlinx.serialization.json.JsonElement?>(null) }
    val st = d["stage"]
    val week = st.int("week") ?: 0

    d["redFlags"].objs.distinctBy { it["title"].loc(lang) }.forEach { f -> Notice(digits(f["title"].loc(lang), lang), digits(f["body"].loc(lang), lang), danger = true) { CallBtn(f.str("call") ?: "999", t("Call 999", "৯৯৯-এ ফোন")) }; Gap(Ds.s3) }
    // A danger sign is said at once, wherever she is on the page; the card above stays as a reminder.
    val ctx = LocalContext.current
    flag?.let { f ->
        app.dayscore.feature.profile.Confirm(digits(f["title"].loc(lang), lang), digits(f["body"].loc(lang), lang), t("Call 999", "৯৯৯-এ ফোন"), onNo = { flag = null }, no = t("I understand", "বুঝেছি")) {
            flag = null; ctx.startActivity(Intent(Intent.ACTION_DIAL, "tel:${f.str("call") ?: "999"}".toUri()))
        }
    }

    Card(Modifier.fillMaxWidth(), color = c.brandSoft) {
        Tx(t("Week ${num(week)}, day ${num(st.int("day") ?: 0)}", "${num(week)} সপ্তাহ ${num(st.int("day") ?: 0)} দিন"), Theme.type.title)
        Tx(t("Trimester ${num(st.int("trimester") ?: 1)} · due ", "${ordinal(st.int("trimester") ?: 1)} ত্রৈমাসিক · প্রসবের তারিখ ") + longDate(d.str("due"), lang), Theme.type.caption, color = c.text2)
        Gap(Ds.s2); Progress((st.int("percent") ?: 0) / 100f, c.brand)
        d["weekInfo"]?.let { wi ->
            Gap(Ds.s3)
            wi["size"]?.let { Tx(t("Baby is about the size of ", "বাচ্চা এখন প্রায় ") + it.loc(lang), Theme.type.body) }
            Gap(Ds.s1); Tx(wi["baby"].loc(lang), Theme.type.body, color = c.text2)
            Gap(Ds.s1); Tx(wi["mother"].loc(lang), Theme.type.body, color = c.text2)
        }
    }

    d["next"]?.let { v ->
        SectionTitle(t("Next check-up", "পরের চেকআপ"))
        val key = v.str("key") ?: ""
        ListRow(t("Visit ${num(v.int("n") ?: 1)}", "${ordinal(v.int("n") ?: 1)} ভিজিট") + " · " + longDate(v.str("date"), lang),
            t("In ${num(v.int("inDays") ?: 0)} days", "${num(v.int("inDays") ?: 0)} দিন পর"), R.drawable.ic_calendar_check, onClick = null) {
            Toggle(v["doneAt"] != null, { on -> act { g.api.patch("/pregnancy/visits/$key", body("done" to on)); set(g.api.get("/pregnancy")) } }, t("Done", "হয়েছে"))
        }
    }

    d["kicks"]?.let { k ->
        SectionTitle(t("Baby's movements", "বাচ্চার নড়াচড়া"))
        val run = k["running"]
        Card(Modifier.fillMaxWidth()) {
            Tx(t("Today: ${num(k.int("today") ?: 0)} kicks", "আজ: ${num(k.int("today") ?: 0)} বার"), Theme.type.title)
            Tx(t("Count until ${num(k.int("target") ?: 10)} within ${num((k.int("windowMin") ?: 120) / 60)} hours", "${num((k.int("windowMin") ?: 120) / 60)} ঘণ্টার মধ্যে ${num(k.int("target") ?: 10)} বার পর্যন্ত গুনুন"), Theme.type.caption, color = c.text2)
            Gap(Ds.s3)
            val post: (String) -> Unit = { a -> act { val r = g.api.post("/pregnancy/kicks", body("action" to a)); flag = r["redFlag"]; set(g.api.get("/pregnancy")) } }
            if (run == null) Btn(t("Start counting", "গোনা শুরু"), { post("START") }, icon = R.drawable.ic_play)
            else Row(horizontalArrangement = Arrangement.spacedBy(Ds.s2)) {
                Btn(t("Kick · ${num(run.int("count") ?: 0)}", "নড়েছে · ${num(run.int("count") ?: 0)}"), { post("TAP") }, Modifier.weight(2f), icon = R.drawable.ic_plus)
                Btn(t("Stop", "থামুন"), { post("STOP") }, Modifier.weight(1f), kind = BtnKind.Secondary)
            }
        }
    }

    val tasks = d["tasks"].objs
    if (tasks.isNotEmpty()) {
        SectionTitle(t("Delivery plan", "প্রসবের পরিকল্পনা"))
        tasks.forEach { tk ->
            val key = tk.str("key") ?: return@forEach
            ToggleRow(tk["title"].loc(lang), if (tk.str("who") == "FAMILY") t("For the family", "পরিবারের জন্য") else if (tk.bool("due") == true) null else t("For later", "আরও পরে"), tk.bool("done") == true, { on ->
                act { set(g.api.post("/pregnancy/plan/tasks/$key", body("done" to on))) }
            })
        }
    }

    SectionTitle(t("Quick log", "দ্রুত লিখুন"))
    d["weight"]?.dbl("last")?.let { Tx(t("Last weight: ", "শেষ ওজন: ") + num(it) + t(" kg", " কেজি"), Theme.type.caption, color = c.text2); Gap(Ds.s1) }
    d["bp"]?.let { Tx(t("Last BP: ", "শেষ ব্লাড প্রেসার: ") + num(it.int("sys") ?: 0) + "/" + num(it.int("dia") ?: 0), Theme.type.caption, color = c.text2); Gap(Ds.s1) }
    Row(horizontalArrangement = Arrangement.spacedBy(Ds.s2), verticalAlignment = Alignment.Bottom) {
        Field(w, { w = it }, t("Weight kg", "ওজন কেজি"), Modifier.weight(1f), type = KeyboardType.Decimal)
        Btn(t("Save", "রাখুন"), { focus.clearFocus(); act { val r = g.api.post("/pregnancy/logs", body("kind" to "WEIGHT", "kg" to w.toDoubleOrNull())); w = ""; r["state"]?.let(set) } }, modifier = Modifier.width(104.dp), enabled = w.toDoubleOrNull() != null, kind = BtnKind.Secondary)
    }
    Gap(Ds.s2)
    Row(horizontalArrangement = Arrangement.spacedBy(Ds.s2), verticalAlignment = Alignment.Bottom) {
        Field(sys, { sys = it }, t("BP top", "উপরের চাপ"), Modifier.weight(1f), type = KeyboardType.Number)
        Field(dia, { dia = it }, t("BP bottom", "নিচের চাপ"), Modifier.weight(1f), type = KeyboardType.Number)
        Btn(t("Save", "রাখুন"), { focus.clearFocus(); act { val r = g.api.post("/pregnancy/logs", body("kind" to "BP", "sys" to sys.toIntOrNull(), "dia" to dia.toIntOrNull())); sys = ""; dia = ""; flag = r["redFlag"]; r["state"]?.let(set) } }, modifier = Modifier.width(104.dp), enabled = sys.toIntOrNull() != null && dia.toIntOrNull() != null, kind = BtnKind.Secondary)
    }
    Gap(Ds.s3)
    Tx(t("Mood today", "আজকের মন"), Theme.type.caption, color = c.text2)
    Row(horizontalArrangement = Arrangement.spacedBy(Ds.s2)) {
        listOf("😞", "🙁", "😐", "🙂", "😊").forEachIndexed { i, e ->
            Chip(e, d["mood"].int("today") == i + 1, { act { val r = g.api.post("/pregnancy/logs", body("kind" to "MOOD", "mood" to i + 1)); r["state"]?.let(set) } })
        }
    }
    val chips = d["symptoms"]["chips"].objs
    if (chips.isNotEmpty()) {
        val today = d["symptoms"]["today"].arr.mapNotNull { (it as? kotlinx.serialization.json.JsonPrimitive)?.content }.toSet()
        Gap(Ds.s3)
        Tx(t("Anything bothering you?", "কোনো অস্বস্তি?"), Theme.type.caption, color = c.text2)
        Gap(Ds.s1)
        FlowRow(horizontalArrangement = Arrangement.spacedBy(Ds.s2), verticalArrangement = Arrangement.spacedBy(Ds.s2)) {
            chips.forEach { s ->
                val sid = s.str("id") ?: return@forEach
                Chip(s["title"].loc(lang), sid in today, {
                    val next = if (sid in today) today - sid else today + sid
                    if (next.isNotEmpty()) act { val r = g.api.post("/pregnancy/logs", body("kind" to "SYMPTOM", "ids" to next.toList())); flag = r["redFlag"]; r["state"]?.let(set) }
                })
            }
        }
    }
    act.error?.let { Tx(it, Theme.type.caption, color = c.danger) }

    val danger = d["danger"].objs
    if (danger.isNotEmpty()) {
        SectionTitle(t("Go to hospital at once if", "এগুলো হলে সাথে সাথে হাসপাতালে যান"))
        danger.forEach { x -> Tx("•  " + x["title"].loc(lang), Theme.type.body, color = c.text2); Gap(Ds.s1) }
        Gap(Ds.s2)
        CallBtn(d.str("emergency") ?: "999", t("Call 999", "৯৯৯-এ ফোন"))
    }
    PregnancyEnd(set)
}

/** 1ম, 2য়, 4র্থ, 6ষ্ঠ: Bangla ordinals change their ending. */
@Composable
private fun ordinal(n: Int) = num(n) + when (n) { 2, 3 -> "য়"; 4 -> "র্থ"; 6 -> "ষ্ঠ"; in 1..10 -> "ম"; else -> "তম" }

/** The two ways out: the baby is here, or she wants to stop (also after a loss, so the words stay quiet). */
@Composable
private fun PregnancyEnd(set: (kotlinx.serialization.json.JsonElement) -> Unit) {
    val g = LocalGraph.current
    val c = Theme.c
    val act = rememberAction()
    var born by rememberSaveable { mutableStateOf(false) }
    var stop by rememberSaveable { mutableStateOf(false) }
    var name by rememberSaveable { mutableStateOf("") }
    var date by rememberSaveable { mutableStateOf(today()) }
    var sex by rememberSaveable { mutableStateOf("") }
    var kg by rememberSaveable { mutableStateOf("") }
    SectionTitle(t("When things change", "কিছু বদলালে"))
    if (born) Card(Modifier.fillMaxWidth()) {
        Tx(t("Congratulations! Tell me about the baby", "অভিনন্দন! বাচ্চার কথা বলুন"), Theme.type.title)
        Gap(Ds.s3)
        Field(name, { name = it }, t("Name (you can add it later)", "নাম (পরেও দেওয়া যাবে)"))
        Gap(Ds.s2)
        DateField(date, { date = it }, t("Birth date", "জন্মের তারিখ"))
        Gap(Ds.s2)
        Row(horizontalArrangement = Arrangement.spacedBy(Ds.s2)) {
            Chip(t("Boy", "ছেলে"), sex == "MALE", { sex = "MALE" })
            Chip(t("Girl", "মেয়ে"), sex == "FEMALE", { sex = "FEMALE" })
        }
        Gap(Ds.s2)
        Field(kg, { kg = it }, t("Birth weight, kg (optional)", "জন্মের ওজন, কেজি (ঐচ্ছিক)"), type = KeyboardType.Decimal)
        Gap(Ds.s3)
        Row(horizontalArrangement = Arrangement.spacedBy(Ds.s2)) {
            Btn(t("Cancel", "বাদ"), { born = false }, Modifier.weight(1f), kind = BtnKind.Secondary)
            Btn(t("Save", "রাখুন"), {
                act { set(g.api.post("/pregnancy/born", body("name" to name.trim().ifBlank { null }, "birthDate" to date, "sex" to sex.ifBlank { null }, "weightKg" to kg.toDoubleOrNull()))) }
            }, Modifier.weight(1f), busy = act.busy)
        }
    } else {
        Btn(t("The baby is born", "বাচ্চা হয়েছে"), { born = true }, kind = BtnKind.Secondary, icon = R.drawable.ic_heart)
        Btn(t("Turn off pregnancy mode", "গর্ভাবস্থা মোড বন্ধ করুন"), { stop = true }, kind = BtnKind.Ghost)
    }
    act.error?.let { Tx(it, Theme.type.caption, color = c.danger) }
    if (stop) app.dayscore.feature.profile.Confirm(
        t("Turn it off?", "বন্ধ করবেন?"), t("Check-ups and reminders stop now. What you wrote stays private to you.", "চেকআপ ও রিমাইন্ডার এখনই থামবে। যা লিখেছেন তা শুধু আপনারই থাকবে।"),
        t("Turn off", "বন্ধ করুন"), onNo = { stop = false },
    ) { stop = false; act { set(g.api.post("/pregnancy/end", body())) } }
}

@Composable
private fun Postpartum(d: kotlinx.serialization.json.JsonElement) {
    val lang = LocalLang.current
    val c = Theme.c
    val nav = LocalNav.current
    d["safety"]?.let { f -> Notice(f["title"].loc(lang), f["body"].loc(lang), danger = true) { CallBtn(f.str("call") ?: "999", t("Call 999", "৯৯৯-এ ফোন")) }; Gap(Ds.s3) }
    Card(Modifier.fillMaxWidth(), color = c.mintSoft) {
        Tx(d["baby"].str("name") ?: t("Your baby", "আপনার বাচ্চা"), Theme.type.title)
        Tx(t("${num(d.int("days") ?: 0)} days old", "${num(d.int("days") ?: 0)} দিন বয়স"), Theme.type.caption, color = c.text2)
        d["babyToday"]?.let { b ->
            Gap(Ds.s2)
            Tx(t("Today: ${num(b.int("feeds") ?: 0)} feeds · ${num(b.int("wet") ?: 0)} wet nappies", "আজ: ${num(b.int("feeds") ?: 0)} বার খাওয়ানো · ${num(b.int("wet") ?: 0)} বার ভেজা"), Theme.type.body)
        }
        Gap(Ds.s3)
        Btn(t("Open child's record", "সন্তানের তথ্য খুলুন"), { nav.navigate(Tool("kids")) }, kind = BtnKind.Secondary)
    }
    val care = d["care"].objs
    if (care.isNotEmpty()) { SectionTitle(t("Care for you", "আপনার যত্ন")); care.forEach { x -> ListRow(x["title"].loc(lang), x["body"].loc(lang), R.drawable.ic_heart, onClick = null) } }
    val danger = d["danger"].objs
    if (danger.isNotEmpty()) {
        SectionTitle(t("Go to hospital at once if", "এগুলো হলে সাথে সাথে হাসপাতালে যান"))
        danger.forEach { x -> Tx("•  " + x["title"].loc(lang), Theme.type.body, color = c.text2); Gap(Ds.s1) }
        Gap(Ds.s2); CallBtn("999", t("Call 999", "৯৯৯-এ ফোন"))
    }
}

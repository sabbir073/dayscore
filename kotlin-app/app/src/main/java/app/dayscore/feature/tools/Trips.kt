package app.dayscore.feature.tools

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import app.dayscore.LocalGraph
import app.dayscore.R
import app.dayscore.core.net.bool
import app.dayscore.core.net.body
import app.dayscore.core.net.dbl
import app.dayscore.core.net.int
import app.dayscore.core.net.loc
import app.dayscore.core.net.obj
import app.dayscore.core.net.objs
import app.dayscore.core.net.str
import app.dayscore.core.util.clock
import app.dayscore.core.util.longDate
import app.dayscore.feature.plan.money
import app.dayscore.nav.LocalNav
import app.dayscore.nav.Tool
import app.dayscore.ui.components.Btn
import app.dayscore.ui.components.BtnKind
import app.dayscore.ui.components.Card
import app.dayscore.ui.components.Chip
import app.dayscore.ui.components.Field
import app.dayscore.ui.components.Gap
import app.dayscore.ui.components.Hub
import app.dayscore.ui.components.ListRow
import app.dayscore.ui.components.LoadView
import app.dayscore.ui.components.Progress
import app.dayscore.ui.components.SectionTitle
import app.dayscore.ui.components.StatTile
import app.dayscore.ui.components.TimePick
import app.dayscore.ui.components.ToggleRow
import app.dayscore.ui.components.Tx
import app.dayscore.ui.components.rememberAction
import app.dayscore.ui.components.rememberGet
import app.dayscore.ui.theme.Ds
import app.dayscore.ui.theme.LocalLang
import app.dayscore.ui.theme.Theme
import app.dayscore.ui.theme.num
import app.dayscore.ui.theme.t
import app.dayscore.ui.components.Photo
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import java.time.LocalDate

/** One trip: day-by-day plan, packing, the group fund and shared costs, and the people going. */
@Composable
fun TripScreen(id: String) {
    val g = LocalGraph.current
    val lang = LocalLang.current
    val c = Theme.c
    val l = rememberGet("/tours/$id")
    val act = rememberAction()
    Hub(t("Trip", "ভ্রমণ"), listOf(t("Plan", "পরিকল্পনা"), t("Packing", "গোছানো"), t("Money", "টাকা"), t("People", "সঙ্গী"))) { tab ->
        LoadView(l) { raw ->
            val d = raw.obj
            when (tab) {
                0 -> {
                    d.str("image")?.let { Photo(it, Modifier.fillMaxWidth().height(160.dp).clip(RoundedCornerShape(Ds.rLg))); Gap(Ds.s3) }
                    Tx(d.str("destination") ?: "", Theme.type.h2)
                    Tx(longDate(d.str("startDate"), lang) + " – " + longDate(d.str("endDate"), lang), Theme.type.small, color = c.text2)
                    Gap(Ds.s3)
                    Row(horizontalArrangement = Arrangement.spacedBy(Ds.s3)) {
                        StatTile(t("Days left", "আর বাকি"), maxOf(0, d.int("daysLeft") ?: 0).let { t("$it days", "${num(it)} দিন") }, R.drawable.ic_calendar, c.brandSoft, Modifier.weight(1f))
                        StatTile(t("Each pays", "জনপ্রতি"), money(d.str("perPersonCost") ?: d.dbl("perPersonCost")?.toString(), lang), R.drawable.ic_wallet, c.accentSoft, Modifier.weight(1f))
                    }
                    val roadmap = d["roadmap"].objs
                    var adding by rememberSaveable { mutableStateOf(-1) }
                    var plan by rememberSaveable { mutableStateOf("") }
                    var at by rememberSaveable { mutableStateOf<String?>(null) }
                    var picking by rememberSaveable { mutableStateOf(false) }
                    if (picking) TimePick(at, { at = it }) { picking = false }
                    roadmap.forEachIndexed { i, day ->
                        SectionTitle(t("Day ${day.int("day")}", "দিন ${num(day.int("day") ?: 0)}"))
                        val items = day["items"].objs
                        Card(padding = PaddingValues(vertical = 4.dp)) {
                            if (items.isEmpty()) Tx(t("Free day", "ফাঁকা দিন"), Theme.type.small, Modifier.padding(Ds.s4), color = c.text2)
                            items.forEach { s -> ListRow(s["title"].loc(lang), listOfNotNull(s.str("time")?.let { clock(it, lang) }, s["sub"].loc(lang).ifBlank { null }).joinToString(" · "), if (s.str("kind") == "SEE") R.drawable.ic_map_pin else R.drawable.ic_clock) }
                            if (d["me"].bool("admin") == true && adding != i) TextButton({ adding = i; plan = ""; at = null }, Modifier.padding(start = Ds.s2)) {
                                Tx(t("+ Add a plan", "+ পরিকল্পনা যোগ করুন"), Theme.type.caption, color = c.brand)
                            }
                        }
                        if (adding == i) {
                            Gap(Ds.s3)
                            Field(plan, { plan = it }, t("What will you do?", "কী করবেন?"), placeholder = t("Tea garden walk", "চা বাগানে হাঁটা"))
                            Gap(Ds.s2)
                            Chip(at?.let { clock(it, lang) } ?: t("Set a time (optional)", "সময় দিন (ঐচ্ছিক)"), at != null, { picking = true })
                            Gap(Ds.s2)
                            Row(horizontalArrangement = Arrangement.spacedBy(Ds.s2)) {
                                Btn(t("Cancel", "বাদ"), { adding = -1 }, Modifier.weight(1f), kind = BtnKind.Secondary)
                                Btn(t("Add", "যোগ করুন"), {
                                    act {
                                        val name = JsonPrimitive(plan.trim())
                                        val item = JsonObject(listOfNotNull("title" to JsonObject(mapOf("en" to name, "bn" to name)), "kind" to JsonPrimitive("DO"), "day" to JsonPrimitive(day.int("day") ?: (i + 1)), at?.let { "time" to JsonPrimitive(it) }).toMap())
                                        // Timed plans stay in the order of the day; the rest follow.
                                        val list = (items + item).sortedBy { it.str("time") ?: "99" }
                                        g.api.patch("/tours/$id", body("roadmap" to JsonArray(roadmap.mapIndexed { j, x -> if (j == i) JsonObject(x + ("items" to JsonArray(list))) else x })))
                                        adding = -1; l.reload()
                                    }
                                }, Modifier.weight(1f), enabled = plan.isNotBlank(), busy = act.busy)
                            }
                            act.error?.let { Gap(Ds.s2); Tx(it, Theme.type.small, color = c.danger) }
                        }
                    }
                }
                1 -> {
                    val pack = d["packing"].objs
                    val done = pack.count { it.bool("done") == true }
                    Tx(t("$done of ${pack.size} packed", "${num(pack.size)}টির ${num(done)}টি গোছানো"), Theme.type.title)
                    Gap(Ds.s2); Progress(if (pack.isEmpty()) 0f else done.toFloat() / pack.size); Gap(Ds.s3)
                    Card(padding = PaddingValues(vertical = 4.dp)) {
                        pack.forEachIndexed { i, p ->
                            val on = p.bool("done") == true
                            ToggleRow(p["title"].loc(lang), null, on, {
                                act {
                                    val next = JsonArray(pack.mapIndexed { j, x -> if (j == i) JsonObject(x + ("done" to JsonPrimitive(!on))) else x })
                                    g.api.patch("/tours/$id", body("packing" to next)); l.reload()
                                }
                            })
                        }
                    }
                }
                2 -> TripMoney(id, d)
                else -> TripPeople(id, d) { l.reload() }
            }
        }
    }
}

@Composable
private fun TripMoney(id: String, d: JsonObject) {
    val g = LocalGraph.current
    val lang = LocalLang.current
    val c = Theme.c
    val fund = rememberGet("/tours/$id/fund")
    val split = rememberGet("/tours/$id/split")
    val act = rememberAction()
    var amount by rememberSaveable { mutableStateOf("") }
    var trx by rememberSaveable { mutableStateOf("") }
    var exTitle by rememberSaveable { mutableStateOf("") }
    var exAmount by rememberSaveable { mutableStateOf("") }
    if (d["fund"].bool("on") == true && d["members"].objs.size > 1) {
        SectionTitle(t("Group fund", "দলের তহবিল"))
        LoadView(fund) { raw ->
            val f = raw.obj; val me = f["me"].obj
            Card {
                Tx(money(f["collected"].toString().trim('"'), lang) + " / " + money(f["target"].toString().trim('"'), lang), Theme.type.h2)
                Gap(Ds.s2); Progress(((f.dbl("collected") ?: 0.0) / (f.dbl("target") ?: 1.0).coerceAtLeast(1.0)).toFloat())
                Gap(Ds.s2)
                Tx(t("You paid ", "আপনি দিয়েছেন ") + money(me["paid"].toString().trim('"'), lang) + t(" · left ", " · বাকি ") + money(me["due"].toString().trim('"'), lang), Theme.type.small, color = c.text2)
                f.str("payNumber")?.let { Tx(t("Send to $it", "পাঠান: $it") + (f.str("payName")?.let { n -> " ($n)" } ?: ""), Theme.type.small, color = c.text2) }
            }
            Gap(Ds.s3)
            Field(amount, { amount = it.filter(Char::isDigit) }, t("Amount you sent", "যত টাকা পাঠালেন"), type = KeyboardType.Number)
            Gap(Ds.s2)
            Field(trx, { trx = it }, t("Transaction ID (optional)", "ট্রানজেকশন আইডি (ঐচ্ছিক)"))
            Gap(Ds.s2)
            Btn(if (d["me"].bool("admin") == true) t("Save my payment", "আমার জমা লিখুন") else t("Tell the leader I paid", "লিডারকে জানান"), {
                act { g.api.post("/tours/$id/contributions", body("amount" to (amount.toIntOrNull() ?: 0), "method" to "BKASH", "trxId" to trx.ifBlank { null })); amount = ""; trx = ""; fund.reload() }
            }, kind = BtnKind.Secondary, enabled = amount.isNotBlank(), busy = act.busy)
            if (f.bool("admin") == true) f["contributions"].objs.filter { it.str("status") == "PENDING" }.forEach { r ->
                ListRow(r.str("name") ?: "", money(r["amount"].toString().trim('"'), lang) + (r.str("trxId")?.let { " · $it" } ?: ""), R.drawable.ic_receipt, trailing = {
                    TextButton({ act { g.api.post("/tours/$id/contributions/${r.str("id")}/confirm"); fund.reload() } }) { Tx(t("Confirm", "নিশ্চিত"), Theme.type.caption, color = c.brand) }
                })
            }
        }
    }
    SectionTitle(t("Shared costs", "ভাগের খরচ"))
    LoadView(split) { raw ->
        val s = raw.obj; val me = s["me"].obj
        Card(color = c.accentSoft) {
            Tx(t("Total ", "মোট ") + money(s["total"].toString().trim('"'), lang) + t(" · each ", " · জনপ্রতি ") + money(s["perHead"].toString().trim('"'), lang), Theme.type.title)
            Tx(t("You get ", "আপনি পাবেন ") + money(me["get"].toString().trim('"'), lang) + t(" · you owe ", " · আপনি দেবেন ") + money(me["owe"].toString().trim('"'), lang), Theme.type.small, color = c.text2)
        }
        s["settle"].objs.filter { it.bool("mine") == true }.forEach { p ->
            Tx("${p["from"].str("name")} → ${p["to"].str("name")}: " + money(p["amount"].toString().trim('"'), lang), Theme.type.small, Modifier.padding(top = 6.dp))
        }
        Gap(Ds.s2)
        if (s["expenses"].objs.isNotEmpty()) Card(padding = PaddingValues(vertical = 4.dp)) {
            s["expenses"].objs.forEach { e -> ListRow(e.str("title") ?: "", (e["paidBy"].str("name") ?: "") + " · " + longDate(e.str("date"), lang), R.drawable.ic_receipt, trailing = { Tx(money(e["amount"].toString().trim('"'), lang), Theme.type.title) }) }
        }
        Gap(Ds.s3)
        Field(exTitle, { exTitle = it }, t("What was it?", "কীসের খরচ?"))
        Gap(Ds.s2)
        Field(exAmount, { exAmount = it.filter(Char::isDigit) }, t("Amount", "পরিমাণ"), type = KeyboardType.Number)
        Gap(Ds.s2)
        Btn(t("Add cost (I paid)", "খরচ যোগ (আমি দিলাম)"), {
            act { g.api.post("/tours/$id/expenses", body("title" to exTitle.trim(), "amount" to (exAmount.toIntOrNull() ?: 0))); exTitle = ""; exAmount = ""; split.reload() }
        }, kind = BtnKind.Secondary, enabled = exTitle.isNotBlank() && exAmount.isNotBlank())
    }
    act.error?.let { Gap(Ds.s2); Tx(it, Theme.type.small, color = c.danger) }
}

@Composable
private fun TripPeople(id: String, d: JsonObject, reload: () -> Unit) {
    val g = LocalGraph.current
    val c = Theme.c
    val act = rememberAction()
    var name by rememberSaveable { mutableStateOf("") }
    val admin = d["me"].bool("admin") == true
    Card(padding = PaddingValues(vertical = 4.dp)) {
        d["members"].objs.forEach { m ->
            ListRow(m.str("name") ?: "", when (m.str("role")) { "LEADER" -> t("Leader", "লিডার"); "CO_LEADER" -> t("Helper", "সহকারী"); else -> null }, R.drawable.ic_user, trailing = {
                if (admin && m.bool("me") != true) TextButton({ act { g.api.delete("/tours/$id/members/${m.str("id")}"); reload() } }) { Tx(t("Remove", "সরান"), Theme.type.caption, color = c.danger) }
            })
        }
    }
    if (admin) {
        Gap(Ds.s3)
        Field(name, { name = it }, t("Add a person by name", "নাম দিয়ে কাউকে যোগ করুন"))
        Gap(Ds.s2)
        Btn(t("Add", "যোগ করুন"), { act { g.api.post("/tours/$id/members", body("name" to name.trim())); name = ""; reload() } }, kind = BtnKind.Secondary, enabled = name.isNotBlank(), busy = act.busy)
    }
    act.error?.let { Gap(Ds.s2); Tx(it, Theme.type.small, color = c.danger) }
}

/** A place from the catalog: what to see, cost, and a button to plan a trip there. */
@Composable
fun PlaceScreen(slug: String) {
    val g = LocalGraph.current
    val nav = LocalNav.current
    val lang = LocalLang.current
    val c = Theme.c
    val l = rememberGet("/tours/places/$slug")
    val act = rememberAction()
    var start by rememberSaveable { mutableStateOf(LocalDate.now().plusDays(14).toString()) }
    Hub(t("Place", "জায়গা"), emptyList()) {
        LoadView(l) { raw ->
            val p = raw.obj
            p.str("image")?.let { Photo(it, Modifier.fillMaxWidth().height(200.dp).clip(RoundedCornerShape(Ds.rLg))); Gap(Ds.s3) }
            Row(verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Tx(p["name"].loc(lang), Theme.type.h1)
                    Tx(listOfNotNull(p["district"].loc(lang).ifBlank { null }, p.dbl("rating")?.let { "★ " + num(it) }).joinToString(" · "), Theme.type.small, color = c.text2)
                }
                val saved = p.bool("saved") == true
                TextButton({ act { g.api.post("/tours/places/$slug/save"); l.reload() } }) { Tx(if (saved) t("Saved", "সেভ করা") else t("Save", "সেভ"), Theme.type.caption, color = c.brand) }
            }
            Gap(Ds.s3)
            Row(horizontalArrangement = Arrangement.spacedBy(Ds.s3)) {
                StatTile(t("From", "শুরু"), money(p["costFrom"].toString().trim('"'), lang), R.drawable.ic_wallet, c.accentSoft, Modifier.weight(1f))
                StatTile(t("Best for", "ভালো হয়"), t("${p.int("days")} days", "${num(p.int("days") ?: 0)} দিন"), R.drawable.ic_calendar, c.brandSoft, Modifier.weight(1f))
            }
            val spots = p["spots"].objs
            if (spots.isNotEmpty()) {
                SectionTitle(t("What to see and do", "কী দেখবেন, কী করবেন"))
                Card(padding = PaddingValues(vertical = 4.dp)) { spots.forEach { s -> ListRow(s["title"].loc(lang), s["sub"].loc(lang).ifBlank { null }, R.drawable.ic_map_pin) } }
            }
            SectionTitle(t("Plan a trip here", "এখানে ভ্রমণের পরিকল্পনা"))
            FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                listOf(7L, 14L, 30L, 60L).forEach { n -> val dd = LocalDate.now().plusDays(n).toString(); Chip(longDate(dd, lang), start == dd, { start = dd }) }
            }
            Gap(Ds.s3)
            Btn(t("Make the plan", "পরিকল্পনা বানান"), {
                act {
                    val days = (p.int("days") ?: 2).coerceIn(1, 30)
                    val end = LocalDate.parse(start).plusDays(days - 1L).toString()
                    val r = g.api.post("/tours", body("destination" to p["name"].loc(lang), "placeSlug" to slug, "startDate" to start, "endDate" to end))
                    r.str("id")?.let { nav.navigate(Tool("trip:$it")) }
                }
            }, busy = act.busy)
            act.error?.let { Gap(Ds.s2); Tx(it, Theme.type.small, color = c.danger) }
        }
    }
}


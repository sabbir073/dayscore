package app.dayscore.feature.tools

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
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
import app.dayscore.ui.components.Bars
import app.dayscore.ui.components.Card
import app.dayscore.ui.components.Chip
import app.dayscore.ui.components.Gap
import app.dayscore.ui.components.HGap
import app.dayscore.ui.components.Hub
import app.dayscore.ui.components.Ic
import app.dayscore.ui.components.ListRow
import app.dayscore.ui.components.LoadView
import app.dayscore.ui.components.Progress
import app.dayscore.ui.components.SectionTitle
import app.dayscore.ui.components.Segments
import app.dayscore.ui.components.StatTile
import app.dayscore.ui.components.Tx
import app.dayscore.ui.components.rememberAction
import app.dayscore.ui.components.rememberGet
import app.dayscore.ui.theme.Ds
import app.dayscore.ui.theme.LocalLang
import app.dayscore.ui.theme.Theme
import app.dayscore.ui.theme.num
import app.dayscore.ui.theme.t
import kotlinx.serialization.json.JsonObject

/** Taka in the reader's digits. */
@Composable fun taka(v: String?) = "৳" + num(v?.toDoubleOrNull()?.let { if (it % 1.0 == 0.0) it.toLong().toString() else "%.2f".format(it) } ?: "0")

// ---- Diet chart: today's plate made for this person ----------------------------------------------------------------------

@Composable
fun DietScreen() {
    val g = LocalGraph.current
    val lang = LocalLang.current
    val c = Theme.c
    val l = rememberGet("/nutrition/chart")
    val act = rememberAction()
    var swapFor by remember { mutableStateOf<JsonObject?>(null) }
    Hub(t("Diet chart", "ডায়েট চার্ট"), emptyList()) {
        LoadView(l) { raw ->
            val d = raw.obj
            Card(color = c.mintSoft) {
                Tx(d["summary"].loc(lang), Theme.type.body)
                if (d.bool("doctorDiet") == true) Tx(t("Following your doctor's diet.", "ডাক্তারের দেওয়া ডায়েট মেনে।"), Theme.type.small, Modifier.padding(top = 4.dp), color = c.text2)
            }
            val tg = d["targets"] as? JsonObject
            val eaten = d["eaten"] as? JsonObject
            if (tg != null && eaten != null) {
                Gap(Ds.s3)
                Card {
                    Tx(t("Today", "আজ"), Theme.type.title); Gap(Ds.s2)
                    listOf("kcal" to t("Energy", "শক্তি"), "protein" to t("Protein", "প্রোটিন"), "carb" to t("Carbs", "শর্করা"), "fat" to t("Fat", "চর্বি")).forEach { (k, label) ->
                        val target = tg.int(k) ?: 0; val got = eaten.int(k) ?: 0
                        Row(Modifier.padding(vertical = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                            Tx(label, Theme.type.small, Modifier.weight(.3f), color = c.text2)
                            Progress(if (target > 0) got.toFloat() / target else 0f, modifier = Modifier.weight(.45f))
                            Tx("${num(got)}/${num(target)}" + if (k == "kcal") "" else t(" g", " গ্রা"), Theme.type.caption, Modifier.weight(.25f).padding(start = 8.dp))
                        }
                    }
                }
            }
            d["water"].obj.let { w -> Gap(Ds.s3); StatTile(t("Water", "পানি"), t("${w.int("glasses")} of ${w.int("goal")} glasses", "${num(w.int("goal") ?: 0)} গ্লাসের ${num(w.int("glasses") ?: 0)}"), R.drawable.ic_droplet, c.brandSoft) }
            SectionTitle(t("Meals", "খাবার"))
            d["meals"].objs.forEach { m ->
                Card(Modifier.padding(bottom = Ds.s2)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Box(Modifier.size(40.dp).clip(CircleShape).background(if (m.bool("done") == true) c.brand else c.surface2), contentAlignment = Alignment.Center) {
                            Ic(if (m.bool("done") == true) R.drawable.ic_check else R.drawable.ic_utensils, tint = if (m.bool("done") == true) c.onBrand else c.text2, size = 18.dp)
                        }
                        HGap(Ds.s3)
                        Column(Modifier.weight(1f)) {
                            Tx(slotName(m.str("slot")) + (m.str("time")?.let { " · " + clock(it, lang) } ?: ""), Theme.type.caption, color = c.text2)
                            Tx(m["name"].loc(lang), Theme.type.title)
                            Tx(listOfNotNull(m["portion"].loc(lang).ifBlank { null }, m.int("kcal")?.let { t("$it kcal", "${num(it)} ক্যালরি") }).joinToString(" · "), Theme.type.small, color = c.text2)
                        }
                    }
                    val chips = m["benefits"].objs
                    if (chips.isNotEmpty()) FlowRow(Modifier.padding(top = Ds.s2), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        chips.forEach { b -> Box(Modifier.clip(CircleShape).background(c.mintSoft).padding(horizontal = 8.dp, vertical = 2.dp)) { Tx(b["label"].loc(lang), Theme.type.caption, color = c.mint) } }
                    }
                    m["note"].loc(lang).takeIf { it.isNotBlank() }?.let { Tx(it, Theme.type.small, Modifier.padding(top = 4.dp), color = c.danger) }
                    Row {
                        TextButton({ swapFor = m }) { Tx(t("Change dish", "খাবার বদলান"), Theme.type.caption, color = c.brand) }
                        val hungry = m.bool("hungry") != false
                        TextButton({ act { g.api.post("/nutrition/chart/meals/${m.str("id")}/hungry", body("hungry" to !hungry)); l.reload() } }) {
                            Tx(if (hungry) t("Not hungry", "খিদে নেই") else t("Hungry again", "খিদে আছে"), Theme.type.caption, color = c.text2)
                        }
                    }
                }
            }
            val avoid = d["avoid"].arr
            if (avoid.isNotEmpty()) {
                SectionTitle(t("Better to avoid", "এড়িয়ে চলা ভালো"))
                Card { avoid.forEach { Tx("• " + it.loc(lang), Theme.type.small, color = c.text2) } }
            }
            Gap(Ds.s3)
            Tx(d["note"].loc(lang), Theme.type.caption, color = c.text3)
        }
        swapFor?.let { m -> DishPicker(m) { swapFor = null; l.reload() } }
    }
}

@Composable private fun slotName(s: String?) = when (s) {
    "BREAKFAST" -> t("Breakfast", "সকালের নাশতা"); "LUNCH" -> t("Lunch", "দুপুরের খাবার"); "DINNER" -> t("Dinner", "রাতের খাবার")
    "SNACK_AM", "SNACK" -> t("Snack", "হালকা খাবার"); "SNACK_PM" -> t("Afternoon snack", "বিকেলের নাশতা"); else -> s ?: ""
}

@Composable
private fun DishPicker(m: JsonObject, onDone: () -> Unit) {
    val g = LocalGraph.current
    val lang = LocalLang.current
    val opts = rememberGet("/nutrition/options?slot=${m.str("slot")}")
    val act = rememberAction()
    SectionTitle(t("Pick another dish", "অন্য খাবার বাছুন"), t("Close", "বন্ধ"), onDone)
    LoadView(opts) { d ->
        Card(padding = PaddingValues(vertical = 4.dp)) {
            d.arr.mapNotNull { it as? JsonObject }.take(20).forEach { o ->
                ListRow(o["name"].loc(lang), listOfNotNull(o.int("kcal")?.let { t("$it kcal", "${num(it)} ক্যালরি") }, o.int("price")?.let { "৳" + num(it) }).joinToString(" · "), null,
                    onClick = { act { g.api.post("/nutrition/meals/${m.str("id")}/choose", body("dishId" to o.str("id"))); onDone() } })
            }
        }
    }
}

// ---- Money reports ---------------------------------------------------------------------------------------------------------

@Composable
fun MoneyReportScreen() {
    val lang = LocalLang.current
    val c = Theme.c
    var range by rememberSaveable { mutableStateOf("month") }
    val l = rememberGet("/finance/report?range=$range")
    val cfg = rememberGet("/config")
    val cats = cfg.data.obj["finCategories"].objs.associateBy { it.str("id") }
    Hub(t("Money report", "টাকার রিপোর্ট"), emptyList()) {
        Segments(listOf(t("Week", "সপ্তাহ"), t("Month", "মাস"), t("Year", "বছর")), listOf("week", "month", "year").indexOf(range), Modifier) { range = listOf("week", "month", "year")[it] }
        Gap(Ds.s3)
        LoadView(l) { raw ->
            val d = raw.obj
            val total = d.str("total")?.toDoubleOrNull() ?: 0.0
            val prev = d.str("prevTotal")?.toDoubleOrNull() ?: 0.0
            Card(color = c.brandSoft) {
                Tx(t("Spent", "খরচ"), Theme.type.caption, color = c.text2)
                Tx(taka(d.str("total")), Theme.type.h1)
                if (prev > 0) {
                    val pct = ((total - prev) / prev * 100).toInt()
                    Tx(if (pct > 0) t("$pct% more than before", "আগের চেয়ে ${num(pct)}% বেশি") else t("${-pct}% less than before", "আগের চেয়ে ${num(-pct)}% কম"), Theme.type.small, color = if (pct > 0) c.danger else c.mint)
                }
            }
            val months = d["months"].objs
            if (months.isNotEmpty()) {
                SectionTitle(t("Last months", "গত কয়েক মাস"))
                Card {
                    val max = months.maxOf { maxOf(it.dbl("income") ?: it.str("income")?.toDoubleOrNull() ?: 0.0, it.str("expense")?.toDoubleOrNull() ?: 0.0) }.coerceAtLeast(1.0)
                    Bars(months.map { ((it.str("expense")?.toDoubleOrNull() ?: 0.0) * 100 / max).toInt() }, months.map { app.dayscore.core.util.monthShort(it.str("month"), lang) }, color = c.accent)
                    Gap(Ds.s2)
                    months.takeLast(3).forEach { m ->
                        Row(Modifier.padding(vertical = 2.dp)) {
                            Tx(app.dayscore.core.util.monthName(m.str("month"), lang), Theme.type.small, Modifier.weight(1f), color = c.text2)
                            Tx(t("in ", "আয় ") + taka(m.str("income")) + t("  out ", "  খরচ ") + taka(m.str("expense")), Theme.type.small)
                        }
                    }
                }
            }
            val by = d["byCategory"].objs
            if (by.isNotEmpty()) {
                SectionTitle(t("Where it went", "কোথায় গেল"))
                Card {
                    by.forEach { b ->
                        val cat = cats[b.str("categoryId")]
                        Row(Modifier.padding(vertical = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                            Column(Modifier.weight(1f)) {
                                Tx(cat?.get("name").loc(lang).ifBlank { t("Other", "অন্যান্য") }, Theme.type.body)
                                Progress((b.int("percent") ?: 0) / 100f, color = c.accent)
                            }
                            HGap(Ds.s3)
                            Column(horizontalAlignment = Alignment.End) {
                                Tx(taka(b.str("amount")), Theme.type.title)
                                Tx("${num(b.int("percent") ?: 0)}%", Theme.type.caption, color = c.text2)
                            }
                        }
                    }
                }
            }
        }
    }
}

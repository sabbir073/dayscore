package app.dayscore.feature.res

import androidx.annotation.DrawableRes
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
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.DatePicker
import androidx.compose.material3.DatePickerDialog
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberDatePickerState
import androidx.compose.runtime.Composable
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
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import app.dayscore.LocalGraph
import app.dayscore.R
import app.dayscore.core.net.body
import app.dayscore.core.net.get
import app.dayscore.core.net.loc
import app.dayscore.core.net.objs
import app.dayscore.core.net.str
import app.dayscore.core.util.clock
import app.dayscore.core.util.longDate
import app.dayscore.nav.LocalNav
import app.dayscore.nav.ResEdit
import app.dayscore.ui.components.AppBar
import app.dayscore.ui.components.Btn
import app.dayscore.ui.components.BtnKind
import app.dayscore.ui.components.Card
import app.dayscore.ui.components.Chip
import app.dayscore.ui.components.Field
import app.dayscore.ui.components.Gap
import app.dayscore.ui.components.HGap
import app.dayscore.ui.components.Ic
import app.dayscore.ui.components.Loaded
import app.dayscore.ui.components.StateView
import app.dayscore.ui.components.TimePick
import app.dayscore.ui.components.Toggle
import app.dayscore.ui.components.Tx
import app.dayscore.ui.components.rememberAction
import app.dayscore.ui.components.rememberGet
import app.dayscore.ui.theme.Ds
import app.dayscore.ui.theme.LocalLang
import app.dayscore.ui.theme.Theme
import app.dayscore.ui.theme.t
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneOffset

/** A field of a simple list item, and how to enter it. */
sealed class F(val key: String, val en: String, val bn: String) {
    class Text(key: String, en: String, bn: String, val long: Boolean = false) : F(key, en, bn)
    class Num(key: String, en: String, bn: String, val money: Boolean = false) : F(key, en, bn)
    class Date(key: String, en: String, bn: String) : F(key, en, bn)
    class Time(key: String, en: String, bn: String) : F(key, en, bn)
    class Bool(key: String, en: String, bn: String) : F(key, en, bn)
    class Pick(key: String, en: String, bn: String, val options: List<Triple<String, String, String>>) : F(key, en, bn)
}

/**
 * One of the server's simple lists (/r/:name): notes, to-dos, bills, savings, shopping, reminders, readings and more.
 * Every list uses the same row and the same form, so they all look and behave alike.
 */
class Res(
    val name: String, val en: String, val bn: String, @DrawableRes val icon: Int, val fields: List<F>,
    val required: List<String>, val title: (JsonObject, String) -> String,
    val sub: (JsonObject, String) -> String? = { _, _ -> null },
    /** A tick box on the row (to-dos, shopping): the field it flips. */
    val check: String? = null,
    val defaults: Map<String, JsonElement> = emptyMap(),
)

fun digitsOf(s: String) = s.map { if (it in '০'..'৯') '0' + (it - '০') else it }.joinToString("")

/** The list in a hub tab: rows, a tick where it fits, and an add button. */
@Composable
fun ResList(res: Res, query: String = "", empty: String? = null, filter: (JsonObject) -> Boolean = { true }) {
    val g = LocalGraph.current
    val nav = LocalNav.current
    val lang = LocalLang.current
    val c = Theme.c
    val l = rememberGet("/r/${res.name}$query")
    val scope = rememberCoroutineScope()
    val flips = remember { mutableStateMapOf<String, Boolean>() }
    Column {
        val rows = l.data.objs.filter(filter)
        if (l.data != null && rows.isEmpty()) {
            Card { Tx(empty ?: t("Nothing here yet. Add the first one.", "এখনো কিছু নেই। প্রথমটি যোগ করুন।"), Theme.type.body, color = c.text2) }
        } else if (rows.isNotEmpty()) Card(padding = PaddingValues(vertical = 4.dp)) {
            rows.forEach { row ->
                val id = row.str("id") ?: return@forEach
                val on = res.check?.let { flips[id] ?: (row[it] as? JsonPrimitive)?.content == "true" }
                Row(Modifier.fillMaxWidth().clickable { nav.navigate(ResEdit(res.name, id)) }.padding(horizontal = 14.dp, vertical = 11.dp), verticalAlignment = Alignment.CenterVertically) {
                    if (on != null) {
                        Box(
                            Modifier.size(26.dp).clip(CircleShape).background(if (on) c.brand else c.surface2).clickable(role = Role.Checkbox) {
                                flips[id] = !on
                                scope.launch { runCatching { g.api.sendOrQueue("PATCH", "/r/${res.name}/$id", body(res.check!! to !on)) }.onFailure { flips.remove(id) } }
                            },
                            contentAlignment = Alignment.Center,
                        ) { if (on) Ic(R.drawable.ic_check, tint = c.onBrand, size = 14.dp) }
                        HGap(12.dp)
                    }
                    Column(Modifier.weight(1f)) {
                        Tx(res.title(row, lang), Theme.type.body, color = if (on == true) c.text3 else c.text, maxLines = 2)
                        res.sub(row, lang)?.takeIf { it.isNotBlank() }?.let { Tx(it, Theme.type.caption, color = c.text2, maxLines = 2) }
                    }
                    Ic(R.drawable.ic_chevron_right, tint = c.text3, size = 18.dp)
                }
            }
        }
        Gap(Ds.s3)
        Btn(t("Add", "যোগ করুন") + " " + t(res.en, res.bn).lowercase(), { nav.navigate(ResEdit(res.name)) }, kind = BtnKind.Secondary, icon = R.drawable.ic_plus)
    }
}

/** The form for one list item: new or existing. Existing items are read from the saved list. */
@OptIn(ExperimentalLayoutApi::class, ExperimentalMaterial3Api::class)
@Composable
fun ResEditScreen(name: String, id: String?) {
    val g = LocalGraph.current
    val nav = LocalNav.current
    val lang = LocalLang.current
    val c = Theme.c
    val res = RES[name] ?: return
    val row = id?.let { i -> (g.api.cached("/r/$name") ?: JsonNull).objs.firstOrNull { it.str("id") == i } }
    val vals = remember { mutableStateMapOf<String, String>().apply {
        res.fields.forEach { f ->
            val v = row?.get(f.key) ?: res.defaults[f.key]
            put(f.key, when (v) { null, is JsonNull -> ""; is JsonPrimitive -> v.content; else -> v.loc(lang) })
        }
    } }
    var picker by rememberSaveable { mutableStateOf<String?>(null) }
    val act = rememberAction()
    val del = rememberAction()
    val ok = res.required.all { vals[it].orEmpty().isNotBlank() }
    fun out(): JsonObject = JsonObject(res.fields.associate { f ->
        val v = vals[f.key].orEmpty().trim()
        f.key to when {
            v.isEmpty() -> JsonNull
            f is F.Num -> digitsOf(v).toDoubleOrNull()?.let { if (it % 1.0 == 0.0 && !f.money) JsonPrimitive(it.toInt()) else JsonPrimitive(it) } ?: JsonNull
            f is F.Bool -> JsonPrimitive(v == "true")
            else -> JsonPrimitive(v)
        }
    }.filterValues { it !is JsonNull || id != null })
    Column(Modifier.fillMaxSize().background(c.page).imePadding()) {
        AppBar(if (id == null) t("New", "নতুন") + " " + t(res.en, res.bn).lowercase() else t(res.en, res.bn), onBack = { nav.popBackStack() })
        Column(Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(horizontal = Ds.s4)) {
            res.fields.forEach { f ->
                val label = t(f.en, f.bn)
                when (f) {
                    is F.Text -> Field(vals[f.key].orEmpty(), { vals[f.key] = it }, label)
                    is F.Num -> Field(vals[f.key].orEmpty(), { vals[f.key] = it }, label, type = KeyboardType.Decimal, prefix = if (f.money) "৳" else null)
                    is F.Date, is F.Time -> {
                        Tx(label, Theme.type.caption, color = c.text2); Gap(6.dp)
                        val v = vals[f.key].orEmpty()
                        Chip(if (v.isBlank()) t("Pick", "বেছে নিন") else if (f is F.Date) longDate(v, lang) else clock(v, lang), v.isNotBlank(), { picker = f.key })
                    }
                    is F.Bool -> Row(verticalAlignment = Alignment.CenterVertically) {
                        Tx(label, Theme.type.body, Modifier.weight(1f)); Toggle(vals[f.key] == "true", { vals[f.key] = it.toString() }, label)
                    }
                    is F.Pick -> {
                        Tx(label, Theme.type.caption, color = c.text2); Gap(6.dp)
                        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            f.options.forEach { (k, en, bn) -> Chip(t(en, bn), vals[f.key] == k, { vals[f.key] = k }) }
                        }
                    }
                }
                Gap(Ds.s4)
            }
            act.error?.let { Tx(it, Theme.type.small, color = c.danger) }
            if (id != null) {
                Gap(Ds.s3)
                Btn(t("Delete", "মুছে ফেলুন"), { del { g.api.delete("/r/$name/$id"); g.api.cached("/r/$name"); nav.popBackStack() } }, kind = BtnKind.Danger, icon = R.drawable.ic_trash_2, busy = del.busy)
            }
            Gap(Ds.s6)
        }
        Box(Modifier.padding(Ds.s4)) {
            Btn(t("Save", "সেভ করুন"), { act { if (id == null) g.api.post("/r/$name", out()) else g.api.patch("/r/$name/$id", out()); nav.popBackStack() } }, busy = act.busy, enabled = ok)
        }
    }
    picker?.let { key ->
        val f = res.fields.first { it.key == key }
        if (f is F.Time) TimePick(vals[key]?.ifBlank { null }, { vals[key] = it }) { picker = null }
        else {
            val init = vals[key]?.let { runCatching { LocalDate.parse(it.take(10)) }.getOrNull() } ?: LocalDate.now()
            val st = rememberDatePickerState(init.atStartOfDay().toInstant(ZoneOffset.UTC).toEpochMilli())
            DatePickerDialog(onDismissRequest = { picker = null }, confirmButton = {
                TextButton({ st.selectedDateMillis?.let { vals[key] = Instant.ofEpochMilli(it).atZone(ZoneOffset.UTC).toLocalDate().toString() }; picker = null }) { Tx(t("OK", "ঠিক আছে"), Theme.type.button, color = c.brand) }
            }, dismissButton = { TextButton({ picker = null }) { Tx(t("Cancel", "বাদ"), Theme.type.button, color = c.text2) } }) { DatePicker(st) }
        }
    }
}

private fun JsonObject.s(k: String) = (this[k] as? JsonPrimitive)?.takeUnless { it is JsonNull }?.content
private fun tk(lang: String, v: String?) = v?.let { "৳" + app.dayscore.core.util.digits(it.removeSuffix(".00"), lang) }
private fun bn(lang: String, en: String, bn: String) = if (lang == "en") en else bn

/** Every simple list the app uses, in one place. */
val RES: Map<String, Res> = listOf(
    Res("todos", "To-do", "করণীয়", R.drawable.ic_list_checks,
        listOf(F.Text("title", "What to do", "কী করবেন"), F.Date("dueDate", "Due date", "শেষ তারিখ"), F.Time("dueTime", "Time", "সময়"),
            F.Pick("priority", "Priority", "গুরুত্ব", listOf(Triple("LOW", "Low", "কম"), Triple("MEDIUM", "Medium", "মাঝারি"), Triple("HIGH", "High", "বেশি"))),
            F.Bool("countsToScore", "Counts in my score", "স্কোরে যোগ হবে")),
        listOf("title"), { r, _ -> r.s("title") ?: "" }, { r, l -> listOfNotNull(r.s("dueDate")?.let { longDate(it, l) }, r.s("dueTime")?.let { clock(it, l) }).joinToString(" · ") }, check = "done",
        defaults = mapOf("priority" to JsonPrimitive("MEDIUM"))),
    Res("notes", "Note", "নোট", R.drawable.ic_notebook_pen,
        listOf(F.Text("title", "Title", "শিরোনাম"), F.Text("body", "Note", "লেখা", long = true), F.Text("tag", "Tag", "ট্যাগ"), F.Bool("pinned", "Pin to top", "উপরে রাখুন")),
        listOf("title"), { r, _ -> r.s("title") ?: "" }, { r, _ -> r.s("body")?.take(80) }),
    Res("reminders", "Reminder", "রিমাইন্ডার", R.drawable.ic_bell,
        listOf(F.Text("title", "Remind me to", "কী মনে করাবে"), F.Text("note", "Note", "নোট"), F.Text("times", "Times (e.g. 08:00, 20:00)", "সময় (যেমন 08:00, 20:00)"), F.Bool("active", "On", "চালু")),
        listOf("title"), { r, _ -> r.s("title") ?: "" }, { r, _ -> r.s("note") }, defaults = mapOf("active" to JsonPrimitive(true))),
    Res("shopping", "Shopping item", "বাজারের জিনিস", R.drawable.ic_receipt,
        listOf(F.Text("title", "Item", "জিনিস"), F.Num("qty", "How many", "পরিমাণ"), F.Text("unit", "Unit (kg, pcs)", "একক (কেজি, পিস)"), F.Num("price", "Price", "দাম", money = true)),
        listOf("title"), { r, _ -> r.s("title") ?: "" }, { r, l -> listOfNotNull(r.s("qty")?.let { q -> q + " " + (r.s("unit") ?: "") }, tk(l, r.s("price"))).joinToString(" · ") }, check = "done"),
    Res("bills", "Bill", "বিল", R.drawable.ic_receipt,
        listOf(F.Text("title", "Bill name", "বিলের নাম"), F.Num("amount", "Amount", "টাকা", money = true), F.Num("dueDay", "Due day of month", "মাসের কত তারিখে"), F.Bool("remind", "Remind me", "মনে করিয়ে দিন"),
            F.Num("installments", "Installments (EMI, optional)", "কিস্তি (ঐচ্ছিক)")),
        listOf("title", "amount", "dueDay"), { r, _ -> r.s("title") ?: "" }, { r, l -> listOfNotNull(tk(l, r.s("amount")), r.s("dueDay")?.let { bn(l, "due on day $it", "প্রতি মাসের ${app.dayscore.core.util.digits(it, l)} তারিখ") }).joinToString(" · ") },
        defaults = mapOf("remind" to JsonPrimitive(true))),
    Res("savings", "Savings goal", "সঞ্চয়ের লক্ষ্য", R.drawable.ic_target,
        listOf(F.Text("title", "Saving for", "কিসের জন্য"), F.Num("target", "Target", "লক্ষ্য", money = true), F.Num("saved", "Saved so far", "জমেছে", money = true), F.Date("deadline", "By when", "কবের মধ্যে")),
        listOf("title", "target"), { r, _ -> r.s("title") ?: "" }, { r, l -> "${tk(l, r.s("saved") ?: "0")} / ${tk(l, r.s("target"))}" }),
    Res("transactions", "Entry", "লেনদেন", R.drawable.ic_wallet,
        listOf(F.Pick("type", "Type", "ধরন", listOf(Triple("EXPENSE", "Expense", "খরচ"), Triple("INCOME", "Income", "আয়"))), F.Num("amount", "Amount", "টাকা", money = true), F.Text("note", "What for", "কিসের জন্য"), F.Date("date", "Date", "তারিখ")),
        listOf("type", "amount", "date"), { r, l -> r.s("note") ?: bn(l, if (r.s("type") == "INCOME") "Income" else "Expense", if (r.s("type") == "INCOME") "আয়" else "খরচ") },
        { r, l -> listOfNotNull((if (r.s("type") == "INCOME") "+" else "−") + tk(l, r.s("amount")), r.s("date")?.let { longDate(it, l) }).joinToString(" · ") },
        defaults = mapOf("type" to JsonPrimitive("EXPENSE"), "date" to JsonPrimitive(LocalDate.now().toString()))),
    Res("goals", "Goal", "লক্ষ্য", R.drawable.ic_trophy,
        listOf(F.Pick("scope", "For", "সময়কাল", listOf(Triple("MONTH", "This month", "এই মাস"), Triple("YEAR", "This year", "এই বছর"))), F.Text("title", "Goal", "লক্ষ্য"),
            F.Num("target", "Target", "লক্ষ্য সংখ্যা"), F.Num("progress", "Done so far", "এ পর্যন্ত"), F.Text("unit", "Unit (books, kg)", "একক (বই, কেজি)")),
        listOf("title", "target"), { r, _ -> r.s("title") ?: "" }, { r, l -> "${app.dayscore.core.util.digits(r.s("progress") ?: "0", l)} / ${app.dayscore.core.util.digits(r.s("target") ?: "", l)} ${r.s("unit") ?: ""}" },
        defaults = mapOf("scope" to JsonPrimitive("MONTH"))),
    Res("dates", "Important date", "গুরুত্বপূর্ণ দিন", R.drawable.ic_calendar,
        listOf(F.Text("title", "What", "কী"), F.Date("date", "Date", "তারিখ"), F.Pick("kind", "Kind", "ধরন", listOf(Triple("BIRTHDAY", "Birthday", "জন্মদিন"), Triple("ANNIVERSARY", "Anniversary", "বার্ষিকী"), Triple("OTHER", "Other", "অন্য"))),
            F.Bool("repeatYearly", "Every year", "প্রতি বছর")),
        listOf("title", "date"), { r, l -> r["title"].loc(l) }, { r, l -> r.s("date")?.let { longDate(it, l) } }, defaults = mapOf("kind" to JsonPrimitive("BIRTHDAY"), "repeatYearly" to JsonPrimitive(true))),
    Res("vitals", "Reading", "রিডিং", R.drawable.ic_heart,
        listOf(F.Pick("kind", "What", "কী", listOf(Triple("BP", "Blood pressure", "রক্তচাপ"), Triple("SUGAR", "Blood sugar", "সুগার"), Triple("WEIGHT", "Weight", "ওজন"), Triple("PULSE", "Pulse", "পালস"))),
            F.Num("value", "Value", "মান"), F.Num("value2", "Second value (BP lower)", "দ্বিতীয় মান (রক্তচাপ নিচের)"), F.Date("date", "Date", "তারিখ")),
        listOf("kind", "value", "date"), { r, l -> (vitalName(r.s("kind"), l)) + ": " + listOfNotNull(r.s("value"), r.s("value2")).joinToString("/") }, { r, l -> r.s("date")?.let { longDate(it, l) } },
        defaults = mapOf("kind" to JsonPrimitive("BP"), "date" to JsonPrimitive(LocalDate.now().toString()))),
    Res("study", "Study session", "পড়াশোনা", R.drawable.ic_book_open,
        listOf(F.Text("subject", "Subject", "বিষয়"), F.Num("minutes", "Minutes", "মিনিট"), F.Date("date", "Date", "তারিখ"),
            F.Pick("kind", "Kind", "ধরন", listOf(Triple("STUDY", "Study", "পড়া"), Triple("SKILL", "Skill", "দক্ষতা"), Triple("BOOK", "Book", "বই")))),
        listOf("subject", "minutes", "date"), { r, _ -> r.s("subject") ?: "" }, { r, l -> bn(l, "${r.s("minutes")} min", "${app.dayscore.core.util.digits(r.s("minutes") ?: "", l)} মিনিট") },
        defaults = mapOf("kind" to JsonPrimitive("STUDY"), "date" to JsonPrimitive(LocalDate.now().toString()))),
    Res("workouts", "Workout", "ব্যায়াম", R.drawable.ic_dumbbell,
        listOf(F.Text("title", "What did you do", "কী করলেন"), F.Num("minutes", "Minutes", "মিনিট"), F.Date("date", "Date", "তারিখ")),
        listOf("title", "minutes", "date"), { r, _ -> r.s("title") ?: "" }, { r, l -> listOfNotNull(bn(l, "${r.s("minutes")} min", "${app.dayscore.core.util.digits(r.s("minutes") ?: "", l)} মিনিট"), r.s("date")?.let { longDate(it, l) }).joinToString(" · ") },
        defaults = mapOf("date" to JsonPrimitive(LocalDate.now().toString()))),
    Res("meals", "Meal", "খাবার", R.drawable.ic_utensils,
        listOf(F.Pick("slot", "Meal", "বেলা", listOf(Triple("BREAKFAST", "Breakfast", "নাস্তা"), Triple("LUNCH", "Lunch", "দুপুর"), Triple("SNACK", "Snack", "বিকেল"), Triple("DINNER", "Dinner", "রাত"))),
            F.Text("title", "What", "কী খাবেন"), F.Num("kcal", "Calories (optional)", "ক্যালরি (ঐচ্ছিক)"), F.Date("date", "Date", "তারিখ")),
        listOf("slot", "title", "date"), { r, _ -> r.s("title") ?: "" }, { r, l -> mealName(r.s("slot"), l) },
        defaults = mapOf("slot" to JsonPrimitive("LUNCH"), "date" to JsonPrimitive(LocalDate.now().toString()))),
).associateBy { it.name }

fun vitalName(k: String?, l: String) = when (k) { "BP" -> bn(l, "Blood pressure", "রক্তচাপ"); "SUGAR" -> bn(l, "Blood sugar", "সুগার"); "WEIGHT" -> bn(l, "Weight", "ওজন"); "PULSE" -> bn(l, "Pulse", "পালস"); else -> k ?: "" }
fun mealName(k: String?, l: String) = when (k) { "BREAKFAST" -> bn(l, "Breakfast", "নাস্তা"); "LUNCH" -> bn(l, "Lunch", "দুপুর"); "SNACK" -> bn(l, "Snack", "বিকেল"); "DINNER" -> bn(l, "Dinner", "রাত"); else -> k ?: "" }

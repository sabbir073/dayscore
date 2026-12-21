package app.dayscore.feature.tasks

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
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.TimePicker
import androidx.compose.material3.TimePickerDefaults
import androidx.compose.material3.rememberTimePickerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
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
import androidx.compose.ui.window.Dialog
import app.dayscore.LocalGraph
import app.dayscore.R
import app.dayscore.core.net.body
import app.dayscore.core.net.bool
import app.dayscore.core.net.get
import app.dayscore.core.net.int
import app.dayscore.core.net.loc
import app.dayscore.core.net.objs
import app.dayscore.core.net.str
import app.dayscore.core.util.clock
import app.dayscore.core.util.dayLetter
import app.dayscore.nav.LocalNav
import app.dayscore.nav.TaskDetail
import app.dayscore.nav.TaskEdit
import app.dayscore.ui.components.AppBar
import app.dayscore.ui.components.Btn
import app.dayscore.ui.components.BtnKind
import app.dayscore.ui.components.Card
import app.dayscore.ui.components.Chip
import app.dayscore.ui.components.Field
import app.dayscore.ui.components.Gap
import app.dayscore.ui.components.HGap
import app.dayscore.ui.components.Ic
import app.dayscore.ui.components.IconBtn
import app.dayscore.ui.components.LoadView
import app.dayscore.ui.components.StateView
import app.dayscore.ui.components.StatTile
import app.dayscore.ui.components.TimePick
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
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonObject

private val WEEK = listOf("SA", "SU", "MO", "TU", "WE", "TH", "FR")
private val WEEK_EN = listOf("Sat", "Sun", "Mon", "Tue", "Wed", "Thu", "Fri")
private val WEEK_BN = listOf("শনি", "রবি", "সোম", "মঙ্গল", "বুধ", "বৃহঃ", "শুক্র")

/** How often a task repeats, in the person's words. */
@Composable
fun repeatText(rrule: String?): String {
    val r = rrule ?: "FREQ=DAILY"
    val en = LocalLang.current == "en"
    val days = Regex("BYDAY=([A-Z,]+)").find(r)?.groupValues?.get(1)?.split(",").orEmpty()
    return when {
        r.contains("FREQ=ONCE") -> t("Once", "একবার")
        r.contains("FREQ=WEEKLY") && days.isNotEmpty() -> days.mapNotNull { WEEK.indexOf(it).takeIf { i -> i >= 0 } }.sorted()
            .joinToString(", ") { if (en) WEEK_EN[it] else WEEK_BN[it] }
        r.contains("FREQ=WEEKLY") -> t("Every week", "প্রতি সপ্তাহে")
        else -> t("Every day", "প্রতিদিন")
    }
}

/**
 * Figma 13-14 merged: one page to add or change a task. Name, how often, a time if wanted,
 * how it is done (a tap, a count or a timer), how much it counts, and a reminder.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun TaskEditScreen(id: String?) {
    val nav = LocalNav.current
    if (id == null) { TaskForm(null) { nav.popBackStack() }; return }
    val l = rememberGet("/tasks/$id/stats")
    Column(Modifier.fillMaxSize().background(Theme.c.page)) {
        LoadView(l) { d -> TaskForm(d["task"] as? JsonObject) { nav.popBackStack() } }
    }
}

@OptIn(ExperimentalLayoutApi::class, ExperimentalMaterial3Api::class)
@Composable
private fun TaskForm(task: JsonObject?, close: () -> Unit) {
    val g = LocalGraph.current
    val lang = LocalLang.current
    val c = Theme.c
    val rr = task.str("rrule") ?: "FREQ=DAILY"
    var title by rememberSaveable { mutableStateOf(task?.get("title").loc(lang)) }
    var freq by rememberSaveable { mutableStateOf(when { rr.contains("ONCE") -> "ONCE"; rr.contains("WEEKLY") -> "WEEKLY"; else -> "DAILY" }) }
    var days by rememberSaveable { mutableStateOf(Regex("BYDAY=([A-Z,]+)").find(rr)?.groupValues?.get(1)?.split(",")?.toSet() ?: setOf("SU", "MO", "TU", "WE", "TH")) }
    var time by rememberSaveable { mutableStateOf(task.str("time")) }
    var part by rememberSaveable { mutableStateOf(task.str("timeOfDay") ?: "ANY") }
    var mode by rememberSaveable { mutableStateOf(task.str("mode") ?: "TAP") }
    var target by rememberSaveable { mutableStateOf(task.int("target")?.toString() ?: "") }
    var weight by rememberSaveable { mutableStateOf(task.int("weight") ?: 5) }
    var remind by rememberSaveable { mutableStateOf(task.bool("remind") ?: true) }
    var picking by rememberSaveable { mutableStateOf(false) }
    val act = rememberAction()
    val del = rememberAction()
    val id = task.str("id")
    val rrule = when (freq) { "ONCE" -> "FREQ=ONCE"; "WEEKLY" -> "FREQ=WEEKLY;BYDAY=" + WEEK.filter { it in days }.joinToString(","); else -> "FREQ=DAILY" }
    val ok = title.isNotBlank() && (freq != "WEEKLY" || days.isNotEmpty())
    val save = {
        if (ok) act {
            val b = body(
                "title" to title.trim(), "rrule" to rrule, "time" to (time ?: kotlinx.serialization.json.JsonNull), "timeOfDay" to part,
                "mode" to mode, "target" to target.toIntOrNull(), "weight" to weight, "remind" to remind,
            )
            if (id == null) g.api.post("/tasks", b) else g.api.patch("/tasks/$id", b)
            close()
        }
    }
    Column(Modifier.fillMaxSize().background(c.page).imePadding()) {
        AppBar(if (id == null) t("New task", "নতুন কাজ") else t("Change task", "কাজ বদলান"), onBack = close)
        Column(Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(horizontal = Ds.s4)) {
            Field(title, { title = it }, t("Task name", "কাজের নাম"), placeholder = t("e.g. Walk 20 minutes", "যেমন: ২০ মিনিট হাঁটা"))
            Section(t("How often", "কতবার"))
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Chip(t("Every day", "প্রতিদিন"), freq == "DAILY", { freq = "DAILY" })
                Chip(t("Some days", "কিছু দিন"), freq == "WEEKLY", { freq = "WEEKLY" })
                Chip(t("Only once", "শুধু একবার"), freq == "ONCE", { freq = "ONCE" })
            }
            if (freq == "WEEKLY") {
                Gap(Ds.s3)
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    WEEK.forEachIndexed { i, d ->
                        val on = d in days
                        Box(
                            Modifier.weight(1f).height(44.dp).clip(CircleShape).background(if (on) c.brand else c.surface)
                                .clickable(role = Role.Checkbox) { days = if (on) days - d else days + d },
                            contentAlignment = Alignment.Center,
                        ) { Tx(if (lang == "en") WEEK_EN[i].take(2) else WEEK_BN[i].take(2), Theme.type.caption, color = if (on) c.onBrand else c.text) }
                    }
                }
            }
            Section(t("When", "কখন"))
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                listOf("ANY" to t("Any time", "যেকোনো সময়"), "MORNING" to t("Morning", "সকাল"), "AFTERNOON" to t("Afternoon", "দুপুর"), "EVENING" to t("Evening", "সন্ধ্যা"))
                    .forEach { (k, v) -> Chip(v, part == k && time == null, { part = k; time = null }) }
                Chip(time?.let { clock(it, lang) } ?: t("Pick a time", "সময় দিন"), time != null, { picking = true })
            }
            Section(t("How you do it", "কীভাবে করবেন"))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                ModeCard(R.drawable.ic_circle_check, t("One tap", "এক চাপে"), mode == "TAP", Modifier.weight(1f)) { mode = "TAP" }
                ModeCard(R.drawable.ic_hash, t("Count", "গুনে"), mode == "COUNT", Modifier.weight(1f)) { mode = "COUNT"; if (target.isBlank()) target = "8" }
                ModeCard(R.drawable.ic_timer, t("Timer", "টাইমার"), mode == "TIMER", Modifier.weight(1f)) { mode = "TIMER"; if (target.isBlank()) target = "10" }
            }
            if (mode != "TAP") {
                Gap(Ds.s3)
                Field(target, { v -> target = v.filter { it.isDigit() }.take(3) }, if (mode == "COUNT") t("How many times", "কতবার") else t("Minutes", "কত মিনিট"), type = KeyboardType.Number)
            }
            Section(t("How much it counts", "স্কোরে কতটা"))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Chip(t("A little", "অল্প"), weight <= 3, { weight = 3 })
                Chip(t("Normal", "সাধারণ"), weight in 4..6, { weight = 5 })
                Chip(t("A lot", "বেশি"), weight >= 7, { weight = 8 })
            }
            Gap(Ds.s5)
            Card(padding = PaddingValues(vertical = 4.dp)) {
                ToggleRow(t("Remind me", "মনে করিয়ে দিন"), t("A gentle note on the phone at the time.", "সময় হলে ফোনে ছোট একটা নোট।"), remind, { remind = it }, R.drawable.ic_bell)
            }
            act.error?.let { Gap(Ds.s3); Tx(it, Theme.type.small, color = c.danger) }
            if (id != null) {
                Gap(Ds.s5)
                Btn(t("Remove task", "কাজটি মুছুন"), { del { g.api.delete("/tasks/$id"); close() } }, kind = BtnKind.Danger, icon = R.drawable.ic_trash_2, busy = del.busy)
            }
            Gap(Ds.s6)
        }
        Box(Modifier.background(c.page).padding(Ds.s4)) { Btn(if (id == null) t("Add task", "কাজ যোগ করুন") else t("Save", "সেভ করুন"), save, busy = act.busy, enabled = ok) }
    }
    if (picking) TimePick(time, { time = it }) { picking = false }
}

@Composable
private fun Section(text: String) { Gap(Ds.s5); Tx(text, Theme.type.title); Gap(Ds.s3) }

@Composable
private fun ModeCard(@DrawableRes icon: Int, label: String, on: Boolean, modifier: Modifier, onClick: () -> Unit) {
    val c = Theme.c
    Column(
        modifier.clip(RoundedCornerShape(Ds.rLg)).background(if (on) c.brandSoft else c.surface).clickable(role = Role.RadioButton, onClick = onClick).padding(vertical = 14.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Ic(icon, tint = if (on) c.brand else c.text2)
        Gap(6.dp)
        Tx(label, Theme.type.caption, color = if (on) c.brand else c.text)
    }
}

/** Figma 15: every task, with a switch to pause it. Faith tasks are listed apart, so they are easy to leave alone. */
@Composable
fun ManageTasksScreen() {
    val nav = LocalNav.current
    val l = rememberGet("/tasks?all=1")
    val c = Theme.c
    Column(Modifier.fillMaxSize().background(c.page)) {
        AppBar(t("Manage tasks", "কাজ সাজান"), onBack = { nav.popBackStack() }) {
            IconBtn(R.drawable.ic_plus, { nav.navigate(TaskEdit()) }, t("Add task", "কাজ যোগ করুন"))
        }
        LoadView(l) { d ->
            val all = d.objs
            if (all.isEmpty()) {
                Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    StateView(t("No tasks yet", "এখনো কোনো কাজ নেই"), t("Add the first thing you want to do every day.", "প্রতিদিন যা করতে চান, তার প্রথমটি যোগ করুন।"), R.drawable.ic_list_checks, t("Add task", "কাজ যোগ করুন"), { nav.navigate(TaskEdit()) })
                }
                return@LoadView
            }
            Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = Ds.s4)) {
                Tx(t("Switch a task off to pause it. It comes back as it was when you switch it on.", "কোনো কাজ বন্ধ করলে তা থেমে থাকে। চালু করলে আগের মতো ফিরে আসে।"), Theme.type.small, color = c.text2)
                Gap(Ds.s4)
                val (faith, rest) = all.partition { it.str("category") == "FAITH" }
                TaskGroup(rest, l::reload)
                if (faith.isNotEmpty()) {
                    Gap(Ds.s5); Tx(t("Faith tasks", "ধর্ম পালনের কাজ"), Theme.type.title); Gap(Ds.s3)
                    TaskGroup(faith, l::reload)
                }
                Gap(Ds.s6)
            }
        }
    }
}

@Composable
private fun TaskGroup(tasks: List<JsonObject>, reload: () -> Unit) {
    val g = LocalGraph.current
    val nav = LocalNav.current
    val lang = LocalLang.current
    val c = Theme.c
    val scope = rememberCoroutineScope()
    Card(padding = PaddingValues(vertical = 4.dp)) {
        tasks.forEach { task ->
            val id = task.str("id") ?: return@forEach
            var on by rememberSaveable(id) { mutableStateOf(task.bool("paused") != true) }
            Row(Modifier.fillMaxWidth().clickable { nav.navigate(TaskEdit(id)) }.padding(horizontal = 14.dp, vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Tx(task["title"].loc(lang), Theme.type.body, color = if (on) c.text else c.text3, maxLines = 2)
                    Tx(listOfNotNull(repeatText(task.str("rrule")), task.str("time")?.let { clock(it, lang) }).joinToString(" · "), Theme.type.caption, color = c.text2)
                }
                Toggle(on, { v ->
                    on = v
                    scope.launch { runCatching { g.api.patch("/tasks/$id", body("paused" to !v)) }.onFailure { on = !v }.onSuccess { reload() } }
                }, task["title"].loc(lang))
            }
        }
    }
}

/** Figma 16: one habit over time, streak, best run, this month and the last seven days. */
@Composable
fun TaskDetailScreen(id: String) {
    val nav = LocalNav.current
    val g = LocalGraph.current
    val lang = LocalLang.current
    val c = Theme.c
    val l = rememberGet("/tasks/$id/stats")
    val act = rememberAction()
    Column(Modifier.fillMaxSize().background(c.page)) {
        AppBar("", onBack = { nav.popBackStack() }) { IconBtn(R.drawable.ic_pencil, { nav.navigate(TaskEdit(id)) }, t("Change", "বদলান")) }
        LoadView(l) { d ->
            val task = d["task"]
            val status = d["today"].str("status")
            val doneToday = status == "DONE"
            val mode = task.str("mode") ?: "TAP"
            val target = task.int("target") ?: 1
            val progress = d["today"].int("progress") ?: 0
            Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = Ds.s4)) {
                Tx(task["title"].loc(lang), Theme.type.h1)
                Tx(listOfNotNull(repeatText(task.str("rrule")), task.str("time")?.let { clock(it, lang) }).joinToString(" · "), Theme.type.small, color = c.text2)
                Gap(Ds.s5)
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    StatTile(t("Streak", "ধারা"), t("${d.int("streak") ?: 0} days", "${num(d.int("streak") ?: 0)} দিন"), R.drawable.ic_flame, c.accentSoft, Modifier.weight(1f))
                    StatTile(t("Best", "সেরা"), t("${d.int("best") ?: 0} days", "${num(d.int("best") ?: 0)} দিন"), R.drawable.ic_trophy, c.brandSoft, Modifier.weight(1f))
                    StatTile(t("30 days", "৩০ দিনে"), num(d.int("monthPercent") ?: 0) + "%", R.drawable.ic_target, c.mintSoft, Modifier.weight(1f))
                }
                Gap(Ds.s5)
                Tx(t("Last 7 days", "গত ৭ দিন"), Theme.type.title); Gap(Ds.s3)
                Card {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                        d["week"].objs.forEach { day ->
                            val s = day.str("status")
                            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                                Box(
                                    Modifier.size(34.dp).clip(CircleShape).background(when (s) { "DONE" -> c.brand; "RESTED" -> c.mintSoft; null -> c.surface2; else -> c.surface2 }),
                                    contentAlignment = Alignment.Center,
                                ) {
                                    when (s) { "DONE" -> Ic(R.drawable.ic_check, tint = c.onBrand, size = 16.dp); "RESTED" -> Ic(R.drawable.ic_moon, size = 14.dp, tint = c.text2); else -> {} }
                                }
                                Gap(4.dp)
                                Tx(dayLetter(day.str("date") ?: "", lang), Theme.type.caption, color = c.text2)
                            }
                        }
                    }
                }
                Gap(Ds.s5)
                if (status != null) {
                    if (mode == "COUNT" && !doneToday) {
                        Card {
                            Tx(t("Today: $progress of $target", "আজ: ${num(target)}-এর মধ্যে ${num(progress)}"), Theme.type.title)
                            Gap(Ds.s3)
                            app.dayscore.ui.components.Progress(progress / target.toFloat())
                            Gap(Ds.s3)
                            Btn(t("Add one", "একটি যোগ করুন"), { act { g.api.post("/tasks/$id/progress", body("add" to 1)); l.reload() } }, icon = R.drawable.ic_plus, busy = act.busy)
                        }
                    } else {
                        Btn(
                            if (doneToday) t("Undo today's tick", "আজকের টিক তুলে দিন") else t("Done today", "আজ করে ফেলেছি"),
                            { act { g.api.post("/tasks/$id/log", body("status" to if (doneToday) "PENDING" else "DONE", "date" to d.str("date"))); l.reload() } },
                            kind = if (doneToday) BtnKind.Secondary else BtnKind.Primary, icon = if (doneToday) R.drawable.ic_rotate_ccw else R.drawable.ic_check, busy = act.busy,
                        )
                        if (!doneToday) {
                            Gap(Ds.s3)
                            Btn(t("Rest today", "আজ বিশ্রাম"), { act { g.api.post("/tasks/$id/log", body("status" to "RESTED", "date" to d.str("date"))); l.reload() } }, kind = BtnKind.Ghost, icon = R.drawable.ic_moon)
                        }
                    }
                    act.error?.let { Gap(Ds.s3); Tx(it, Theme.type.small, color = c.danger) }
                }
                Gap(Ds.s6)
            }
        }
    }
}

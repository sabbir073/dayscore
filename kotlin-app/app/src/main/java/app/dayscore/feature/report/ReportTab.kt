package app.dayscore.feature.report

import android.content.Intent
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import app.dayscore.LocalGraph
import app.dayscore.R
import app.dayscore.core.net.ApiError
import app.dayscore.core.net.bool
import app.dayscore.core.net.dbl
import app.dayscore.core.net.get
import app.dayscore.core.net.int
import app.dayscore.core.net.obj
import app.dayscore.core.net.objs
import app.dayscore.core.net.str
import app.dayscore.core.util.dayLetter
import app.dayscore.core.util.longDate
import app.dayscore.feature.res.RES
import app.dayscore.feature.res.ResList
import app.dayscore.nav.Goals
import app.dayscore.nav.History
import app.dayscore.nav.LocalNav
import app.dayscore.nav.ResEdit
import app.dayscore.nav.ScoreHelp
import app.dayscore.nav.StreakInfo
import app.dayscore.nav.WeeklyReview
import app.dayscore.ui.components.AppBar
import app.dayscore.ui.components.AreaChart
import app.dayscore.ui.components.Bars
import app.dayscore.ui.components.Btn
import app.dayscore.ui.components.BtnKind
import app.dayscore.ui.components.Card
import app.dayscore.ui.components.Gap
import app.dayscore.ui.components.HGap
import app.dayscore.ui.components.Hub
import app.dayscore.ui.components.Ic
import app.dayscore.ui.components.IconBtn
import app.dayscore.ui.components.ListRow
import app.dayscore.ui.components.LoadView
import app.dayscore.ui.components.Progress
import app.dayscore.ui.components.ScoreRing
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
import java.time.LocalDate

/** Task categories in plain words, the same in every report. */
@Composable
fun categoryName(key: String?) = when (key) {
    "FAITH" -> t("Faith", "ধর্ম পালন"); "FITNESS" -> t("Fitness", "ফিটনেস"); "FOOD" -> t("Food & water", "খাবার ও পানি")
    "SLEEP" -> t("Sleep", "ঘুম"); "PHONE" -> t("Phone time", "ফোনের সময়"); "STUDY" -> t("Focus & study", "ফোকাস ও পড়া")
    "WORK" -> t("Work", "কাজ"); "MIND" -> t("Mind", "মন"); "FAMILY" -> t("Family", "পরিবার"); "FINANCE" -> t("Money", "টাকা")
    else -> t("Other", "অন্যান্য")
}

private val RANGES = listOf("week", "month", "year")

/** Figma K2.01: the Report tab. One page for today's score, the trend, every area, and the deeper reports. */
@Composable
fun ReportTab() {
    val nav = LocalNav.current
    val c = Theme.c
    val ctx = LocalContext.current
    val home = rememberGet("/home")
    val week = rememberGet("/insights?range=week")
    val month = rememberGet("/insights?range=month")
    var r by rememberSaveable { mutableIntStateOf(1) }
    val ins = rememberGet("/insights?range=${RANGES[r]}")
    val follows = home.data?.get("faith").bool("follow") == true
    val score = home.data.int("score") ?: 0
    val shareText = t("My DayScore today: $score/100. Streak ${home.data.int("streak") ?: 0} days.", "আজ আমার DayScore: ${num(score)}/১০০। ধারা ${num(home.data.int("streak") ?: 0)} দিন।")
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = Ds.s4)) {
        Row(Modifier.fillMaxWidth().padding(top = Ds.s3), verticalAlignment = Alignment.CenterVertically) {
            Tx(t("Report", "রিপোর্ট"), Theme.type.h1, Modifier.weight(1f))
            IconBtn(R.drawable.ic_share_2, {
                ctx.startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, shareText), null))
            }, t("Share", "শেয়ার"), bg = c.surface)
        }
        Gap(Ds.s3)
        Card(padding = PaddingValues(vertical = 20.dp, horizontal = 16.dp)) {
            Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally) {
                ScoreRing(score, size = 168.dp, label = t("Today's score $score of 100", "আজকের স্কোর ১০০-এর মধ্যে ${num(score)}"))
                Gap(10.dp)
                Tx(t("Today's score · out of 100", "আজকের স্কোর · ১০০-এর মধ্যে"), Theme.type.small, color = c.text2)
                Gap(10.dp)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Pill(t("7 days ${week.data.int("avgScore") ?: 0}%", "৭ দিনে ${num(week.data.int("avgScore") ?: 0)}%"))
                    Pill(t("30 days ${month.data.int("avgScore") ?: 0}%", "৩০ দিনে ${num(month.data.int("avgScore") ?: 0)}%"))
                }
            }
        }
        Gap(Ds.s4)
        Segments(listOf(t("Week", "সপ্তাহ"), t("Month", "মাস"), t("Year", "বছর")), r, Modifier) { r = it }
        Gap(Ds.s3)
        val d = ins.data
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Kpi(num(d.int("avgScore") ?: 0), t("Average score", "গড় স্কোর"), Modifier.weight(1f))
            Kpi(num(d.int("bestStreak") ?: 0), t("Best streak", "সেরা ধারা"), Modifier.weight(1f))
            Kpi(num(d.int("donePercent") ?: 0) + "%", t("Tasks done", "কাজ শেষ"), Modifier.weight(1f))
        }
        Gap(Ds.s3)
        Card {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Tx(t("Score trend", "স্কোরের ধারা"), Theme.type.title, Modifier.weight(1f))
                val ch = d.int("change") ?: 0
                if (d?.get("trend").objs.size >= 2) Row(Modifier.clip(CircleShape).background(if (ch >= 0) c.mintSoft else c.dangerSoft).padding(horizontal = 10.dp, vertical = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                    Ic(if (ch >= 0) R.drawable.ic_trending_up else R.drawable.ic_trending_down, tint = if (ch >= 0) c.mint else c.danger, size = 14.dp)
                    HGap(4.dp)
                    Tx((if (ch >= 0) "+" else "") + num(ch) + "%", Theme.type.caption, color = if (ch >= 0) c.mint else c.danger)
                }
            }
            Gap(12.dp)
            val pts = d?.get("trend").objs.map { it.int("score") ?: 0 }
            if (pts.size >= 2) AreaChart(pts) else Tx(t("Your trend shows after two days of use.", "দুই দিন ব্যবহারের পর ধারা দেখা যাবে।"), Theme.type.small, color = c.text2)
        }
        SectionTitle(t("How each area went", "কোন কাজে কেমন"))
        val mods = d?.get("modules").objs.filter { follows || it.str("key") != "FAITH" }
        Card {
            if (mods.isEmpty()) Tx(t("Nothing planned in this time yet.", "এই সময়ে এখনো কিছু পরিকল্পনা নেই।"), Theme.type.small, color = c.text2)
            mods.forEachIndexed { i, m ->
                if (i > 0) Gap(12.dp)
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Tx(categoryName(m.str("key")), Theme.type.small, Modifier.width(96.dp), maxLines = 1)
                    Progress((m.int("percent") ?: 0) / 100f, color = listOf(c.brand, c.mint, c.accent)[i % 3], modifier = Modifier.weight(1f))
                    HGap(10.dp)
                    Tx(num(m.int("percent") ?: 0) + "%", Theme.type.caption, Modifier.width(40.dp), color = c.text2)
                }
            }
        }
        Gap(Ds.s4)
        Card(padding = PaddingValues(vertical = 6.dp)) {
            val st = home.data.int("streak") ?: 0
            ListRow(t("$st-day streak", "${num(st)} দিনের ধারা"), t("Keep it going, one small task a day", "দিনে একটি ছোট কাজই যথেষ্ট"), R.drawable.ic_flame, onClick = { nav.navigate(StreakInfo) })
            ListRow(t("Weekly review", "সাপ্তাহিক রিভিউ"), t("Your last 7 days at a glance", "গত ৭ দিন এক নজরে"), R.drawable.ic_sparkles, onClick = { nav.navigate(WeeklyReview) })
            ListRow(t("Goals", "লক্ষ্য"), t("Month and year goals", "মাস ও বছরের লক্ষ্য"), R.drawable.ic_target, onClick = { nav.navigate(Goals) })
            ListRow(t("History calendar", "ইতিহাস ক্যালেন্ডার"), t("Every day's score", "প্রতিদিনের স্কোর"), R.drawable.ic_calendar, onClick = { nav.navigate(History) })
            ListRow(t("How the score works", "স্কোর কীভাবে হিসাব হয়"), null, R.drawable.ic_circle_help, onClick = { nav.navigate(ScoreHelp) })
        }
        Gap(96.dp)
    }
}

@Composable
private fun Pill(text: String) = Tx(text, Theme.type.caption, Modifier.clip(CircleShape).background(Theme.c.surface2).padding(horizontal = 12.dp, vertical = 6.dp), color = Theme.c.text2)

@Composable
private fun Kpi(value: String, label: String, modifier: Modifier) =
    Column(modifier.clip(RoundedCornerShape(Ds.rLg)).background(Theme.c.surface).padding(14.dp)) {
        Tx(value, Theme.type.h1)
        Tx(label, Theme.type.caption, color = Theme.c.text2, maxLines = 1)
    }

/** The streak: how long, the freeze days left this month, and resting today with a freeze. */
@Composable
fun StreakScreen() {
    val lang = LocalLang.current
    val g = LocalGraph.current
    val c = Theme.c
    val days = rememberGet("/days")
    val act = rememberAction()
    var msg by rememberSaveable { mutableStateOf<String?>(null) }
    Hub(t("Your streak", "আপনার ধারা"), emptyList()) {
        LoadView(days) { d ->
            Card(color = c.accentSoft) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Ic(R.drawable.ic_flame, tint = c.accentStrong, size = 40.dp)
                    HGap(12.dp)
                    Column {
                        Tx(t("${d.int("streak") ?: 0} days", "${num(d.int("streak") ?: 0)} দিন"), Theme.type.display)
                        Tx(t("Days in a row with at least one task done", "টানা যত দিন অন্তত একটি কাজ করেছেন"), Theme.type.small, color = c.text2)
                    }
                }
            }
            Gap(Ds.s3)
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                StatTile(t("Active days (30)", "সক্রিয় দিন (৩০)"), num(d.int("activeDays30") ?: 0), R.drawable.ic_calendar, c.brandSoft, Modifier.weight(1f))
                StatTile(t("Freeze days left", "বাকি ছুটির দিন"), num(d.int("freezesLeft") ?: 0), R.drawable.ic_shield_check, c.mintSoft, Modifier.weight(1f))
            }
            SectionTitle(t("Last 7 days", "গত ৭ দিন"))
            val last = d["days"].objs.takeLast(7)
            Card { Bars(last.map { it.int("score") }, last.map { dayLetter(it.str("date") ?: "", LocalLang.current) }) }
            Gap(Ds.s4)
            Tx(t("A missed day uses a freeze day by itself, so one bad day does not end your streak. Sick days and rest days never count as missed.",
                "কোনো দিন বাদ গেলে নিজে থেকেই একটি ছুটির দিন খরচ হয়, তাই একদিনের ভুলে ধারা ভাঙে না। অসুস্থ বা বিশ্রামের দিন কখনো বাদ ধরা হয় না।"), Theme.type.small, color = c.text2)
            Gap(Ds.s4)
            if (d.bool("frozenToday") == true) Tx(t("Today is a rest day. Your streak is safe.", "আজ বিশ্রামের দিন। আপনার ধারা নিরাপদ।"), Theme.type.title, color = c.mint)
            else if ((d.int("freezesLeft") ?: 0) > 0) Btn(t("Rest today with a freeze day", "আজ ছুটির দিন নিই"), {
                act { try { g.api.post("/streak/freeze"); days.reload() } catch (e: ApiError) { msg = app.dayscore.core.util.userMessage(e, lang) } }
            }, kind = BtnKind.Secondary, icon = R.drawable.ic_moon, busy = act.busy)
            msg?.let { Gap(8.dp); Tx(it, Theme.type.small, color = c.danger) }
        }
    }
}

/** The weekly review: average, tasks done, best day, mood, spending. */
@Composable
fun WeeklyReviewScreen() {
    val c = Theme.c
    val lang = LocalLang.current
    val l = rememberGet("/review/weekly")
    Hub(t("Weekly review", "সাপ্তাহিক রিভিউ"), emptyList()) {
        LoadView(l) { d ->
            Tx(t("${longDate(d.str("from"), lang)} to ${longDate(d.str("to"), lang)}", "${longDate(d.str("from"), lang)} থেকে ${longDate(d.str("to"), lang)}"), Theme.type.small, color = c.text2)
            Gap(Ds.s3)
            val days = d["days"].objs
            Card {
                Tx(t("Average score", "গড় স্কোর"), Theme.type.caption, color = c.text2)
                Tx(num(d.int("avgScore") ?: 0), Theme.type.display)
                Gap(8.dp)
                Bars(days.map { it.int("score") }, days.map { dayLetter(it.str("date") ?: "", lang) })
            }
            Gap(Ds.s3)
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                StatTile(t("Tasks done", "কাজ শেষ"), num(d.int("tasksDone") ?: 0), R.drawable.ic_circle_check, c.brandSoft, Modifier.weight(1f))
                StatTile(t("Streak", "ধারা"), num(d.int("streak") ?: 0), R.drawable.ic_flame, c.accentSoft, Modifier.weight(1f))
            }
            Gap(10.dp)
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                val mood = d.dbl("avgMood")
                StatTile(t("Average mood", "গড় মন"), mood?.let { num(String.format(java.util.Locale.US, "%.1f", it)) } ?: "–", R.drawable.ic_smile, c.mintSoft, Modifier.weight(1f))
                StatTile(t("Spent", "খরচ"), "৳" + num(d.int("spent") ?: 0), R.drawable.ic_wallet, c.surface2, Modifier.weight(1f))
            }
            d["bestDay"]?.let { b ->
                SectionTitle(t("Best day", "সেরা দিন"))
                Card { Tx(longDate(b.str("date"), lang), Theme.type.title); Tx(t("Score ${b.int("score") ?: 0}", "স্কোর ${num(b.int("score") ?: 0)}"), Theme.type.small, color = c.text2) }
            }
            val cats = d["byCategory"].obj.entries.sortedByDescending { (it.value as? kotlinx.serialization.json.JsonPrimitive)?.content?.toIntOrNull() ?: 0 }
            if (cats.isNotEmpty()) {
                SectionTitle(t("Done by area", "কোন দিকে কত কাজ"))
                Card(padding = PaddingValues(vertical = 4.dp)) {
                    cats.forEach { (k, v) -> ListRow(categoryName(k), null, trailing = { Tx(num((v as kotlinx.serialization.json.JsonPrimitive).content), Theme.type.title) }) }
                }
            }
        }
    }
}

/** Goals for the month and the year (the same goals list the Flutter app keeps). */
@Composable
fun GoalsScreen() {
    val nav = LocalNav.current
    Hub(t("Goals", "লক্ষ্য"), emptyList(), actions = { IconBtn(R.drawable.ic_plus, { nav.navigate(ResEdit("goals")) }, t("Add goal", "লক্ষ্য যোগ")) }) {
        ResList(RES.getValue("goals"), empty = t("No goals yet. Add one for this month.", "এখনো কোনো লক্ষ্য নেই। এই মাসের জন্য একটি যোগ করুন।"))
    }
}

/** The history calendar: one month, each day coloured by its score. */
@Composable
fun HistoryScreen() {
    val c = Theme.c
    val lang = LocalLang.current
    var back by rememberSaveable { mutableIntStateOf(0) }
    val first = LocalDate.now().withDayOfMonth(1).minusMonths(back.toLong())
    val last = first.plusMonths(1).minusDays(1)
    val l = rememberGet("/days?from=$first&to=$last")
    var pick by rememberSaveable { mutableStateOf<String?>(null) }
    Hub(t("History", "ইতিহাস"), emptyList()) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            IconBtn(R.drawable.ic_chevron_left, { back++; pick = null }, t("Earlier month", "আগের মাস"))
            Tx(monthName(first, lang), Theme.type.title, Modifier.weight(1f), align = androidx.compose.ui.text.style.TextAlign.Center)
            IconBtn(R.drawable.ic_chevron_right, { if (back > 0) { back--; pick = null } }, t("Next month", "পরের মাস"), tint = if (back > 0) c.text else c.text3)
        }
        Gap(8.dp)
        val byDate = l.data?.get("days").objs.associateBy { it.str("date") }
        Card(padding = PaddingValues(12.dp)) {
            val heads = if (lang == "en") listOf("M", "T", "W", "T", "F", "S", "S") else listOf("সো", "ম", "বু", "বৃ", "শু", "শ", "র")
            Row { heads.forEach { Tx(it, Theme.type.caption, Modifier.weight(1f), color = c.text2, align = androidx.compose.ui.text.style.TextAlign.Center) } }
            Gap(6.dp)
            val lead = first.dayOfWeek.value - 1
            val cells = List(lead) { null } + (1..last.dayOfMonth).map { first.withDayOfMonth(it) }
            cells.chunked(7).forEach { week ->
                Row {
                    (0 until 7).forEach { i ->
                        val day = week.getOrNull(i)
                        Box(Modifier.weight(1f).aspectRatio(1f).padding(3.dp), contentAlignment = Alignment.Center) {
                            if (day != null) {
                                val s = byDate[day.toString()]?.int("score")
                                val bg = when { s == null -> Color.Transparent; s >= 70 -> c.brand; s >= 40 -> c.brandSoft; else -> c.surface2 }
                                Box(Modifier.fillMaxSize().clip(CircleShape).background(bg).then(if (pick == day.toString()) Modifier.border(2.dp, c.accentStrong, CircleShape) else Modifier)
                                    .clickable { pick = day.toString() }, contentAlignment = Alignment.Center) {
                                    Tx(num(day.dayOfMonth), Theme.type.caption, color = when { (s ?: 0) >= 70 -> c.onBrand; day.isAfter(LocalDate.now()) -> c.text3; else -> c.text })
                                }
                            }
                        }
                    }
                }
            }
        }
        Gap(8.dp)
        Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
            Legend(c.brand, t("70+", "৭০+")); Legend(c.brandSoft, t("40-69", "৪০-৬৯")); Legend(c.surface2, t("Under 40", "৪০-এর নিচে"))
        }
        pick?.let { p ->
            val r = byDate[p]
            Gap(Ds.s3)
            Card {
                Tx(longDate(p, lang), Theme.type.title)
                if (r == null) Tx(t("No record for this day.", "এই দিনের কোনো হিসাব নেই।"), Theme.type.small, color = c.text2)
                else Tx(t("Score ${r.int("score") ?: 0} · ${r.int("done") ?: 0} of ${r.int("total") ?: 0} tasks", "স্কোর ${num(r.int("score") ?: 0)} · ${num(r.int("total") ?: 0)}টির মধ্যে ${num(r.int("done") ?: 0)}টি কাজ"), Theme.type.small, color = c.text2)
                r?.str("note")?.takeIf { it.isNotBlank() }?.let { Gap(6.dp); Tx(it, Theme.type.body) }
            }
        }
    }
}

@Composable
private fun Legend(color: Color, label: String) = Row(verticalAlignment = Alignment.CenterVertically) {
    Box(Modifier.size(12.dp).clip(CircleShape).background(color)); HGap(4.dp); Tx(label, Theme.type.caption, color = Theme.c.text2)
}

private fun monthName(d: LocalDate, lang: String): String {
    val en = listOf("January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December")
    val bn = listOf("জানুয়ারি", "ফেব্রুয়ারি", "মার্চ", "এপ্রিল", "মে", "জুন", "জুলাই", "আগস্ট", "সেপ্টেম্বর", "অক্টোবর", "নভেম্বর", "ডিসেম্বর")
    return if (lang == "en") "${en[d.monthValue - 1]} ${d.year}" else "${bn[d.monthValue - 1]} ${app.dayscore.core.util.digits(d.year.toString(), lang)}"
}

/** How the score works, in plain words. */
@Composable
fun ScoreHelpScreen() {
    val c = Theme.c
    Hub(t("How the score works", "স্কোর কীভাবে হিসাব হয়"), emptyList()) {
        val rows = listOf(
            Triple(R.drawable.ic_circle_check, t("Each task you finish adds to today's score", "প্রতিটি শেষ করা কাজ আজকের স্কোরে যোগ হয়"), t("Bigger tasks (higher weight) add more.", "বড় কাজ (বেশি গুরুত্ব) বেশি যোগ করে।")),
            Triple(R.drawable.ic_gauge, t("The score is out of 100", "স্কোর ১০০-এর মধ্যে"), t("100 means every task planned for today is done.", "১০০ মানে আজকের সব কাজ শেষ।")),
            Triple(R.drawable.ic_flame, t("A streak grows with one task a day", "দিনে একটি কাজেই ধারা বাড়ে"), t("You do not need a perfect day to keep it.", "ধারা রাখতে নিখুঁত দিন লাগে না।")),
            Triple(R.drawable.ic_sparkles, t("Faith tasks count only if you follow them", "ধর্মের কাজ শুধু অনুসরণ করলেই গোনা হয়"), t("You choose this in Faith settings. It is off unless you turn it on.", "ধর্ম সেটিংসে আপনি বেছে নেন। চালু না করলে বন্ধ থাকে।")),
            Triple(R.drawable.ic_heart, t("Sick and rest days are kind to you", "অসুস্থ ও বিশ্রামের দিনে চাপ নেই"), t("They never break your streak.", "এগুলো কখনো ধারা ভাঙে না।")),
        )
        Card(padding = PaddingValues(vertical = 6.dp)) { rows.forEach { (i, a, b) -> ListRow(a, b, i) } }
        Gap(Ds.s3)
        Tx(t("The score is a guide for you, not a test.", "স্কোর আপনার জন্য একটি দিকনির্দেশ, পরীক্ষা নয়।"), Theme.type.small, color = c.text2)
    }
}

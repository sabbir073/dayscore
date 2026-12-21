package app.dayscore.feature.faith

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.ReadOnlyComposable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.compositeOver
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.dayscore.LocalGraph
import app.dayscore.R
import app.dayscore.core.net.body
import app.dayscore.core.net.dbl
import app.dayscore.core.net.get
import app.dayscore.core.net.int
import app.dayscore.core.net.loc
import app.dayscore.core.net.objs
import app.dayscore.core.net.str
import app.dayscore.core.util.clock
import app.dayscore.core.util.longDate
import app.dayscore.feature.home.Ticks
import app.dayscore.feature.home.isDone
import app.dayscore.nav.FaithOptIn
import app.dayscore.nav.FaithTool
import app.dayscore.nav.LocalNav
import app.dayscore.nav.TaskDetail
import app.dayscore.ui.components.Btn
import app.dayscore.ui.components.BtnKind
import app.dayscore.ui.components.Card
import app.dayscore.ui.components.Gap
import app.dayscore.ui.components.HGap
import app.dayscore.ui.components.Ic
import app.dayscore.ui.components.LoadView
import app.dayscore.ui.components.Progress
import app.dayscore.ui.components.SectionTitle
import app.dayscore.ui.components.Tx
import app.dayscore.ui.components.rememberGet
import app.dayscore.ui.theme.Ds
import app.dayscore.ui.theme.LocalLang
import app.dayscore.ui.theme.Theme
import app.dayscore.ui.theme.num
import app.dayscore.ui.theme.t
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import java.time.Duration
import java.time.LocalDate
import java.time.LocalDateTime

/** One faith's colours. They appear only inside the Faith space. */
data class FaithPal(val primary: Color, val soft: Color, val deep: Color, val accent: Color, val bg: Int, val charM: Int, val charF: Int)

private val ISLAM = FaithPal(Color(0xFF0E7C5A), Color(0xFFDDF1E8), Color(0xFF06362A), Color(0xFFD4A63A), R.drawable.faith_bg_islam, R.drawable.char_islam_m_wave, R.drawable.char_islam_f_wave)
private val SANATAN = FaithPal(Color(0xFFE8541C), Color(0xFFFDE6DA), Color(0xFF6E1414), Color(0xFFFFB627), R.drawable.faith_bg_sanatan, R.drawable.char_sanatan_m_wave, R.drawable.char_sanatan_f_wave)
private val BUDDHIST = FaithPal(Color(0xFFC27F14), Color(0xFFF7EBD3), Color(0xFF3A2610), Color(0xFFEE8FB3), R.drawable.faith_bg_buddhist, R.drawable.char_buddhist_m_wave, R.drawable.char_buddhist_f_wave)
private val CHRISTIAN = FaithPal(Color(0xFF2456C8), Color(0xFFE2E9FA), Color(0xFF0C1A45), Color(0xFFE0B23A), R.drawable.faith_bg_christian, R.drawable.char_christian_m_wave, R.drawable.char_christian_f_wave)

fun faithPal(code: String?) = when (code?.uppercase()) { "HINDUISM", "SANATAN" -> SANATAN; "BUDDHISM" -> BUDDHIST; "CHRISTIANITY" -> CHRISTIAN; else -> ISLAM }

/** The soft card colour, darkened in the dark theme. */
@Composable @ReadOnlyComposable
fun FaithPal.card(): Color = if (Theme.c.page.luminance() < .4f) primary.copy(alpha = .22f).compositeOver(Theme.c.surface) else soft

/** The faith colour for text and icons: lighter on the dark theme, so it stays readable. */
@Composable @ReadOnlyComposable
fun FaithPal.ink(): Color = if (Theme.c.page.luminance() < .4f) lerp(primary, Color.White, .5f) else primary

val PRAYER_KEYS = listOf("Fajr", "Dhuhr", "Asr", "Maghrib", "Isha")

@Composable
fun prayerNames() = listOf(t("Fajr", "ফজর"), t("Dhuhr", "যোহর"), t("Asr", "আসর"), t("Maghrib", "মাগরিব"), t("Isha", "এশা"))

/** Prayer times for a day from /faith/today's prayer block and the person's own settings. */
fun prayerTimesFor(f: JsonElement?, settings: JsonElement?, day: LocalDate = LocalDate.now()): List<LocalDateTime>? {
    val p = f?.get("prayer") ?: return null
    val lat = p.dbl("lat") ?: return null
    val lng = p.dbl("lng") ?: return null
    return PrayerTimes.of(day, lat, lng, settings.str("prayerMethod") ?: p.str("method") ?: "KARACHI", settings.str("madhab") ?: p.str("madhab") ?: "HANAFI")
}

/** One step of the faith day: a prayer at its time, or a followed routine. */
private class Step(val at: LocalDateTime?, val name: String, val sub: String, val task: JsonObject?, val prayer: Boolean = false)

/** Figma K2.03: the Faith space. Only for people who follow; its own colours live here and nowhere else. */
@Composable
fun FaithSpaceScreen() {
    val nav = LocalNav.current
    val g = LocalGraph.current
    val lang = LocalLang.current
    val c = Theme.c
    val me = g.session.current
    val settings = me?.get("profile")?.get("settings")
    val female = settings.str("gender")?.uppercase() == "FEMALE"
    val faith = rememberGet("/faith/today")
    val qada = rememberGet("/qada")
    val festivals = rememberGet("/festivals")
    val ticks = remember { Ticks() }
    val scope = rememberCoroutineScope()
    var now by remember { mutableStateOf(LocalDateTime.now()) }
    LaunchedEffect(Unit) { while (true) { delay(30_000); now = LocalDateTime.now() } }
    val names = prayerNames()
    val rakat = listOf(t("2 rakat fard", "২ রাকাত ফরজ"), t("4 rakat fard", "৪ রাকাত ফরজ"), t("4 rakat fard", "৪ রাকাত ফরজ"), t("3 rakat fard", "৩ রাকাত ফরজ"), t("4 rakat fard · witr", "৪ রাকাত ফরজ · বিতর"))
    Box(Modifier.fillMaxSize().background(c.page)) {
        LoadView(faith) { f ->
            val pal = faithPal(f.str("religionCode"))
            val islam = f.str("layout") == "PRAYER_TIMES"
            val tasks = f["tasks"].objs
            fun done(x: JsonObject?) = x != null && (ticks.map[x.str("id")] ?: x.isDone())
            fun tick(x: JsonObject, on: Boolean) {
                val id = x.str("id") ?: return
                ticks.map[id] = on
                scope.launch { runCatching { g.api.sendOrQueue("POST", "/tasks/$id/log", body("status" to if (on) "DONE" else "PENDING", "date" to LocalDate.now().toString())) }.onFailure { ticks.map.remove(id) } }
            }
            val steps = mutableListOf<Step>()
            val used = mutableSetOf<JsonObject>()
            val times = if (islam) prayerTimesFor(f, settings) else null
            times?.forEachIndexed { i, at ->
                val task = tasks.firstOrNull { it["title"].str("en")?.lowercase()?.startsWith(PRAYER_KEYS[i].lowercase()) == true }
                task?.let { used += it }
                steps += Step(at, names[i], rakat[i], task, prayer = true)
            }
            tasks.filter { it !in used }.forEach { x ->
                val at = x.str("time")?.let { runCatching { LocalDate.now().atTime(java.time.LocalTime.parse(it.take(5))) }.getOrNull() }
                steps += Step(at, x["title"].loc(lang), x.int("minutes")?.let { m -> t("$m min", "${num(m)} মিনিট") } ?: "", x)
            }
            steps.sortBy { it.at ?: LocalDateTime.MAX }
            val prayers = steps.filter { it.prayer }
            val counted = if (prayers.isNotEmpty()) prayers else steps
            val doneCount = counted.count { done(it.task) }
            val total = counted.size
            val next = steps.firstOrNull { !done(it.task) && it.at != null && it.at.isAfter(now.minusMinutes(30)) }

            Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState())) {
                // Hero
                Box(Modifier.fillMaxWidth().heightIn(min = 300.dp).clip(RoundedCornerShape(bottomStart = 32.dp, bottomEnd = 32.dp))
                    .background(Brush.verticalGradient(listOf(pal.primary, pal.deep)))) {
                    Image(painterResource(pal.bg), null, Modifier.matchParentSize().alpha(.35f), contentScale = ContentScale.Crop)
                    Image(painterResource(if (female) pal.charF else pal.charM), null, Modifier.align(Alignment.BottomEnd).padding(end = 12.dp, bottom = 40.dp).size(150.dp, 200.dp), contentScale = ContentScale.Fit)
                    Column(Modifier.statusBarsPadding().padding(start = Ds.s4, end = Ds.s4, top = 12.dp, bottom = 52.dp)) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Tx(longDate(LocalDate.now().toString(), lang), Theme.type.caption, Modifier.weight(1f), color = Color.White.copy(alpha = .8f))
                            Box(Modifier.size(44.dp).clip(CircleShape).background(Color.White.copy(alpha = .14f)).clickable(role = Role.Button) { nav.popBackStack() }, contentAlignment = Alignment.Center) {
                                Ic(R.drawable.ic_x, tint = Color.White, label = t("Close", "বন্ধ"))
                            }
                        }
                        Gap(4.dp)
                        Tx(if (islam) t("Assalamu alaikum,", "আসসালামু আলাইকুম,") else t("Welcome,", "স্বাগতম,"), Theme.type.title, color = Color.White)
                        Tx(me.str("name")?.substringBefore(' ') ?: "", Theme.type.h1, color = pal.accent, maxLines = 1)
                        Gap(8.dp)
                        Tx(if (islam) t("Today's prayers", "আজকের নামাজ") else t("Today's routines", "আজকের রুটিন"), Theme.type.small, color = Color.White.copy(alpha = .85f))
                        Row(verticalAlignment = Alignment.Bottom) {
                            Tx(num(doneCount), Theme.type.display.copy(fontSize = 72.sp, lineHeight = 72.sp, platformStyle = androidx.compose.ui.text.PlatformTextStyle(includeFontPadding = false), lineHeightStyle = androidx.compose.ui.text.style.LineHeightStyle(androidx.compose.ui.text.style.LineHeightStyle.Alignment.Center, androidx.compose.ui.text.style.LineHeightStyle.Trim.Both)), color = Color.White)
                            HGap(4.dp)
                            Tx("/" + num(total), Theme.type.h2, Modifier.padding(bottom = 8.dp), color = Color.White.copy(alpha = .8f))
                        }
                        Row(Modifier.clip(CircleShape).background(Color.White.copy(alpha = .14f)).padding(horizontal = 12.dp, vertical = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                            Ic(R.drawable.ic_flame, tint = pal.accent, size = 14.dp); HGap(6.dp)
                            Tx(t("Adds to your score", "আপনার স্কোরে যোগ হচ্ছে"), Theme.type.caption, color = Color.White)
                        }
                    }
                }
                Column(Modifier.padding(horizontal = Ds.s4).offset(y = (-28).dp)) {
                    // Next prayer or routine
                    next?.let { s ->
                        Row(Modifier.fillMaxWidth().shadow(10.dp, RoundedCornerShape(Ds.rXl)).clip(RoundedCornerShape(Ds.rXl)).background(c.surface).padding(16.dp), verticalAlignment = Alignment.CenterVertically) {
                            Box(Modifier.size(64.dp).clip(RoundedCornerShape(topStart = 32.dp, topEnd = 32.dp, bottomStart = 10.dp, bottomEnd = 10.dp)).background(pal.deep), contentAlignment = Alignment.Center) {
                                Ic(if (islam) R.drawable.ic_moon else R.drawable.ic_sparkles, tint = pal.accent, size = 26.dp)
                            }
                            HGap(14.dp)
                            Column(Modifier.weight(1f)) {
                                Tx(if (islam) t("Next prayer", "পরের নামাজ") else t("Next", "পরের কাজ"), Theme.type.caption, color = pal.ink())
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Tx(s.name, Theme.type.h2, maxLines = 1); HGap(8.dp)
                                    s.at?.let { Tx(clock("%02d:%02d".format(it.hour, it.minute), lang), Theme.type.h2, color = pal.ink()) }
                                }
                                val left = s.at?.let { Duration.between(now, it) }
                                Tx(listOfNotNull(left?.takeIf { !it.isNegative }?.let { d -> t("in " + (if (d.toHours() > 0) "${d.toHours()}h " else "") + "${d.toMinutesPart()}m", (if (d.toHours() > 0) "${num(d.toHours())} ঘণ্টা " else "") + "${num(d.toMinutesPart())} মিনিট পর") } ?: t("now", "এখন"),
                                    t("$doneCount/$total done", "${num(doneCount)}/${num(total)} আদায়")).joinToString(" · "), Theme.type.caption, color = c.text2)
                                Gap(6.dp)
                                Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                                    (0 until total.coerceAtMost(8)).forEach { i ->
                                        val st = counted.getOrNull(i)
                                        Box(Modifier.size(if (st == s) 18.dp else 10.dp, 6.dp).clip(CircleShape).background(when { done(st?.task) -> pal.primary; st == s -> pal.accent; else -> c.track }))
                                    }
                                }
                            }
                            s.task?.let { task ->
                                Box(Modifier.size(48.dp).clip(CircleShape).background(pal.primary).clickable(role = Role.Button) { tick(task, true) }, contentAlignment = Alignment.Center) {
                                    Ic(R.drawable.ic_check, tint = Color.White, label = t("Mark done", "আদায় হয়েছে"))
                                }
                            }
                        }
                        Gap(Ds.s3)
                    }
                    // Today's message
                    f["daily"]?.let { d ->
                        Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(Ds.rLg)).background(pal.card()).clickable { nav.navigate(FaithTool("message")) }.padding(16.dp)) {
                            Tx(t("Today's message", "আজকের বাণী"), Theme.type.caption, color = pal.ink())
                            Gap(4.dp)
                            Tx("“" + d["body"].loc(lang).lines().first().trim().trim('“', '”', '"').take(140) + "”", Theme.type.title, maxLines = 3)
                            Gap(4.dp)
                            Tx("— " + (d.str("reference")?.let { faithRef(it, lang) } ?: d["title"].loc(lang)), Theme.type.caption, color = pal.ink())
                        }
                        Gap(Ds.s3)
                    }
                    // Tasbih and the counts
                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        val beads = g.prefs.num(g.session.own("dhikr.${LocalDate.now()}"))
                        Column(Modifier.weight(1f).height(180.dp).clip(RoundedCornerShape(Ds.rLg)).background(pal.deep).clickable { nav.navigate(FaithTool("tasbih")) }.padding(16.dp)) {
                            Ic(if (islam) R.drawable.ic_moon else R.drawable.ic_sparkles, tint = pal.accent, size = 26.dp)
                            Box(Modifier.weight(1f))
                            Tx(counterName(), Theme.type.small, color = Color.White.copy(alpha = .85f))
                            Tx(num(beads), Theme.type.display, color = Color.White)
                            Tx(t("today", "আজ"), Theme.type.caption, color = Color.White.copy(alpha = .7f))
                        }
                        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                            val tDone = tasks.count { done(it) }
                            MiniStat(R.drawable.ic_list_checks, t("Routines I follow", "যে কাজগুলো মানছি"), num(tDone) + "/" + num(tasks.size), if (tasks.isEmpty()) 0f else tDone / tasks.size.toFloat(), pal) { nav.navigate(FaithTool("routines")) }
                            if (islam) {
                                val left = qada.data.int("left") ?: 0
                                val tot = qada.data.int("total") ?: 0
                                MiniStat(R.drawable.ic_history, t("Qada prayers", "কাজা নামাজ"), t("$left left", "${num(left)} বাকি"), if (tot == 0) 1f else 1 - left / tot.toFloat(), pal) { nav.navigate(FaithTool("qada")) }
                            } else {
                                // The next day of this faith, or simply the next special day.
                                val days = festivals.data?.objs.orEmpty()
                                val day = days.firstOrNull { it.str("religionCode")?.uppercase() == myFaith() } ?: days.firstOrNull()
                                val n = day?.int("inDays") ?: 0
                                val whenText = when { day == null -> t("Days ahead", "সামনের দিন"); n <= 0 -> t("Today", "আজ"); n == 1 -> t("Tomorrow", "কাল"); else -> t("In $n days", "${num(n)} দিন পর") }
                                MiniStat(R.drawable.ic_calendar, whenText, day?.get("title")?.loc(lang) ?: t("Festivals", "উৎসব"), null, pal) { nav.navigate(FaithTool("days")) }
                            }
                        }
                    }
                    // The whole day
                    SectionTitle(if (islam) t("Today's prayers", "আজকের নামাজ") else t("Today", "আজ"))
                    Card(padding = PaddingValues(vertical = 6.dp)) {
                        if (steps.isEmpty()) Tx(t("No routines for today. Pick some in Routines I follow.", "আজ কোনো রুটিন নেই। ‘যে কাজগুলো মানছি’ থেকে বেছে নিন।"), Theme.type.small, Modifier.padding(16.dp), color = c.text2)
                        steps.forEach { s ->
                            val d = done(s.task)
                            Row(Modifier.fillMaxWidth().clickable(enabled = s.task != null) { nav.navigate(TaskDetail(s.task?.str("id") ?: "")) }.padding(horizontal = 16.dp, vertical = 10.dp), verticalAlignment = Alignment.CenterVertically) {
                                Tx(s.at?.let { clock("%02d:%02d".format(it.hour, it.minute), lang) } ?: "–", Theme.type.caption, Modifier.width(84.dp), color = if (s == next) pal.primary else c.text2)
                                Column(Modifier.weight(1f)) {
                                    Tx(s.name, Theme.type.title, color = if (d) c.text2 else c.text)
                                    if (s.sub.isNotBlank()) Tx(s.sub, Theme.type.caption, color = c.text2)
                                }
                                if (s.task != null) Box(Modifier.size(Ds.touch).clickable(role = Role.Checkbox) { tick(s.task, !d) }, contentAlignment = Alignment.Center) {
                                    Box(Modifier.size(28.dp).clip(CircleShape).background(if (d) pal.primary else c.surface2), contentAlignment = Alignment.Center) {
                                        if (d) Ic(R.drawable.ic_check, tint = Color.White, size = 16.dp, label = t("Done", "হয়েছে"))
                                    }
                                }
                                else Tx(t("Not followed", "অনুসরণ নেই"), Theme.type.caption, color = c.text3)
                            }
                        }
                    }
                    // Tools
                    SectionTitle(t("Tools", "সহায়ক"))
                    val tools = buildList {
                        if (islam) {
                            add(Triple(R.drawable.ic_book_open, t("Quran", "কুরআন"), "quran"))
                            add(Triple(R.drawable.ic_heart_handshake, t("Duas", "দোয়া"), "duas"))
                            add(Triple(R.drawable.ic_scroll_text, t("Hadith", "হাদিস"), "hadith"))
                            add(Triple(R.drawable.ic_graduation_cap, t("Learn to pray", "নামাজ শিখুন"), "learnpray"))
                        }
                        // The plans are Quran plans, so other faiths do not get the button.
                        if (islam) add(Triple(R.drawable.ic_calendar_check, t("Reading plans", "পড়ার পরিকল্পনা"), "plans"))
                        add(Triple(R.drawable.ic_lightbulb, t("Learning library", "শেখার লাইব্রেরি"), "learn"))
                        add(Triple(R.drawable.ic_calendar, t("Days ahead", "সামনের দিন"), "days"))
                        add(Triple(R.drawable.ic_notebook_pen, t("Today's message", "আজকের বাণী"), "message"))
                        if (islam) add(Triple(R.drawable.ic_bell_ring, t("Prayer settings", "নামাজের সেটিংস"), "prayer-settings"))
                    }
                    tools.chunked(2).forEach { row ->
                        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                            row.forEach { (icon, label, key) ->
                                Row(Modifier.weight(1f).clip(RoundedCornerShape(Ds.rLg)).background(c.surface).clickable { nav.navigate(FaithTool(key)) }.padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
                                    Box(Modifier.size(36.dp).clip(RoundedCornerShape(Ds.rSm)).background(pal.card()), contentAlignment = Alignment.Center) { Ic(icon, tint = pal.ink(), size = 18.dp) }
                                    HGap(10.dp)
                                    Tx(label, Theme.type.small, maxLines = 2)
                                }
                            }
                            if (row.size == 1) Box(Modifier.weight(1f))
                        }
                        Gap(10.dp)
                    }
                    Gap(Ds.s4)
                    Btn(t("Faith settings", "ধর্মীয় সেটিং"), { nav.navigate(FaithOptIn) }, kind = BtnKind.Ghost, icon = R.drawable.ic_settings)
                    Gap(Ds.s6)
                }
            }
            app.dayscore.ui.components.StatusBarFor(pal.primary)
            app.dayscore.ui.components.StatusBarStrip(pal.primary)
        }
    }
}

@Composable
private fun MiniStat(icon: Int, label: String, value: String, f: Float?, pal: FaithPal, onClick: () -> Unit) {
    val c = Theme.c
    Column(Modifier.fillMaxWidth().height(85.dp).clip(RoundedCornerShape(Ds.rLg)).background(c.surface).clickable(onClick = onClick).padding(12.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) { Ic(icon, tint = pal.ink(), size = 16.dp); HGap(6.dp); Tx(label, Theme.type.caption, color = c.text2, maxLines = 1) }
        Tx(value, Theme.type.h2, maxLines = 1)
        if (f != null) Progress(f, pal.primary, h = 6.dp)
    }
}

package app.dayscore.feature.faith

import android.view.HapticFeedbackConstants
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.dayscore.LocalGraph
import app.dayscore.R
import app.dayscore.core.net.ApiError
import app.dayscore.core.net.bool
import app.dayscore.core.net.body
import app.dayscore.core.net.get
import app.dayscore.core.net.int
import app.dayscore.core.net.loc
import app.dayscore.core.net.obj
import app.dayscore.core.net.objs
import app.dayscore.core.net.str
import app.dayscore.core.util.clock
import app.dayscore.core.util.longDate
import app.dayscore.feature.plan.Routines
import app.dayscore.nav.LocalNav
import app.dayscore.nav.QuranRead
import app.dayscore.ui.components.AppBar
import app.dayscore.ui.components.Btn
import app.dayscore.ui.components.BtnKind
import app.dayscore.ui.components.Card
import app.dayscore.ui.components.Chip
import app.dayscore.ui.components.Field
import app.dayscore.ui.components.Gap
import app.dayscore.ui.components.HGap
import app.dayscore.ui.components.Hub
import app.dayscore.ui.components.Ic
import app.dayscore.ui.components.IconBtn
import app.dayscore.ui.components.ListRow
import app.dayscore.ui.components.LoadView
import app.dayscore.ui.components.Progress
import app.dayscore.ui.components.SectionTitle
import app.dayscore.ui.components.SelectCard
import app.dayscore.ui.components.Toggle
import app.dayscore.ui.components.Tx
import app.dayscore.ui.components.rememberAction
import app.dayscore.ui.components.rememberGet
import app.dayscore.ui.theme.Ds
import app.dayscore.ui.theme.LocalLang
import app.dayscore.ui.theme.Theme
import app.dayscore.ui.theme.num
import app.dayscore.ui.theme.t
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import java.time.LocalDate

/** The colours of the person's own faith, for the tools inside the Faith space. */
@Composable
fun myFaith(): String = LocalGraph.current.session.current?.get("profile").str("religionCode")?.uppercase().orEmpty()

/** What the prayer counter is called in each faith. */
@Composable
fun counterName(): String = when (myFaith()) {
    "ISLAM" -> t("Tasbih", "তাসবিহ")
    "CHRISTIANITY" -> t("Prayer count", "প্রার্থনা গণনা")
    else -> t("Japa", "জপ")
}

@Composable
fun myPal(): FaithPal = faithPal(LocalGraph.current.session.current?.get("profile").str("religionCode"))

/** Every tool of the Faith space opens here by its key. */
@Composable
fun FaithToolScreen(key: String) = when (key) {
    "quran" -> QuranHome()
    "duas" -> DuasScreen()
    "hadith" -> HadithScreen()
    "learnpray" -> Hub(t("Learn to pray", "নামাজ শিখুন"), emptyList()) { Routines("PRAYER") }
    "plans" -> ReadingPlansScreen()
    "learn" -> LearnScreen()
    "days" -> DaysAheadScreen()
    "message" -> MessageScreen()
    "prayer-settings" -> PrayerSettingsScreen()
    "tasbih" -> TasbihScreen()
    "qada" -> QadaScreen()
    else -> FaithRoutinesScreen()
}

/** Arabic text, right to left, larger. */
@Composable
fun Arabic(text: String, modifier: Modifier = Modifier, size: Int = 26, align: TextAlign = TextAlign.Right) =
    Tx(text, Theme.type.body.copy(fontSize = size.sp, lineHeight = (size * 1.9).sp, textDirection = TextDirection.Rtl), modifier.fillMaxWidth(), align = align)

// ---- Quran ------------------------------------------------------------------------------------------------------------

@Composable
private fun QuranHome() {
    val nav = LocalNav.current
    val lang = LocalLang.current
    val c = Theme.c
    val pal = myPal()
    val surahs = rememberGet("/quran/surahs")
    val state = rememberGet("/quran/state")
    val marks = rememberGet("/quran/bookmarks")
    var q by rememberSaveable { mutableStateOf("") }
    Hub(t("Quran", "কুরআন"), listOf(t("Surahs", "সূরা"), t("Bookmarks", "বুকমার্ক"))) { tab ->
        if (tab == 0) {
            val all = surahs.data.objs
            state.data?.let { s ->
                val n = s.int("lastSurah") ?: 1
                val sura = all.firstOrNull { it.int("number") == n }
                Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(Ds.rLg)).background(pal.deep).clickable { nav.navigate(QuranRead(n, s.int("lastAyah") ?: 1)) }.padding(16.dp)) {
                    Tx(t("Continue reading", "যেখানে ছিলেন"), Theme.type.caption, color = pal.accent)
                    Tx(sura?.get("name").loc(lang).ifBlank { t("Surah $n", "সূরা ${num(n)}") }, Theme.type.h2, color = Color.White)
                    Tx(t("Ayah ${s.int("lastAyah") ?: 1}", "আয়াত ${num(s.int("lastAyah") ?: 1)}"), Theme.type.small, color = Color.White.copy(alpha = .8f))
                }
                Gap(Ds.s3)
            }
            Field(q, { q = it }, t("Find a surah", "সূরা খুঁজুন"), placeholder = t("Name or number", "নাম বা নম্বর"), leading = R.drawable.ic_search)
            Gap(Ds.s3)
            LoadView(surahs) {
                val shown = all.filter { s -> q.isBlank() || listOf(s.int("number").toString(), s["name"].loc("en"), s["name"].loc("bn"), s.str("nameAr")).any { it?.contains(q.trim(), ignoreCase = true) == true } }
                Card(padding = PaddingValues(vertical = 4.dp)) {
                    shown.forEach { s ->
                        val n = s.int("number") ?: 1
                        Row(Modifier.fillMaxWidth().clickable { nav.navigate(QuranRead(n)) }.padding(horizontal = 16.dp, vertical = 10.dp), verticalAlignment = Alignment.CenterVertically) {
                            Box(Modifier.size(36.dp).clip(RoundedCornerShape(10.dp)).background(pal.card()), contentAlignment = Alignment.Center) { Tx(num(n), Theme.type.caption, color = pal.ink()) }
                            HGap(12.dp)
                            Column(Modifier.weight(1f)) {
                                Tx(s["name"].loc(lang), Theme.type.title, maxLines = 1)
                                Tx(listOf(s["meaning"].loc(lang), t("${s.int("ayahs") ?: 0} ayahs", "${num(s.int("ayahs") ?: 0)} আয়াত")).filter { it.isNotBlank() }.joinToString(" · "), Theme.type.caption, color = c.text2, maxLines = 1)
                            }
                            Tx(s.str("nameAr") ?: "", Theme.type.title.copy(fontSize = 20.sp), color = pal.ink())
                        }
                    }
                }
            }
        } else LoadView(marks) { d ->
            val rows = d.objs
            if (rows.isEmpty()) Card { Tx(t("Tap the bookmark on any ayah to keep it here.", "যেকোনো আয়াতের বুকমার্কে চাপ দিলে এখানে থাকবে।"), Theme.type.small, color = c.text2) }
            else Card(padding = PaddingValues(vertical = 4.dp)) {
                rows.forEach { b -> ListRow(b["name"].loc(lang).ifBlank { t("Surah ${b.int("surah")}", "সূরা ${num(b.int("surah") ?: 0)}") }, t("Ayah ${b.int("ayah")}", "আয়াত ${num(b.int("ayah") ?: 0)}"), R.drawable.ic_bookmark, onClick = { nav.navigate(QuranRead(b.int("surah") ?: 1, b.int("ayah") ?: 1)) }) }
            }
        }
    }
}

/** One surah: Arabic with the reader's translation, bookmarks, and the place kept for next time. */
@Composable
fun QuranReadScreen(n: Int, start: Int) {
    val g = LocalGraph.current
    val nav = LocalNav.current
    val lang = LocalLang.current
    val c = Theme.c
    val pal = myPal()
    val l = rememberGet("/quran/surahs/$n")
    val list = rememberLazyListState(initialFirstVisibleItemIndex = (start - 1).coerceAtLeast(0) + if (start > 1) 1 else 0)
    val scope = rememberCoroutineScope()
    val marked = remember(l.data) { mutableStateOf(l.data?.get("bookmarks").let { b -> (b as? kotlinx.serialization.json.JsonArray)?.mapNotNull { (it as? JsonPrimitive)?.content?.toIntOrNull() }?.toSet() ?: emptySet() }) }
    DisposableEffect(n) {
        onDispose {
            val ayah = (list.firstVisibleItemIndex).coerceAtLeast(1)
            g.appScope.launch { runCatching { g.api.post("/quran/state", body("lastSurah" to n, "lastAyah" to ayah)) } }
        }
    }
    Column(Modifier.fillMaxSize().background(c.page)) {
        AppBar(l.data?.get("name").loc(lang).ifBlank { t("Quran", "কুরআন") }, onBack = { nav.popBackStack() })
        LoadView(l) { d ->
            val ayahs = d["ayahs"].objs
            LazyColumn(Modifier.weight(1f), state = list, contentPadding = PaddingValues(start = Ds.s4, end = Ds.s4, bottom = 96.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                item {
                    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(Ds.rLg)).background(pal.deep).padding(20.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                        Tx(d.str("nameAr") ?: "", Theme.type.h1.copy(fontSize = 32.sp, lineHeight = 48.sp), color = pal.accent)
                        Tx(d["name"].loc(lang), Theme.type.h2, color = Color.White)
                        Tx(listOf(d["meaning"].loc(lang), t("${ayahs.size} ayahs", "${num(ayahs.size)} আয়াত"), if (d.str("revelation") == "MEDINAN") t("Medinan", "মাদানি") else t("Meccan", "মাক্কি")).filter { it.isNotBlank() }.joinToString(" · "), Theme.type.caption, color = Color.White.copy(alpha = .8f))
                        if (n != 1 && n != 9) { Gap(12.dp); Tx("بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ", Theme.type.h2.copy(fontSize = 24.sp, lineHeight = 40.sp), color = Color.White) }
                    }
                }
                itemsIndexed(ayahs) { _, a ->
                    val no = a.int("ayah") ?: 0
                    val on = no in marked.value
                    Card {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Box(Modifier.size(32.dp).clip(CircleShape).background(pal.card()), contentAlignment = Alignment.Center) { Tx(num(no), Theme.type.caption, color = pal.ink()) }
                            Box(Modifier.weight(1f))
                            IconBtn(R.drawable.ic_bookmark, {
                                marked.value = if (on) marked.value - no else marked.value + no
                                scope.launch { runCatching { if (on) g.api.delete("/quran/bookmarks/$n/$no") else g.api.post("/quran/bookmarks", body("surah" to n, "ayah" to no)) } }
                            }, if (on) t("Remove bookmark", "বুকমার্ক সরান") else t("Bookmark", "বুকমার্ক"), tint = if (on) pal.primary else c.text3)
                        }
                        Arabic(a.str("arabic") ?: "")
                        val tr = a["translations"].objs
                        val text = (tr.firstOrNull { it.str("language") == lang } ?: tr.firstOrNull())?.str("text")
                        if (!text.isNullOrBlank()) { Gap(8.dp); Tx(text, Theme.type.body, color = c.text2) }
                    }
                }
                item {
                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        if (n > 1) Btn(t("Previous surah", "আগের সূরা"), { nav.navigate(QuranRead(n - 1)) { popUpTo(QuranRead(n, start)) { inclusive = true } } }, Modifier.weight(1f), kind = BtnKind.Secondary)
                        if (n < 114) Btn(t("Next surah", "পরের সূরা"), { nav.navigate(QuranRead(n + 1)) { popUpTo(QuranRead(n, start)) { inclusive = true } } }, Modifier.weight(1f), kind = BtnKind.Secondary, icon = R.drawable.ic_chevron_right)
                    }
                }
            }
        }
    }
}

// ---- Duas and hadith --------------------------------------------------------------------------------------------------

@Composable
private fun DuasScreen() {
    val lang = LocalLang.current
    val c = Theme.c
    val pal = myPal()
    val l = rememberGet("/duas")
    var pick by rememberSaveable { mutableStateOf<String?>(null) }
    Hub(t("Duas", "দোয়া"), emptyList()) {
        LoadView(l) { d ->
            val all = d.objs
            val situations = all.mapNotNull { it.str("situation") }.distinct()
            Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Chip(t("All", "সব"), pick == null, { pick = null })
                situations.forEach { s -> Chip(situationName(s), pick == s, { pick = s }) }
            }
            Gap(Ds.s3)
            all.filter { pick == null || it.str("situation") == pick }.forEach { a ->
                Card {
                    Tx(a["title"].loc(lang), Theme.type.title)
                    Gap(8.dp)
                    Arabic(a.str("original") ?: "", size = 22)
                    a.str("translit")?.takeIf { it.isNotBlank() }?.let { Gap(6.dp); Tx(it, Theme.type.small, color = pal.ink()) }
                    Gap(6.dp)
                    Tx(a.str(lang) ?: a.str("bn") ?: "", Theme.type.body, color = c.text2)
                    a.str("reference")?.takeIf { it.isNotBlank() }?.let { Gap(6.dp); Tx("— " + faithRef(it, lang), Theme.type.caption, color = c.text3) }
                }
                Gap(10.dp)
            }
        }
    }
}

@Composable
private fun situationName(s: String) = when (s.uppercase()) {
    "MORNING" -> t("Morning", "সকাল"); "EVENING" -> t("Evening", "সন্ধ্যা"); "SLEEP" -> t("Sleep", "ঘুম"); "FOOD", "EATING" -> t("Food", "খাবার")
    "TRAVEL" -> t("Travel", "ভ্রমণ"); "HOME" -> t("Home", "ঘর"); "SICK", "ILLNESS" -> t("Sickness", "অসুস্থতা"); "WORRY", "ANXIETY", "HARDSHIP" -> t("Hard times", "কঠিন সময়")
    "WAKE" -> t("Waking up", "ঘুম থেকে উঠে"); "FAMILY" -> t("Family", "পরিবার"); "GENERAL" -> t("Any time", "সবসময়"); "HAJJ" -> t("Hajj", "হজ")
    "HEALTH" -> t("Health", "স্বাস্থ্য"); "MONEY" -> t("Money", "টাকা"); "PRAYER", "SALAH" -> t("Prayer", "নামাজ"); "RAMADAN" -> t("Ramadan", "রমজান")
    "STUDY", "KNOWLEDGE" -> t("Learning", "জ্ঞান"); "WEATHER" -> t("Weather", "আবহাওয়া"); "INTENTION" -> t("Intention", "নিয়ত"); "QURAN" -> t("Quran", "কুরআন")
    "CHARACTER" -> t("Character", "চরিত্র"); "CHARITY" -> t("Charity", "দান"); "CONSISTENCY" -> t("Consistency", "নিয়মিত আমল"); "DHIKR" -> t("Dhikr", "জিকির")
    "PATIENCE" -> t("Patience", "ধৈর্য"); "EASE" -> t("Ease", "সহজতা"); "TRUST" -> t("Trust", "ভরসা"); "TIME" -> t("Time", "সময়")
    "PURITY" -> t("Purity", "পবিত্রতা"); "GRATITUDE" -> t("Gratitude", "কৃতজ্ঞতা")
    else -> s.lowercase().replace('_', ' ').replaceFirstChar { it.uppercase() }
}

@Composable
private fun HadithScreen() {
    val lang = LocalLang.current
    val c = Theme.c
    val pal = myPal()
    val today = rememberGet("/hadith/today")
    val all = rememberGet("/hadith")
    var topic by rememberSaveable { mutableStateOf<String?>(null) }
    Hub(t("Hadith", "হাদিস"), emptyList()) {
        today.data?.takeIf { it is JsonObject }?.let { h ->
            Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(Ds.rLg)).background(pal.deep).padding(16.dp)) {
                Tx(t("Today's hadith", "আজকের হাদিস"), Theme.type.caption, color = pal.accent)
                Gap(6.dp)
                Tx(h["text"].loc(lang), Theme.type.title, color = Color.White)
                Gap(6.dp)
                Tx(hadithRef(h, lang), Theme.type.caption, color = Color.White.copy(alpha = .75f))
            }
            Gap(Ds.s3)
        }
        LoadView(all) { d ->
            val topics = (d["topics"] as? kotlinx.serialization.json.JsonArray)?.mapNotNull { (it as? JsonPrimitive)?.content } ?: emptyList()
            if (topics.size > 1) {
                Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Chip(t("All", "সব"), topic == null, { topic = null })
                    topics.forEach { s -> Chip(situationName(s), topic == s, { topic = s }) }
                }
                Gap(Ds.s3)
            }
            d["rows"].objs.filter { topic == null || it.str("topic") == topic }.forEach { h ->
                Card {
                    h.str("arabic")?.takeIf { it.isNotBlank() }?.let { Arabic(it, size = 20); Gap(6.dp) }
                    Tx(h["text"].loc(lang), Theme.type.body)
                    Gap(6.dp)
                    Tx(hadithRef(h, lang), Theme.type.caption, color = c.text2)
                    if (h.bool("pendingReview") == true) Tx(t("Being checked by our reviewers", "যাচাই চলছে"), Theme.type.caption, color = c.accentStrong)
                }
                Gap(10.dp)
            }
        }
    }
}

private fun hadithRef(h: JsonElement, lang: String) =
    listOfNotNull(h["narrator"]?.loc(lang)?.takeIf { it.isNotBlank() }, faithRef(listOfNotNull(h.str("collection"), h.str("number")).joinToString(" "), lang).takeIf { it.isNotBlank() }, gradeName(h.str("grade"), lang)).joinToString(" · ")

// ---- Reading, learning, days ahead, today's message -------------------------------------------------------------------------

@Composable
private fun ReadingPlansScreen() {
    val g = LocalGraph.current
    val lang = LocalLang.current
    val c = Theme.c
    val pal = myPal()
    val l = rememberGet("/reading-plans")
    val act = rememberAction()
    Hub(t("Reading plans", "পড়ার পরিকল্পনা"), emptyList()) {
        LoadView(l) { d ->
            val rows = d.objs
            if (rows.isEmpty()) Card { Tx(t("No plans for your faith yet.", "আপনার ধর্মের জন্য এখনো কোনো পরিকল্পনা নেই।"), Theme.type.small, color = c.text2) }
            rows.forEach { p ->
                val mine = p["mine"]?.takeIf { it is JsonObject && it.bool("active") != false }
                val days = p.int("days") ?: 1
                val at = mine.int("dayIndex") ?: 0
                Card {
                    Tx(p["title"].loc(lang), Theme.type.title)
                    Tx(p["summary"].loc(lang), Theme.type.small, color = c.text2)
                    Gap(8.dp)
                    if (mine != null) {
                        Progress(at / days.toFloat(), pal.primary)
                        Gap(4.dp)
                        Tx(t("Day ${at + 1} of $days", "${num(days)} দিনের ${num(at + 1)}তম দিন"), Theme.type.caption, color = c.text2)
                        p["portion"]?.let { Gap(6.dp); Tx(t("Today: ", "আজ: ") + it.loc(lang), Theme.type.body) }
                        Gap(10.dp)
                        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                            if (p.bool("readToday") == true) Tx(t("Read today ✓", "আজ পড়া হয়েছে ✓"), Theme.type.title, Modifier.weight(1f).padding(top = 14.dp), color = pal.ink())
                            else Btn(t("I read it", "পড়েছি"), { act { g.api.post("/reading-plans/${p.str("id")}/read"); l.reload() } }, Modifier.weight(1f), busy = act.busy)
                            Btn(t("Stop", "বন্ধ"), { act { g.api.delete("/reading-plans/${p.str("id")}"); l.reload() } }, Modifier.weight(1f), kind = BtnKind.Secondary)
                        }
                    } else {
                        Tx(t("$days days", "${num(days)} দিন"), Theme.type.caption, color = c.text2)
                        Gap(10.dp)
                        Btn(t("Start this plan", "শুরু করুন"), { act { g.api.post("/reading-plans/${p.str("id")}/start"); l.reload() } }, kind = BtnKind.Secondary, busy = act.busy)
                    }
                }
                Gap(10.dp)
            }
            act.error?.let { Tx(it, Theme.type.small, color = c.danger) }
        }
    }
}

@Composable
private fun LearnScreen() {
    val lang = LocalLang.current
    val c = Theme.c
    val islam = LocalGraph.current.session.current?.get("profile").str("religionCode")?.uppercase() == "ISLAM"
    val l = rememberGet(if (islam) "/faith/articles" else "/faith/content")
    var open by rememberSaveable { mutableStateOf<String?>(null) }
    Hub(t("Learning library", "শেখার লাইব্রেরি"), emptyList()) {
        LoadView(l) { d ->
            val rows = d.objs
            if (rows.isEmpty()) Card { Tx(t("Lessons arrive soon.", "পাঠ শিগগিরই আসছে।"), Theme.type.small, color = c.text2) }
            rows.forEach { a ->
                val id = a.str("id")
                Card(onClick = { open = if (open == id) null else id }) {
                    Tx(a["title"].loc(lang), Theme.type.title)
                    a.int("minutes")?.let { Tx(t("$it min read", "${num(it)} মিনিটে পড়া"), Theme.type.caption, color = c.text2) }
                    if (open == id) { Gap(8.dp); Tx(a["body"].loc(lang), Theme.type.body); a.str("reference")?.let { Gap(6.dp); Tx("— " + faithRef(it, lang), Theme.type.caption, color = c.text3) } }
                }
                Gap(10.dp)
            }
        }
    }
}

@Composable
private fun DaysAheadScreen() {
    val lang = LocalLang.current
    val c = Theme.c
    val pal = myPal()
    val l = rememberGet("/festivals")
    val ram = rememberGet("/ramadan")
    val islam = myFaith() == "ISLAM"
    Hub(t("Days ahead", "সামনের দিন"), emptyList()) {
        ram.data?.takeIf { islam }?.takeIf { it.bool("active") == true || (it.int("startsIn") ?: 0) > 0 }?.let { r ->
            Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(Ds.rLg)).background(pal.deep).padding(16.dp)) {
                Tx(t("Ramadan", "রমজান"), Theme.type.caption, color = pal.accent)
                Tx(if (r.bool("active") == true && (r.int("day") ?: 0) > 0) t("Day ${r.int("day")} of ${r.int("of")}", "${num(r.int("of") ?: 30)} দিনের ${num(r.int("day") ?: 1)}তম দিন")
                    else t("Starts in ${r.int("startsIn")} days", "${num(r.int("startsIn") ?: 0)} দিন পর শুরু"), Theme.type.h2, color = Color.White)
                r["message"]?.let { Tx(it.loc(lang), Theme.type.small, color = Color.White.copy(alpha = .85f)) }
            }
            Gap(Ds.s3)
        }
        LoadView(l) { d ->
            val rows = d.objs
            if (rows.isEmpty()) Card { Tx(t("No special days coming up.", "সামনে বিশেষ কোনো দিন নেই।"), Theme.type.small, color = c.text2) }
            // The same note (moon sighting) on several days is said once, above the list.
            val shared = rows.mapNotNull { it["note"]?.loc(lang)?.takeIf(String::isNotBlank) }.groupingBy { it }.eachCount().filter { it.value > 1 }.keys
            shared.forEach { Tx(it, Theme.type.small, color = c.text2); Gap(Ds.s2) }
            if (rows.isNotEmpty()) Card(padding = PaddingValues(vertical = 4.dp)) {
                rows.forEach { f ->
                    val n = f.int("inDays") ?: 0
                    ListRow(f["title"].loc(lang), longDate(f.str("date"), lang) + (f["note"]?.loc(lang)?.takeIf { it.isNotBlank() && it !in shared }?.let { " · $it" } ?: ""), R.drawable.ic_calendar, trailing = {
                        Tx(when { n <= 0 -> t("Today", "আজ"); n == 1 -> t("Tomorrow", "কাল"); else -> t("in $n days", "${num(n)} দিন পর") }, Theme.type.caption,
                            Modifier.clip(CircleShape).background(pal.card()).padding(horizontal = 10.dp, vertical = 4.dp), color = pal.ink())
                    })
                }
            }
        }
    }
}

@Composable
private fun MessageScreen() {
    val g = LocalGraph.current
    val lang = LocalLang.current
    val c = Theme.c
    val pal = myPal()
    val l = rememberGet("/faith/today")
    val act = rememberAction()
    var note by rememberSaveable { mutableStateOf<String?>(null) }
    Hub(t("Today's message", "আজকের বাণী"), emptyList()) {
        LoadView(l) { f ->
            val d = f["daily"]
            val read = f["read"]
            if (d == null) { Card { Tx(t("No message for today.", "আজ কোনো বাণী নেই।"), Theme.type.small, color = c.text2) }; return@LoadView }
            Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(Ds.rLg)).background(pal.card()).padding(20.dp)) {
                Tx(d["title"].loc(lang), Theme.type.caption, color = pal.ink())
                Gap(8.dp)
                Tx(d["body"].loc(lang), Theme.type.h2)
                d.str("reference")?.let { Gap(8.dp); Tx("— " + faithRef(it, lang), Theme.type.small, color = pal.ink()) }
            }
            d["thought"]?.loc(lang)?.takeIf { it.isNotBlank() }?.let { SectionTitle(t("A thought for today", "আজকের ভাবনা")); Card { Tx(it, Theme.type.body) } }
            Gap(Ds.s4)
            if (read.bool("today") == true) Tx(t("Read today · ${read.int("streak") ?: 1}-day streak", "আজ পড়া হয়েছে · টানা ${num(read.int("streak") ?: 1)} দিন"), Theme.type.title, color = pal.ink())
            else Btn(t("I read it", "পড়েছি"), { act { g.api.post("/faith/read"); l.reload() } }, busy = act.busy)
            SectionTitle(t("My note", "আমার নোট"))
            val text = note ?: read.str("note") ?: ""
            Field(text, { note = it }, t("What it means to me today", "আজ আমার কাছে এর মানে"), ime = androidx.compose.ui.text.input.ImeAction.Done)
            Gap(10.dp)
            Btn(t("Save note", "নোট সেভ"), { act { g.api.post("/faith/read", body("note" to text, "onlyNote" to true)); note = null; l.reload() } }, kind = BtnKind.Secondary, enabled = note != null)
        }
    }
}

// ---- Prayer settings, tasbih, qada, routines -------------------------------------------------------------------------------

private val METHODS = listOf("KARACHI" to ("Karachi (Bangladesh)" to "করাচি (বাংলাদেশ)"), "MWL" to ("Muslim World League" to "মুসলিম ওয়ার্ল্ড লীগ"),
    "EGYPT" to ("Egypt" to "মিশর"), "UMM_AL_QURA" to ("Umm al-Qura (Makkah)" to "উম্মুল কুরা (মক্কা)"), "DUBAI" to ("Dubai" to "দুবাই"), "SINGAPORE" to ("Singapore" to "সিঙ্গাপুর"))

@Composable
private fun PrayerSettingsScreen() {
    val g = LocalGraph.current
    val lang = LocalLang.current
    val c = Theme.c
    val pal = myPal()
    val scope = rememberCoroutineScope()
    val faith = rememberGet("/faith/today")
    val places = rememberGet("/faith/places")
    val alerts = rememberGet("/me/prayer-alerts")
    var tick by remember { mutableIntStateOf(0) }
    val settings = remember(tick) { g.session.current?.get("profile")?.get("settings") }
    fun save(vararg p: Pair<String, JsonElement>) = g.appScope.launch { runCatching { g.session.saveSettings(*p) }; tick++ }
    var pickPlace by rememberSaveable { mutableStateOf(false) }
    Hub(t("Prayer settings", "নামাজের সেটিংস"), emptyList()) {
        val times = prayerTimesFor(faith.data, settings)
        // Until a place is chosen the times are for Dhaka; say so, in the language of the app.
        val saved = settings.str("placeName")
        val city = faith.data?.get("prayer").str("city")
        val place = saved ?: places.data?.objs?.firstOrNull { it.str("en").equals(city, true) }?.str(lang) ?: if (city == null || city.equals("Dhaka", true)) t("Dhaka", "ঢাকা") else city
        if (times != null) {
            Card {
                Tx(t("Today in ", "আজ ") + (place), Theme.type.caption, color = c.text2)
                Gap(6.dp)
                prayerNames().forEachIndexed { i, nm ->
                    Row(Modifier.fillMaxWidth().padding(vertical = 4.dp)) { Tx(nm, Theme.type.body, Modifier.weight(1f)); Tx(clock("%02d:%02d".format(times[i].hour, times[i].minute), lang), Theme.type.title, color = pal.ink()) }
                }
            }
        }
        SectionTitle(t("Location", "স্থান"), if (pickPlace) t("Close", "বন্ধ") else t("Change", "বদলান")) { pickPlace = !pickPlace }
        if (!pickPlace) Card { Tx(place, Theme.type.title) }
        if (pickPlace) LoadView(places) { d ->
            Card(padding = PaddingValues(vertical = 4.dp)) {
                d.objs.forEach { p ->
                    ListRow(p.str(lang) ?: p.str("en") ?: "", null, R.drawable.ic_map_pin, onClick = {
                        pickPlace = false
                        save("lat" to (p["lat"] ?: JsonPrimitive(0)), "lng" to (p["lng"] ?: JsonPrimitive(0)), "placeName" to JsonPrimitive(p.str(lang) ?: p.str("en") ?: ""))
                    })
                }
            }
        }
        SectionTitle(t("Calculation method", "হিসাবের পদ্ধতি"))
        val method = settings.str("prayerMethod") ?: faith.data?.get("prayer").str("method") ?: "KARACHI"
        METHODS.forEach { (k, n) -> SelectCard(if (lang == "en") n.first else n.second, null, method == k, { save("prayerMethod" to JsonPrimitive(k)) }); Gap(8.dp) }
        SectionTitle(t("Asr time", "আসরের সময়"))
        val madhab = settings.str("madhab") ?: "HANAFI"
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Chip(t("Hanafi (later)", "হানাফি (পরে)"), madhab == "HANAFI", { save("madhab" to JsonPrimitive("HANAFI")) })
            Chip(t("Shafi'i (earlier)", "শাফেয়ি (আগে)"), madhab == "SHAFI", { save("madhab" to JsonPrimitive("SHAFI")) })
        }
        alerts.data?.let { a ->
            SectionTitle(t("Prayer alerts", "নামাজের এলার্ট"))
            Card(padding = PaddingValues(vertical = 4.dp)) {
                PRAYER_KEYS.forEachIndexed { i, key ->
                    val mode = a["prayers"]?.get(key.uppercase())?.str("mode") ?: a["prayers"]?.get(key)?.str("mode") ?: "SOUND"
                    val k = if (a["prayers"]?.get(key.uppercase()) != null) key.uppercase() else key
                    Row(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                        Tx(prayerNames()[i], Theme.type.body, Modifier.weight(1f))
                        listOf("SOUND" to t("Sound", "শব্দ"), "VIBRATE" to t("Vibrate", "কম্পন"), "SILENT" to t("Off", "বন্ধ")).forEach { (m, label) ->
                            Tx(label, Theme.type.caption, Modifier.padding(start = 4.dp).clip(CircleShape).background(if (m == mode) pal.primary else c.surface2)
                                .clickable { scope.launch { runCatching { g.api.put("/me/prayer-alerts", body("prayers" to JsonObject(mapOf(k to JsonObject(mapOf("mode" to JsonPrimitive(m))))))) }; alerts.reload() } }
                                .padding(horizontal = 10.dp, vertical = 6.dp), color = if (m == mode) Color.White else c.text2)
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun TasbihScreen() {
    val g = LocalGraph.current
    val c = Theme.c
    val pal = myPal()
    val view = LocalView.current
    val key = g.session.own("dhikr.${LocalDate.now()}")
    var today by remember { mutableIntStateOf(g.prefs.num(key)) }
    var count by rememberSaveable { mutableIntStateOf(0) }
    // Only Muslims see the Arabic phrases; other faiths get a plain counter with their own usual rounds.
    val faith = myFaith()
    val islam = faith == "ISLAM"
    val rounds = when (faith) { "ISLAM" -> listOf(33, 99, 100); "CHRISTIANITY" -> listOf(10, 50, 100); else -> listOf(27, 54, 108) }
    var target by rememberSaveable { mutableIntStateOf(if (islam) 33 else if (faith == "CHRISTIANITY") 10 else 108) }
    var unsent by remember { mutableIntStateOf(0) }
    val phrases = listOf("سُبْحَانَ ٱللَّٰهِ" to t("SubhanAllah", "সুবহানাল্লাহ"), "ٱلْحَمْدُ لِلَّٰهِ" to t("Alhamdulillah", "আলহামদুলিল্লাহ"), "ٱللَّٰهُ أَكْبَرُ" to t("Allahu Akbar", "আল্লাহু আকবার"))
    var phrase by rememberSaveable { mutableIntStateOf(0) }
    fun flush() { val n = unsent; if (n > 0) { unsent = 0; g.appScope.launch { runCatching { g.api.post("/dhikr", body("count" to n)) }.onFailure { } } } }
    DisposableEffect(Unit) { onDispose { flush() } }
    Hub(counterName(), emptyList()) {
        if (islam) Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            phrases.forEachIndexed { i, p -> Chip(p.second, phrase == i, { phrase = i; count = 0 }) }
        }
        if (islam) { Gap(Ds.s4); Arabic(phrases[phrase].first, size = 30, align = TextAlign.Center) }
        else Tx(t("Tap the circle for each one.", "প্রতিবার গোল জায়গায় চাপুন।"), Theme.type.small, Modifier.fillMaxWidth(), color = c.text2, align = TextAlign.Center)
        Gap(Ds.s4)
        Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) {
            Box(Modifier.size(240.dp).clip(CircleShape).background(pal.deep).border(10.dp, pal.primary.copy(alpha = .5f), CircleShape)
                .clickable(role = Role.Button, onClickLabel = t("Count one", "এক গণনা")) {
                    count++; today++; unsent++
                    g.prefs.setNum(key, today)
                    view.performHapticFeedback(if (count % target == 0) HapticFeedbackConstants.LONG_PRESS else HapticFeedbackConstants.VIRTUAL_KEY)
                    if (unsent >= 33) flush()
                }, contentAlignment = Alignment.Center) {
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    Tx(num(count % target).let { if (count > 0 && count % target == 0) num(target) else it }, Theme.type.display.copy(fontSize = 64.sp, lineHeight = 72.sp), color = Color.White)
                    Tx("/ " + num(target), Theme.type.title, color = Color.White.copy(alpha = .7f))
                }
            }
        }
        Gap(Ds.s4)
        Tx(t("Rounds: ${count / target} · Today: $today", "চক্র: ${num(count / target)} · আজ: ${num(today)}"), Theme.type.title, Modifier.fillMaxWidth(), align = TextAlign.Center)
        Gap(Ds.s3)
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.CenterHorizontally)) {
            rounds.forEach { n -> Chip(num(n), target == n, { target = n }) }
        }
        Gap(Ds.s3)
        Btn(t("Start again", "আবার শুরু"), { count = 0 }, kind = BtnKind.Ghost, icon = R.drawable.ic_rotate_ccw)
    }
}

@Composable
private fun QadaScreen() {
    val g = LocalGraph.current
    val lang = LocalLang.current
    val c = Theme.c
    val pal = myPal()
    val l = rememberGet("/qada")
    val act = rememberAction()
    var edit by rememberSaveable { mutableStateOf<String?>(null) }
    var owed by rememberSaveable { mutableStateOf("") }
    Hub(t("Qada prayers", "কাজা নামাজ"), emptyList()) {
        LoadView(l) { d ->
            Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(Ds.rLg)).background(pal.deep).padding(16.dp)) {
                Tx(t("Left to make up", "বাকি আছে"), Theme.type.caption, color = pal.accent)
                Tx(num(d.int("left") ?: 0), Theme.type.display, color = Color.White)
                val tot = d.int("total") ?: 0
                if (tot > 0) { Gap(6.dp); Progress((d.int("made") ?: 0) / tot.toFloat(), pal.accent) }
                d["suggestion"]?.let { Gap(8.dp); Tx(it.loc(lang), Theme.type.small, color = Color.White.copy(alpha = .85f)) }
            }
            Gap(Ds.s3)
            Tx(t("Set how many of each you owe once. Then tick each one you make up. No one else sees this.", "প্রতিটির কতগুলো বাকি একবার লিখে দিন। তারপর আদায় করলে টিক দিন। এটা কেউ দেখে না।"), Theme.type.small, color = c.text2)
            Gap(Ds.s3)
            d["prayers"].objs.forEach { p ->
                val key = p.str("prayer") ?: return@forEach
                Card {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Tx(p["name"].loc(lang), Theme.type.title)
                            Tx(t("${p.int("left") ?: 0} left · ${p.int("today") ?: 0} today", "বাকি ${num(p.int("left") ?: 0)} · আজ ${num(p.int("today") ?: 0)}"), Theme.type.caption, color = c.text2)
                        }
                        IconBtn(R.drawable.ic_pencil, { edit = key; owed = (p.int("owed") ?: 0).toString() }, t("Set how many", "সংখ্যা ঠিক করুন"))
                        if ((p.int("today") ?: 0) > 0) IconBtn(R.drawable.ic_rotate_ccw, { act { g.api.post("/qada/made", body("prayer" to key, "undo" to true)); l.reload() } }, t("Undo", "ফিরিয়ে নিন"))
                        if ((p.int("left") ?: 0) > 0) {
                            Box(Modifier.size(44.dp).clip(CircleShape).background(pal.primary).clickable { act { g.api.post("/qada/made", body("prayer" to key)); l.reload() } }, contentAlignment = Alignment.Center) {
                                Ic(R.drawable.ic_plus, tint = Color.White, label = t("Made up one", "একটি আদায়"))
                            }
                        }
                    }
                    if (edit == key) {
                        Gap(10.dp)
                        Field(owed, { owed = it.filter(Char::isDigit) }, t("How many do you owe?", "কতগুলো বাকি?"), type = androidx.compose.ui.text.input.KeyboardType.Number)
                        Gap(8.dp)
                        Btn(t("Save", "সেভ"), { act { g.api.put("/qada", body("prayer" to key, "owed" to (owed.toIntOrNull() ?: 0))); edit = null; l.reload() } }, busy = act.busy)
                    }
                }
                Gap(10.dp)
            }
            act.error?.let { Tx(it, Theme.type.small, color = c.danger) }
        }
    }
}

/** Routines I follow: switch faith routines on or off, and add more from my faith's list. Nothing is added by default. */
@Composable
private fun FaithRoutinesScreen() {
    val g = LocalGraph.current
    val lang = LocalLang.current
    val c = Theme.c
    val pal = myPal()
    val scope = rememberCoroutineScope()
    val mine = rememberGet("/tasks?all=1")
    val lib = rememberGet("/tasks/templates")
    val religion = g.session.current?.get("profile").str("religionCode")
    val act = rememberAction()
    Hub(t("Routines I follow", "যে কাজগুলো মানছি"), emptyList()) {
        Tx(t("Only what you switch on shows up. Each one counts in your day score.", "আপনি যা চালু করবেন শুধু সেগুলোই দেখাবে। প্রতিটি দিনের স্কোরে যোগ হয়।"), Theme.type.small, color = c.text2)
        Gap(Ds.s3)
        LoadView(mine) { d ->
            val faith = d.objs.filter { it.str("category") == "FAITH" }
            if (faith.isEmpty()) Card { Tx(t("None yet. Add from the list below.", "এখনো নেই। নিচের তালিকা থেকে যোগ করুন।"), Theme.type.small, color = c.text2) }
            else Card(padding = PaddingValues(vertical = 4.dp)) {
                faith.forEach { x ->
                    var on by rememberSaveable(x.str("id")) { mutableStateOf(x.bool("paused") != true) }
                    Row(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Tx(x["title"].loc(lang), Theme.type.body)
                            x.str("time")?.let { Tx(clock(it, lang), Theme.type.caption, color = c.text2) }
                        }
                        Toggle(on, { v -> on = v; scope.launch { runCatching { g.api.patch("/tasks/${x.str("id")}", body("paused" to !v)) }.onFailure { on = !v } } }, x["title"].loc(lang))
                    }
                }
            }
            val have = faith.mapNotNull { it["title"].str("en")?.lowercase() }.toSet()
            val more = lib.data.objs.filter { it.str("category") == "FAITH" && (it.str("religionCode") == null || it.str("religionCode") == religion) && it["title"].str("en")?.lowercase() !in have }
            if (more.isNotEmpty()) {
                SectionTitle(t("Add more", "আরও যোগ করুন"))
                Card(padding = PaddingValues(vertical = 4.dp)) {
                    more.forEach { tp ->
                        ListRow(tp["title"].loc(lang), tp.str("time")?.let { clock(it, lang) }, trailing = {
                            Box(Modifier.size(36.dp).clip(CircleShape).background(pal.card()).clickable {
                                act {
                                    g.api.post("/tasks", body("title" to (tp["title"] ?: JsonPrimitive("")), "category" to "FAITH", "timeOfDay" to (tp.str("timeOfDay") ?: "ANY"), "time" to tp.str("time"), "weight" to (tp.int("defaultWeight") ?: 5)))
                                    mine.reload()
                                }
                            }, contentAlignment = Alignment.Center) { Ic(R.drawable.ic_plus, tint = pal.ink(), size = 18.dp, label = t("Add", "যোগ")) }
                        })
                    }
                }
            }
            act.error?.let { Gap(8.dp); Tx(it, Theme.type.small, color = c.danger) }
        }
    }
}

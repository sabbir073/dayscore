package app.dayscore.feature.profile

import androidx.compose.runtime.LaunchedEffect
import androidx.core.net.toUri
import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import app.dayscore.BuildConfig
import app.dayscore.LocalGraph
import app.dayscore.R
import app.dayscore.core.net.bool
import app.dayscore.core.net.body
import app.dayscore.core.net.int
import app.dayscore.core.net.loc
import app.dayscore.core.net.obj
import app.dayscore.core.net.objs
import app.dayscore.core.net.get
import app.dayscore.core.net.str
import app.dayscore.core.util.clock
import app.dayscore.nav.FaithOptIn
import app.dayscore.nav.LocalNav
import app.dayscore.ui.components.Btn
import app.dayscore.ui.components.BtnKind
import app.dayscore.ui.components.Card
import app.dayscore.ui.components.Chip
import app.dayscore.ui.components.Field
import app.dayscore.ui.components.Gap
import app.dayscore.ui.components.Hub
import app.dayscore.ui.components.ListRow
import app.dayscore.ui.components.LoadView
import app.dayscore.ui.components.SectionTitle
import app.dayscore.ui.components.SelectCard
import app.dayscore.ui.components.TimePick
import app.dayscore.ui.components.Toggle
import app.dayscore.ui.components.ToggleRow
import app.dayscore.ui.components.Tx
import app.dayscore.ui.components.rememberAction
import app.dayscore.ui.components.rememberGet
import app.dayscore.ui.theme.Ds
import app.dayscore.ui.theme.LocalLang
import app.dayscore.ui.theme.Theme
import app.dayscore.ui.theme.ThemeMode
import app.dayscore.ui.theme.num
import app.dayscore.ui.theme.t
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

/** One route for every settings page, so the Profile tab stays a single list. */
@Composable
fun SettingsScreen(key: String) = when (key) {
    "edit" -> EditProfile()
    "areas" -> FeaturesIUse()
    "companion" -> CompanionSettings()
    "times" -> DayTimes()
    "notify" -> NotifySettings()
    "look" -> LookSettings()
    "easy" -> EasySettings()
    "lock" -> LockSettings()
    "premium" -> PremiumScreen()
    "privacy" -> PrivacyScreen()
    "help" -> HelpScreen()
    else -> AboutScreen()
}

/** Saves settings keys and reports trouble on the page. */
@Composable
private fun rememberSaver(): (Array<out Pair<String, JsonElement>>) -> Unit {
    val g = LocalGraph.current
    // Not tied to the page: pressing back right after a tap must not lose the change.
    return { p -> g.appScope.launch { runCatching { g.session.saveSettings(*p) } } }
}

// ---- Personal details -------------------------------------------------------------------------------------------------

@Composable
private fun EditProfile() {
    val g = LocalGraph.current
    val nav = LocalNav.current
    val me = rememberMe()
    var name by rememberSaveable { mutableStateOf(me.str("name") ?: "") }
    var nick by rememberSaveable { mutableStateOf(me.str("nickname") ?: "") }
    var phone by rememberSaveable { mutableStateOf(me.str("phone") ?: "") }
    val was = g.session.current?.get("profile")?.get("settings").str("gender")?.uppercase()
    var gender by rememberSaveable { mutableStateOf(was) }
    val save = rememberAction()
    Hub(t("Personal details", "ব্যক্তিগত তথ্য"), emptyList()) {
        Gap(Ds.s2)
        Row(Modifier.fillMaxSize(), horizontalArrangement = Arrangement.Center) { Avatar(name.ifBlank { nick }, 88) }
        Gap(Ds.s5)
        Field(name, { name = it }, t("Full name", "পুরো নাম"))
        Gap(Ds.s4)
        Field(nick, { nick = it }, t("What should we call you?", "কী নামে ডাকব?"), placeholder = t("A short name", "ছোট নাম"))
        Gap(Ds.s4)
        Field(phone, { phone = it.filter { ch -> ch.isDigit() || ch == '+' } }, t("Phone", "ফোন"), type = KeyboardType.Phone)
        Gap(Ds.s4)
        Tx(t("I am", "আমি"), Theme.type.caption, color = Theme.c.text2)
        Gap(6.dp)
        Row(horizontalArrangement = Arrangement.spacedBy(Ds.s2)) {
            app.dayscore.ui.components.Chip(t("Man", "পুরুষ"), gender == "MALE", { gender = "MALE" })
            app.dayscore.ui.components.Chip(t("Woman", "নারী"), gender == "FEMALE", { gender = "FEMALE" })
        }
        me.str("email")?.takeUnless { it.endsWith("@phone.dayscore.app") }?.let {
            Gap(Ds.s4)
            Card(color = Theme.c.surface2) {
                Tx(t("Email", "ইমেইল"), Theme.type.caption, color = Theme.c.text2)
                Tx(it, Theme.type.body)
            }
        }
        save.error?.let { Gap(Ds.s3); Tx(it, Theme.type.small, color = Theme.c.danger) }
        Gap(Ds.s6)
        Btn(t("Save", "সংরক্ষণ"), {
            save { g.session.patchMe(body("name" to name.trim(), "nickname" to nick.trim().ifBlank { null }, "phone" to phone.trim().ifBlank { null }))
                if (gender != null && gender != was) g.session.saveSettings("gender" to kotlinx.serialization.json.JsonPrimitive(gender))
                nav.popBackStack() }
        }, busy = save.busy, enabled = name.isNotBlank())
    }
}

// ---- Features I use (Figma K1 206:434) ----------------------------------------------------------------------------------

private fun areaIcon(code: String?) = when (code) {
    "FITNESS" -> R.drawable.ic_dumbbell; "FOOD" -> R.drawable.ic_utensils; "HEALTH" -> R.drawable.ic_heart
    "MONEY" -> R.drawable.ic_wallet; "MIND" -> R.drawable.ic_smile; "PEOPLE" -> R.drawable.ic_users
    "WORK" -> R.drawable.ic_target; "FAITH" -> R.drawable.ic_sparkles; else -> R.drawable.ic_house
}

@Composable
private fun FeaturesIUse() {
    val g = LocalGraph.current
    val nav = LocalNav.current
    val lang = LocalLang.current
    val c = Theme.c
    val areas = rememberGet("/areas")
    val save = rememberAction()
    val me = rememberMe()
    Hub(t("Features I use", "যা ব্যবহার করি"), emptyList()) {
        Tx(t("Turn off what you don't need. It leaves your Plan and Home, and nothing is deleted.", "যা লাগে না বন্ধ করুন। প্ল্যান আর হোম থেকে সরে যাবে, কিছু মুছবে না।"), Theme.type.body, color = c.text2)
        Gap(Ds.s4)
        LoadView(areas) { d ->
            val list = d.obj["areas"].objs
            val on = list.filter { it.bool("on") != false }.mapNotNull { it.str("code") }.toSet()
            fun set(code: String, v: Boolean) = save {
                val next = if (v) on + code else on - code
                val r = g.api.patch("/me/life", body("areasOn" to JsonArray(next.map { JsonPrimitive(it) })))
                areas.data = r
            }
            Group {
                list.forEach { a ->
                    val code = a.str("code") ?: return@forEach
                    val name = a["name"].loc(lang).ifBlank { code.lowercase().replaceFirstChar { it.uppercase() } }
                    val sub = a.int("tasks")?.takeIf { it > 0 }?.let { t("$it tasks today", "আজ ${num(it)}টি কাজ") }
                    if (code == "FAITH") ListRow(name, if (app.dayscore.feature.faith.followsFaith(me)) t("On. Change in Faith settings", "চালু। ধর্ম সেটিংসে বদলান") else t("Off. You choose to follow it", "বন্ধ। চাইলে মানতে পারেন"), areaIcon(code), onClick = { nav.navigate(FaithOptIn) })
                    else ToggleRow(name, sub, code in on, { set(code, it) }, areaIcon(code))
                }
            }
            save.error?.let { Gap(Ds.s3); Tx(it, Theme.type.small, color = c.danger) }
        }
    }
}

// ---- Companion ------------------------------------------------------------------------------------------------------------

@Composable
private fun CompanionSettings() {
    val me = rememberMe()
    val s = me.settings()
    val save = rememberSaver()
    val lang = LocalLang.current
    var name by rememberSaveable { mutableStateOf(s.str("companionName") ?: if (lang == "en") "Mithu" else "মিঠু") }
    val tone = s.str("companionTone") ?: "FRIEND"
    Hub(t("My companion", "আমার সঙ্গী"), emptyList()) {
        Field(name, { name = it }, t("Companion's name", "সঙ্গীর নাম"), onDone = { save(arrayOf("companionName" to JsonPrimitive(name.trim()))) })
        Gap(Ds.s2)
        Btn(t("Save name", "নাম রাখুন"), { save(arrayOf("companionName" to JsonPrimitive(name.trim()))) }, kind = BtnKind.Secondary, enabled = name.isNotBlank())
        SectionTitle(t("How it talks to you", "কীভাবে কথা বলবে"))
        listOf(
            Triple("FRIEND", t("Like a friend", "বন্ধুর মতো"), t("Warm and light", "উষ্ণ, হালকা")),
            Triple("COACH", t("Like a coach", "কোচের মতো"), t("Short and to the point", "ছোট, কাজের কথা")),
            Triple("ELDER", t("Like an elder", "বড়দের মতো"), t("Calm and caring advice", "শান্ত, যত্নের পরামর্শ")),
        ).forEach { (k, a, b) -> SelectCard(a, b, tone == k, { save(arrayOf("companionTone" to JsonPrimitive(k))) }); Gap(Ds.s2) }
        SectionTitle(t("Memory", "মনে রাখা"))
        Group {
            ToggleRow(t("Remember our recent chat", "সাম্প্রতিক কথা মনে রাখবে"), t("Off means every chat starts fresh", "বন্ধ করলে প্রতিবার নতুন করে শুরু"), s.bool("aiMemory") != false, { save(arrayOf("aiMemory" to JsonPrimitive(it))) }, R.drawable.ic_sparkles)
        }
    }
}

// ---- My day times -----------------------------------------------------------------------------------------------------------

@Composable
private fun DayTimes() {
    val g = LocalGraph.current
    val lang = LocalLang.current
    val me = rememberMe()
    val p = me?.get("profile") as? JsonObject
    val save = rememberAction()
    var which by remember { mutableStateOf<String?>(null) }
    val rows = listOf(
        Triple("wakeTime", t("I wake up", "ঘুম থেকে উঠি"), R.drawable.ic_sunrise),
        Triple("breakfastTime", t("Breakfast", "সকালের নাশতা"), R.drawable.ic_utensils),
        Triple("workStart", t("Work or study starts", "কাজ বা পড়া শুরু"), R.drawable.ic_target),
        Triple("lunchTime", t("Lunch", "দুপুরের খাবার"), R.drawable.ic_utensils),
        Triple("workEnd", t("Work or study ends", "কাজ বা পড়া শেষ"), R.drawable.ic_sunset),
        Triple("dinnerTime", t("Dinner", "রাতের খাবার"), R.drawable.ic_utensils),
        Triple("sleepTime", t("I go to sleep", "ঘুমাতে যাই"), R.drawable.ic_moon),
    )
    Hub(t("My day times", "আমার দিনের সময়"), emptyList()) {
        Tx(t("Your plan moves with these. Change one and today's times change at once.", "আপনার প্ল্যান এগুলো মেনে চলে। বদলালে আজকের সময়ও সাথে সাথে বদলাবে।"), Theme.type.body, color = Theme.c.text2)
        Gap(Ds.s4)
        Group {
            rows.forEach { (k, label, icon) ->
                ListRow(label, null, icon, onClick = { which = k }, trailing = { Tx(clock(p.str(k), lang).takeUnless { it.isBlank() || it == "–" } ?: t("Set", "বেছে নিন"), Theme.type.title, color = Theme.c.brand) })
            }
        }
        save.error?.let { Gap(Ds.s3); Tx(it, Theme.type.small, color = Theme.c.danger) }
    }
    which?.let { k -> TimePick(p.str(k), { v -> save { g.session.patchMe(body("profile" to body(k to v))) } }) { which = null } }
}

// ---- Notifications -----------------------------------------------------------------------------------------------------------

@Composable
private fun NotifySettings() {
    val g = LocalGraph.current
    val lang = LocalLang.current
    val c = Theme.c
    val s = rememberMe().settings()
    val save = rememberSaver()
    val test = rememberAction()
    var sent by remember { mutableStateOf<String?>(null) }
    var pick by remember { mutableStateOf<String?>(null) }
    val all = s.bool("reminders") != false
    val muslim = g.session.current?.get("profile").str("religionCode")?.uppercase() == "ISLAM"
    val follows = app.dayscore.feature.faith.followsFaith(g.session.current)
    val items = listOfNotNull(
        Triple("nTasks", t("Task reminders", "কাজের রিমাইন্ডার"), R.drawable.ic_check),
        Triple("nPrayer", if (muslim) t("Prayer and faith", "নামাজ ও ধর্মীয়") else t("Faith routines", "ধর্মীয় রুটিন"), R.drawable.ic_book_open).takeIf { follows },
        Triple("nFitness", t("Fitness", "ফিটনেস"), R.drawable.ic_dumbbell),
        Triple("nFood", t("Water and food", "পানি ও খাবার"), R.drawable.ic_droplet),
        Triple("nBills", t("Money and bills", "টাকা ও বিল"), R.drawable.ic_wallet),
        Triple("nCompanion", t("Companion messages", "সঙ্গীর বার্তা"), R.drawable.ic_sparkles),
        Triple("nReview", t("Weekly review", "সাপ্তাহিক পর্যালোচনা"), R.drawable.ic_calendar),
        Triple("nFeed", t("Feed and chat", "ফিড ও চ্যাট"), R.drawable.ic_message_circle),
    )
    val quiet = s.bool("quiet") != false
    val maxDay = s.int("nMaxPerDay") ?: 10
    var quietStep by remember { mutableStateOf<String?>(null) }
    Hub(t("Notifications", "নোটিফিকেশন"), emptyList()) {
        Group { ToggleRow(t("All notifications", "সব নোটিফিকেশন"), t("Off means nothing comes", "বন্ধ করলে কিছুই আসবে না"), all, { save(arrayOf("reminders" to JsonPrimitive(it))) }, R.drawable.ic_bell) }
        PhoneAlerts()
        SectionTitle(t("What to tell me about", "কী নিয়ে জানাবে"))
        Group {
            items.forEach { (k, label, icon) ->
                val on = all && (s.bool(k) ?: (k != "nFeed"))
                ListRow(label, null, icon, onClick = if (all) ({ save(arrayOf(k to JsonPrimitive(!on))) }) else null, trailing = { Toggle(on, { if (all) save(arrayOf(k to JsonPrimitive(it))) }, label) })
            }
        }
        SectionTitle(t("Quiet time", "নিরব সময়"))
        Group {
            ListRow(t("Don't disturb at sleep time", "ঘুমের সময় বিরক্ত নয়"), "${clock(s.str("quietFrom") ?: "23:00", lang)} – ${clock(s.str("quietTo") ?: "05:00", lang)}", R.drawable.ic_moon,
                onClick = { quietStep = "quietFrom" }, trailing = { Toggle(quiet, { save(arrayOf("quiet" to JsonPrimitive(it))) }, t("Quiet time", "নিরব সময়")) })
            ListRow(t("Most per day", "দিনে সর্বোচ্চ"), null, R.drawable.ic_timer, onClick = { pick = "max" }, trailing = { Tx(t("$maxDay", "${num(maxDay)}টি"), Theme.type.title, color = c.brand) })
        }
        if (pick == "max") Row(Modifier.padding(top = Ds.s3), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            listOf(3, 5, 10, 15, 20).forEach { v -> Chip(num(v), v == maxDay, { save(arrayOf("nMaxPerDay" to JsonPrimitive(v))); pick = null }) }
        }
        Gap(Ds.s4)
        Card(color = c.brandSoft) { Tx(t("I never remind you of the same task more than once a day.", "একই কাজ দিনে একবারের বেশি মনে করাই না।"), Theme.type.body) }
        Gap(Ds.s4)
        Btn(t("Send me a test notification", "একটা পরীক্ষার নোটিফিকেশন পাঠান"), {
            test { val r = g.api.post("/loop/push/test"); sent = if ((r.int("sent") ?: 0) > 0) "ok" else "none" }
        }, kind = BtnKind.Secondary, icon = R.drawable.ic_bell_ring, busy = test.busy)
        val msg = when (sent) {
            "ok" -> t("Sent. It should arrive in a few seconds.", "পাঠানো হয়েছে। কয়েক সেকেন্ডে পৌঁছাবে।")
            "none" -> t("This phone is not set up for server notifications yet.", "এই ফোনে সার্ভারের নোটিফিকেশন এখনো চালু হয়নি।")
            else -> test.error
        }
        msg?.let { Gap(Ds.s2); Tx(it, Theme.type.small, color = c.text2) }
    }
    quietStep?.let { k ->
        TimePick(s.str(k) ?: if (k == "quietFrom") "23:00" else "05:00", { v -> save(arrayOf(k to JsonPrimitive(v), "quiet" to JsonPrimitive(true))) }) {
            quietStep = if (k == "quietFrom") "quietTo" else null
        }
    }
}

// ---- Language and look -----------------------------------------------------------------------------------------------------

@Composable
private fun LookSettings() {
    val g = LocalGraph.current
    val lang by g.prefs.lang.collectAsState()
    val theme by g.prefs.theme.collectAsState()
    val scope = rememberCoroutineScope()
    Hub(t("Language and look", "ভাষা ও দেখতে"), emptyList()) {
        SectionTitle(t("Language", "ভাষা"))
        SelectCard("বাংলা", "Bangla", lang == "bn", { g.prefs.setLang("bn"); scope.launch { runCatching { g.session.patchMe(body("locale" to "bn")) } } })
        Gap(Ds.s2)
        SelectCard("English", "ইংরেজি", lang == "en", { g.prefs.setLang("en"); scope.launch { runCatching { g.session.patchMe(body("locale" to "en")) } } })
        SectionTitle(t("Look", "দেখতে"))
        SelectCard(t("Like my phone", "ফোনের মতো"), t("Light by day, dark when the phone is dark", "ফোন যেমন, অ্যাপও তেমন"), theme == ThemeMode.System, { g.prefs.setTheme(ThemeMode.System) }, R.drawable.ic_smartphone)
        Gap(Ds.s2)
        SelectCard(t("Light", "হালকা"), null, theme == ThemeMode.Light, { g.prefs.setTheme(ThemeMode.Light) }, R.drawable.ic_sun)
        Gap(Ds.s2)
        SelectCard(t("Dark", "গাঢ়"), t("Easier on the eyes at night", "রাতে চোখের আরাম"), theme == ThemeMode.Dark, { g.prefs.setTheme(ThemeMode.Dark) }, R.drawable.ic_moon)
    }
}

// ---- Easier to use -------------------------------------------------------------------------------------------------------------

@Composable
private fun EasySettings() {
    val g = LocalGraph.current
    val big by g.prefs.bigText.collectAsState()
    val areas = rememberGet("/areas")
    val save = rememberAction()
    fun life(vararg p: Pair<String, Any?>) = save { areas.data = g.api.patch("/me/life", body(*p)) }
    val easy by g.prefs.easyHome.collectAsState()
    val style = areas.data.str("coachStyle") ?: "GENTLE"
    Hub(t("Easier to use", "সহজে ব্যবহার"), emptyList()) {
        Group {
            ToggleRow(t("Big text", "বড় লেখা"), t("Makes all text in the app larger", "অ্যাপের সব লেখা বড় হবে"), big, { g.prefs.setBigText(it) }, R.drawable.ic_accessibility)
            ToggleRow(t("Easy mode", "সহজ মোড"), t("Home shows only your score and today's tasks", "হোমে শুধু স্কোর আর আজকের কাজ থাকবে"), easy, { g.prefs.setEasyHome(it) }, R.drawable.ic_layers)
        }
        SectionTitle(t("How should we nudge you?", "কীভাবে মনে করাব?"))
        listOf(
            Triple("GENTLE", t("Gently", "নরমভাবে"), t("Kind words, no pressure", "মিষ্টি কথা, চাপ নেই")),
            Triple("DIRECT", t("Straight", "সরাসরি"), t("Clear and short", "পরিষ্কার, ছোট")),
            Triple("FIRM", t("Firmly", "দৃঢ়ভাবে"), t("Push me when I slip", "ঢিল দিলে ঠেলা দিন")),
        ).forEach { (k, a, b) -> SelectCard(a, b, style == k, { life("coachStyle" to k) }); Gap(Ds.s2) }
        save.error?.let { Tx(it, Theme.type.small, color = Theme.c.danger) }
    }
}

// ---- App lock ---------------------------------------------------------------------------------------------------------------------

@Composable
private fun LockSettings() {
    val g = LocalGraph.current
    var on by remember { mutableStateOf(g.prefs.pinHash != null) }
    var setting by remember { mutableStateOf(false) }
    var askOff by remember { mutableStateOf(false) }
    if (setting) { SetPin({ setting = false }) { h -> g.prefs.pinHash = h; on = true; setting = false }; return }
    Hub(t("App lock", "অ্যাপ লক"), emptyList()) {
        Group {
            ToggleRow(t("Ask for a PIN when the app opens", "অ্যাপ খুলতে পিন লাগবে"), t("Only on this phone. If you forget it, sign in again.", "শুধু এই ফোনে। ভুলে গেলে আবার সাইন ইন করুন।"), on, { if (it) setting = true else askOff = true }, R.drawable.ic_lock)
            if (on) ListRow(t("Change PIN", "পিন বদলান"), null, R.drawable.ic_pencil, onClick = { setting = true })
        }
    }
    if (askOff) Confirm(t("Turn off app lock?", "অ্যাপ লক বন্ধ করবেন?"), t("The app will open without a PIN.", "পিন ছাড়াই অ্যাপ খুলবে।"), t("Turn off", "বন্ধ করুন"), onNo = { askOff = false }) {
        g.prefs.pinHash = null; on = false; askOff = false
    }
}

// ---- Help and about -----------------------------------------------------------------------------------------------------------------

@Composable
private fun HelpScreen() {
    val ctx = LocalContext.current
    val lang = LocalLang.current
    val c = Theme.c
    val cfg = rememberGet("/config")
    val email = (cfg.data as? JsonObject)?.get("app").str("supportEmail") ?: "support@dayscore.app"
    val faq = listOf(
        t("How is my score made?", "স্কোর কীভাবে হয়?") to t("Each task you finish adds its weight. Your score is what you did out of what you planned today.", "প্রতিটি শেষ করা কাজ তার ওজন যোগ করে। আজ যা ঠিক করেছিলেন তার কতটা করলেন, সেটাই স্কোর।"),
        t("Where did a feature go?", "কোনো ফিচার খুঁজে পাচ্ছি না") to t("Open Plan: every part of life is a tile there. If it is missing, turn it on in Profile, Features I use.", "প্ল্যানে যান: জীবনের প্রতিটি দিক সেখানে একটি টাইল। না থাকলে প্রোফাইল, যা ব্যবহার করি থেকে চালু করুন।"),
        t("Do faith tasks count?", "ধর্মীয় কাজ কি গোনা হয়?") to t("Only if you choose to follow them. Then they add to your score like any task.", "শুধু আপনি মানতে চাইলে। তখন অন্য কাজের মতোই স্কোরে যোগ হয়।"),
        t("Does it work offline?", "ইন্টারনেট ছাড়া চলে?") to t("Yes. Ticks you make offline are sent when you are back online.", "হ্যাঁ। অফলাইনে দেওয়া টিক অনলাইনে ফিরলে পাঠানো হয়।"),
    )
    var open by remember { mutableStateOf(-1) }
    Hub(t("Help", "সাহায্য"), emptyList()) {
        faq.forEachIndexed { i, (q, a) ->
            Card(onClick = { open = if (open == i) -1 else i }) {
                Tx(q, Theme.type.title)
                if (open == i) { Gap(Ds.s2); Tx(a, Theme.type.body, color = c.text2) }
            }
            Gap(Ds.s2)
        }
        val help = (cfg.data as? JsonObject)?.get("help").objs
        if (help.isNotEmpty()) {
            SectionTitle(t("If you need someone now", "এখনই কারো সাহায্য দরকার হলে"))
            Group {
                help.forEach { h ->
                    val phone = h.str("phone").orEmpty()
                    ListRow(h["title"].loc(lang), h["detail"].loc(lang).ifBlank { null }, R.drawable.ic_phone,
                        onClick = if (phone.isNotBlank()) ({ runCatching { ctx.startActivity(Intent(Intent.ACTION_DIAL, Uri.parse("tel:$phone"))) } }) else null,
                        trailing = { Tx(phone, Theme.type.title, color = c.brand) })
                }
            }
        }
        Gap(Ds.s5)
        Btn(t("Write to us", "আমাদের লিখুন"), {
            runCatching { ctx.startActivity(Intent(Intent.ACTION_SENDTO, Uri.parse("mailto:$email")).putExtra(Intent.EXTRA_SUBJECT, "DayScore ${BuildConfig.VERSION_NAME}")) }
        }, icon = R.drawable.ic_mail)
        Gap(Ds.s2)
        Tx(email, Theme.type.small, color = c.text2)
    }
}

@Composable
private fun AboutScreen() {
    val c = Theme.c
    val nav = LocalNav.current
    Hub(t("About DayScore", "DayScore সম্পর্কে"), emptyList()) {
        Card(color = c.brandSoft) {
            Tx("DayScore", Theme.type.h1, color = c.brand)
            Tx(t("Version ${BuildConfig.VERSION_NAME}", "সংস্করণ ${num(BuildConfig.VERSION_NAME)}"), Theme.type.small, color = c.text2)
            Gap(Ds.s3)
            Tx(t("A kind helper for your whole day: routine, health, money, family and, if you want, faith. One score shows how the day went.", "আপনার পুরো দিনের একজন সহায়: রুটিন, স্বাস্থ্য, টাকা, পরিবার, আর চাইলে ধর্ম পালন। একটি স্কোরে দেখুন দিনটা কেমন গেল।"), Theme.type.body)
        }
        SectionTitle(t("Your data", "আপনার ডেটা"))
        Card {
            Tx(t("Your entries belong to you. We never sell them. Health, cycle, notes and money entries are never shown to our staff. You can download or delete everything from Privacy and data.", "আপনার তথ্য আপনার। আমরা কখনো বিক্রি করি না। স্বাস্থ্য, পিরিয়ড, নোট আর টাকার হিসাব আমাদের কর্মীরাও দেখেন না। গোপনীয়তা ও ডেটা থেকে সব ডাউনলোড বা মুছে ফেলতে পারেন।"), Theme.type.body, color = c.text2)
        }
        Gap(Ds.s3)
        Btn(t("Privacy and data", "গোপনীয়তা ও ডেটা"), { nav.navigate(app.dayscore.nav.Settings("privacy")) }, kind = BtnKind.Secondary, icon = R.drawable.ic_shield)
        Gap(Ds.s5)
        Tx(t("Made in Bangladesh", "বাংলাদেশে তৈরি"), Theme.type.caption, color = c.text3)
    }
}

/** What the phone itself allows: notifications at all, and alarms on the exact minute (Android 12+). */
@Composable
private fun PhoneAlerts() {
    val ctx = androidx.compose.ui.platform.LocalContext.current
    val g = LocalGraph.current
    var tick by remember { mutableStateOf(0) }
    androidx.lifecycle.compose.LifecycleResumeEffect(Unit) { tick++; onPauseOrDispose { } }
    val allowed = remember(tick) { androidx.core.app.NotificationManagerCompat.from(ctx).areNotificationsEnabled() }
    val exact = remember(tick) { android.os.Build.VERSION.SDK_INT < 31 || ctx.getSystemService(android.app.AlarmManager::class.java).canScheduleExactAlarms() }
    LaunchedEffect(tick) { if (tick > 1) app.dayscore.core.notify.Reminders.sync(g, force = true) }
    if (allowed && exact) return
    Gap(Ds.s3)
    Group {
        if (!allowed) ListRow(t("Notifications are off on this phone", "এই ফোনে নোটিফিকেশন বন্ধ"), t("Tap to allow them in the phone's settings", "ফোনের সেটিংসে চালু করতে ট্যাপ করুন"), R.drawable.ic_circle_alert, onClick = {
            ctx.startActivity(android.content.Intent(android.provider.Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(android.provider.Settings.EXTRA_APP_PACKAGE, ctx.packageName))
        })
        if (!exact && android.os.Build.VERSION.SDK_INT >= 31) ListRow(t("Ring on the exact minute", "ঠিক মিনিটে বাজুক"), t("Reminders can come late until you allow this", "এটি চালু না করলে রিমাইন্ডার কয়েক মিনিট দেরি হতে পারে"), R.drawable.ic_clock, onClick = {
            ctx.startActivity(android.content.Intent(android.provider.Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, "package:${ctx.packageName}".toUri()))
        })
    }
}


package app.dayscore.feature.profile

import androidx.compose.foundation.background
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
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.unit.dp
import app.dayscore.LocalGraph
import app.dayscore.R
import app.dayscore.core.net.int
import app.dayscore.core.net.str
import app.dayscore.core.session.AuthState
import app.dayscore.feature.faith.followsFaith
import app.dayscore.nav.FaithOptIn
import app.dayscore.nav.FaithSpace
import app.dayscore.nav.Goals
import app.dayscore.nav.LocalNav
import app.dayscore.nav.Settings
import app.dayscore.ui.components.Btn
import app.dayscore.ui.components.BtnKind
import app.dayscore.ui.components.Card
import app.dayscore.ui.components.Gap
import app.dayscore.ui.components.HGap
import app.dayscore.ui.components.Ic
import app.dayscore.ui.components.ListRow
import app.dayscore.ui.components.SectionTitle
import app.dayscore.ui.components.StatTile
import app.dayscore.ui.components.Tx
import app.dayscore.ui.components.rememberAction
import app.dayscore.ui.components.rememberGet
import app.dayscore.ui.theme.Ds
import app.dayscore.ui.theme.Theme
import app.dayscore.ui.theme.num
import app.dayscore.ui.theme.t
import kotlinx.serialization.json.JsonObject

/** The signed-in profile, kept live: changes saved anywhere show here at once. */
@Composable
fun rememberMe(): JsonObject? {
    val st by LocalGraph.current.session.state.collectAsState()
    return when (val s = st) { is AuthState.SignedIn -> s.me; is AuthState.NeedsOnboarding -> s.me; is AuthState.NeedsEmailCode -> s.me; else -> null }
}

fun JsonObject?.settings(): JsonObject = (this?.get("profile") as? JsonObject)?.get("settings") as? JsonObject ?: JsonObject(emptyMap())

fun JsonObject?.displayName(): String = this.str("nickname")?.takeIf { it.isNotBlank() } ?: this.str("name") ?: ""

/** Contact line: the phone for phone accounts (their email is made up), else the email. */
fun JsonObject?.contact(): String = this.str("email")?.takeUnless { it.endsWith("@phone.dayscore.app") } ?: this.str("phone") ?: ""

/** Initials in a soft circle; the photo when there is one is a later step (no image upload in v2.0). */
@Composable
fun Avatar(name: String, size: Int = 64) {
    val c = Theme.c
    val ini = name.trim().split(Regex("\\s+")).filter { it.isNotEmpty() }.take(2).joinToString("") { it.take(1) }.uppercase()
    Box(Modifier.size(size.dp).clip(CircleShape).background(c.brandSoft), contentAlignment = Alignment.Center) {
        if (ini.isEmpty()) Ic(R.drawable.ic_user, tint = c.brand, size = (size / 2).dp) else Tx(ini, if (size >= 56) Theme.type.h2 else Theme.type.title, color = c.brand)
    }
}

/**
 * Profile tab. One page holds everything about "me": who I am, my plan, the parts of life I use, and all settings,
 * grouped the way people look for them. The Flutter app's separate Me, Settings and Modules pages are merged here.
 */
@Composable
fun ProfileTab() {
    val g = LocalGraph.current
    val nav = LocalNav.current
    val c = Theme.c
    val me = rememberMe()
    val home = rememberGet("/home")
    val out = rememberAction()
    var askOut by rememberSaveable { mutableStateOf(false) }
    val premium = me.str("plan") == "PREMIUM"
    val follows = followsFaith(me)
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = Ds.s4)) {
        Gap(Ds.s3)
        Tx(t("Profile", "প্রোফাইল"), Theme.type.h1)
        Gap(Ds.s4)
        Card(onClick = { nav.navigate(Settings("edit")) }) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Avatar(me.displayName())
                HGap(Ds.s4)
                Column(Modifier.weight(1f)) {
                    Tx(me.displayName(), Theme.type.h2, maxLines = 1)
                    Tx(me.contact(), Theme.type.small, color = c.text2, maxLines = 1)
                    Gap(6.dp)
                    Box(Modifier.clip(CircleShape).background(if (premium) c.accentSoft else c.surface2).padding(horizontal = 10.dp, vertical = 3.dp)) {
                        Tx(if (premium) t("Premium", "প্রিমিয়াম") else t("Free plan", "ফ্রি প্ল্যান"), Theme.type.caption, color = if (premium) c.accent else c.text2)
                    }
                }
                Ic(R.drawable.ic_pencil, tint = c.text3, size = 20.dp, label = t("Edit", "বদলান"))
            }
        }
        Gap(Ds.s3)
        Row(horizontalArrangement = Arrangement.spacedBy(Ds.s3)) {
            StatTile(t("Streak", "ধারাবাহিকতা"), t(home.data.intOr("streak").let { if (it == 1) "1 day" else "$it days" }, "${num(home.data.intOr("streak"))} দিন"), R.drawable.ic_flame, c.accentSoft, Modifier.weight(1f))
            StatTile(t("Today", "আজ"), num(home.data.intOr("score")), R.drawable.ic_target, c.brandSoft, Modifier.weight(1f))
            StatTile(t("Done", "হয়েছে"), "${num(home.data.intOr("done"))}/${num(home.data.intOr("total"))}", R.drawable.ic_circle_check, c.mintSoft, Modifier.weight(1f))
        }
        if (!premium && g.features.on("monetization.plans")) {
            Gap(Ds.s3)
            Card(color = c.brand, onClick = { nav.navigate(Settings("premium")) }) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Ic(R.drawable.ic_crown, tint = c.onBrand)
                    HGap(Ds.s3)
                    Column(Modifier.weight(1f)) {
                        Tx(t("Try Premium", "প্রিমিয়াম দেখুন"), Theme.type.title, color = c.onBrand)
                        Tx(t("More companion chats, deeper reviews", "বেশি সঙ্গী-চ্যাট, বিস্তারিত রিভিউ"), Theme.type.small, color = c.onBrand.copy(alpha = .85f))
                    }
                    Ic(R.drawable.ic_chevron_right, tint = c.onBrand, size = 20.dp)
                }
            }
        }

        SectionTitle(t("My life", "আমার জীবন"))
        Group {
            ListRow(t("Features I use", "যা ব্যবহার করি"), t("Turn life areas on or off", "জীবনের দিক চালু বা বন্ধ"), R.drawable.ic_layers, onClick = { nav.navigate(Settings("areas")) })
            ListRow(t("My goals", "আমার লক্ষ্য"), null, R.drawable.ic_target, onClick = { nav.navigate(Goals) })
            ListRow(t("Faith", "ধর্ম পালন"), if (follows) t("You follow faith routines", "আপনি ধর্মীয় রুটিন মানছেন") else t("Off. Turn on if you want", "বন্ধ। চাইলে চালু করুন"), app.dayscore.feature.faith.faithIcon(g.session.current),
                onClick = { nav.navigate(if (follows) FaithSpace else FaithOptIn) })
            ListRow(t("My companion", "আমার সঙ্গী"), me.settings().str("companionName") ?: t("Name, tone, memory", "নাম, ধরন, মনে রাখা"), R.drawable.ic_sparkles, onClick = { nav.navigate(Settings("companion")) })
        }

        SectionTitle(t("Settings", "সেটিংস"))
        Group {
            ListRow(t("My day times", "আমার দিনের সময়"), t("Wake, sleep, work and meals", "ঘুম, কাজ আর খাবারের সময়"), R.drawable.ic_clock, onClick = { nav.navigate(Settings("times")) })
            ListRow(t("Notifications", "নোটিফিকেশন"), null, R.drawable.ic_bell, onClick = { nav.navigate(Settings("notify")) })
            ListRow(t("Language and look", "ভাষা ও দেখতে"), null, R.drawable.ic_languages, onClick = { nav.navigate(Settings("look")) })
            ListRow(t("Easier to use", "সহজে ব্যবহার"), t("Easy mode, big text, coach style", "সহজ মোড, বড় লেখা, কোচের ধরন"), R.drawable.ic_accessibility, onClick = { nav.navigate(Settings("easy")) })
            if (g.features.on("monetization.plans")) ListRow(t("Premium", "প্রিমিয়াম"), if (premium) t("Active", "চালু আছে") else t("Free plan", "ফ্রি প্ল্যান"), R.drawable.ic_crown, onClick = { nav.navigate(Settings("premium")) })
        }

        SectionTitle(t("Safety", "নিরাপত্তা"))
        Group {
            ListRow(t("Privacy and data", "গোপনীয়তা ও ডেটা"), t("What we keep, who sees it, download, delete", "কী রাখি, কে দেখে, ডাউনলোড, মুছুন"), R.drawable.ic_shield, onClick = { nav.navigate(Settings("privacy")) })
            ListRow(t("App lock", "অ্যাপ লক"), if (g.prefs.pinHash != null) t("PIN on this phone", "এই ফোনে পিন") else t("Off", "বন্ধ"), R.drawable.ic_lock, onClick = { nav.navigate(Settings("lock")) })
        }

        SectionTitle(t("Other", "অন্যান্য"))
        Group {
            ListRow(t("Help", "সাহায্য"), null, R.drawable.ic_circle_help, onClick = { nav.navigate(Settings("help")) })
            ListRow(t("About DayScore", "DayScore সম্পর্কে"), null, R.drawable.ic_info, onClick = { nav.navigate(Settings("about")) })
        }
        Gap(Ds.s5)
        Btn(t("Log out", "লগ আউট"), { askOut = true }, kind = BtnKind.Danger, icon = R.drawable.ic_log_out, busy = out.busy)
        Gap(96.dp)
    }
    if (askOut) Confirm(
        t("Log out?", "লগ আউট করবেন?"),
        t("All your data stays safe. You can sign in again any time.", "আপনার সব ডেটা নিরাপদ থাকবে। যেকোনো সময় আবার সাইন ইন করতে পারবেন।"),
        t("Log out", "লগ আউট"), onNo = { askOut = false },
    ) { askOut = false; g.prefs.pinHash = null; out { g.session.signOut() } }
}

private fun kotlinx.serialization.json.JsonElement?.intOr(k: String) = int(k) ?: 0

/** A card of list rows, the settings grouping. */
@Composable
fun Group(content: @Composable ColumnScope.() -> Unit) = Card(padding = PaddingValues(vertical = 4.dp), content = content)

/** A yes/no question in the app's colours. */
@Composable
fun Confirm(title: String, body: String, yes: String, danger: Boolean = true, onNo: () -> Unit, no: String? = null, onYes: () -> Unit) {
    val c = Theme.c
    AlertDialog(
        onDismissRequest = onNo, containerColor = c.surface, shape = RoundedCornerShape(Ds.rXl),
        title = { Tx(title, Theme.type.h2) }, text = { Tx(body, Theme.type.body, color = c.text2) },
        confirmButton = { TextButton(onYes) { Tx(yes, Theme.type.button, color = if (danger) c.danger else c.brand) } },
        dismissButton = { TextButton(onNo) { Tx(no ?: t("Cancel", "বাদ"), Theme.type.button, color = c.text2) } },
    )
}

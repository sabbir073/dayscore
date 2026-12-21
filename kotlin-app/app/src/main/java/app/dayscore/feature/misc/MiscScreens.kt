package app.dayscore.feature.misc

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.unit.dp
import app.dayscore.LocalGraph
import app.dayscore.R
import app.dayscore.core.net.ApiError
import app.dayscore.core.net.get
import app.dayscore.core.net.loc
import app.dayscore.core.net.objs
import app.dayscore.core.net.str
import app.dayscore.nav.LocalNav
import app.dayscore.nav.openLink
import app.dayscore.ui.components.AppBar
import app.dayscore.ui.components.Card
import app.dayscore.ui.components.Field
import app.dayscore.ui.components.Gap
import app.dayscore.ui.components.HGap
import app.dayscore.ui.components.Ic
import app.dayscore.ui.components.ListRow
import app.dayscore.ui.components.LoadView
import app.dayscore.ui.components.StateView
import app.dayscore.ui.components.Tx
import app.dayscore.ui.components.rememberGet
import app.dayscore.ui.theme.Ds
import app.dayscore.ui.theme.LocalLang
import app.dayscore.ui.theme.Theme
import app.dayscore.ui.theme.t
import kotlinx.coroutines.delay
import kotlinx.serialization.json.JsonElement
import java.net.URLEncoder
import java.time.Duration
import java.time.Instant

/** Figma 75: notifications, newest first. Opening the page marks them read. */
@Composable
fun NotificationsScreen() {
    val nav = LocalNav.current
    val g = LocalGraph.current
    val lang = LocalLang.current
    val c = Theme.c
    val l = rememberGet("/notifications")
    LaunchedEffect(Unit) { runCatching { g.api.post("/notifications/read") } }
    Column(Modifier.fillMaxSize().background(c.page)) {
        AppBar(t("Notifications", "নোটিফিকেশন"), onBack = { nav.popBackStack() })
        LoadView(l) { d ->
            val list = d.objs
            if (list.isEmpty()) {
                Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    StateView(t("All quiet", "সব চুপচাপ"), t("New notes about your day will show here.", "আপনার দিনের নতুন খবর এখানে দেখাবে।"), R.drawable.ic_inbox)
                }
                return@LoadView
            }
            Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = Ds.s4)) {
                list.forEach { n ->
                    val unread = n.str("readAt") == null
                    Card(Modifier.padding(bottom = 10.dp), color = if (unread) c.brandSoft else c.surface) {
                        Row(verticalAlignment = Alignment.Top) {
                            Box(Modifier.size(36.dp).clip(CircleShape).background(c.surface), contentAlignment = Alignment.Center) {
                                Ic(when (n.str("kind")) { "STREAK" -> R.drawable.ic_flame; "BADGE" -> R.drawable.ic_trophy; "REMINDER" -> R.drawable.ic_bell_ring; else -> R.drawable.ic_bell }, size = 18.dp, tint = c.brand)
                            }
                            HGap(Ds.s3)
                            Column(Modifier.weight(1f)) {
                                Tx(n["title"].loc(lang), Theme.type.title)
                                n["body"].loc(lang).takeIf { it.isNotBlank() }?.let { Tx(it, Theme.type.small, color = c.text2) }
                                Tx(ago(n.str("createdAt"), lang), Theme.type.caption, color = c.text3)
                            }
                        }
                    }
                }
                Gap(Ds.s6)
            }
        }
    }
}

/** "5 min ago" in the chosen language. */
fun ago(iso: String?, lang: String): String {
    val at = runCatching { Instant.parse(iso) }.getOrNull() ?: return ""
    val m = Duration.between(at, Instant.now()).toMinutes()
    val (n, en, bn) = when {
        m < 1 -> return if (lang == "en") "just now" else "এইমাত্র"
        m < 60 -> Triple(m, "min", "মিনিট")
        m < 60 * 24 -> Triple(m / 60, "h", "ঘণ্টা")
        else -> Triple(m / 1440, "d", "দিন")
    }
    return if (lang == "en") "$n $en ago" else app.dayscore.core.util.digits("$n", lang) + " $bn আগে"
}

/** One search box over tasks, notes, lists, people, foods, routines, duas and articles. */
@Composable
fun SearchScreen() {
    val nav = LocalNav.current
    val g = LocalGraph.current
    val lang = LocalLang.current
    val c = Theme.c
    var q by rememberSaveable { mutableStateOf("") }
    var res by remember { mutableStateOf<JsonElement?>(null) }
    var err by remember { mutableStateOf<String?>(null) }
    val focus = remember { FocusRequester() }
    LaunchedEffect(Unit) { runCatching { focus.requestFocus() } }
    LaunchedEffect(q) {
        if (q.trim().length < 2) { res = null; return@LaunchedEffect }
        delay(300)
        try { res = g.api.get("/search?q=" + URLEncoder.encode(q.trim(), "UTF-8")); err = null } catch (e: ApiError) { err = app.dayscore.core.util.userMessage(e, lang) }
    }
    Column(Modifier.fillMaxSize().background(c.page)) {
        AppBar(t("Search", "খুঁজুন"), onBack = { nav.popBackStack() })
        Column(Modifier.padding(horizontal = Ds.s4)) {
            Field(q, { q = it }, "", Modifier.focusRequester(focus), placeholder = t("Tasks, notes, foods, duas…", "কাজ, নোট, খাবার, দোয়া…"), leading = R.drawable.ic_search, ime = ImeAction.Search)
        }
        Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(Ds.s4)) {
            err?.let { Tx(it, Theme.type.small, color = c.danger) }
            val groups = res?.get("groups").objs
            if (res != null && groups.isEmpty()) Tx(t("Nothing found.", "কিছু পাওয়া যায়নি।"), Theme.type.body, color = c.text2)
            groups.forEach { grp ->
                Tx(groupName(grp.str("kind")), Theme.type.caption, color = c.text2)
                Gap(6.dp)
                Card(padding = PaddingValues(vertical = 4.dp)) {
                    grp["items"].objs.forEach { it ->
                        ListRow(it["title"].loc(lang), onClick = { openLink(nav, it.str("link"), id = it.str("id"), kind = grp.str("kind")) })
                    }
                }
                Gap(Ds.s4)
            }
        }
    }
}

@Composable
private fun groupName(k: String?) = when (k) {
    "TASK" -> t("Tasks", "কাজ"); "NOTE" -> t("Notes", "নোট"); "TODO" -> t("To-dos", "করণীয়"); "PERSON" -> t("People", "মানুষ")
    "FOOD" -> t("Foods", "খাবার"); "ROUTINE" -> t("Routines", "রুটিন"); "DUA" -> t("Duas", "দোয়া"); "ARTICLE" -> t("Articles", "লেখা"); else -> k ?: ""
}

/** A page that a later build fills in; it says so plainly instead of a dead end. */
@Composable
fun SoonScreen(title: String) {
    val nav = LocalNav.current
    Column(Modifier.fillMaxSize().background(Theme.c.page)) {
        AppBar(title, onBack = { nav.popBackStack() })
        Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
            StateView(title, t("This link cannot be opened here. You will find everything under Home and Plan.", "এই লিংকটি এখানে খোলা যাচ্ছে না। সবকিছু হোম আর প্ল্যানে পাবেন।"), R.drawable.ic_sparkles)
        }
    }
}

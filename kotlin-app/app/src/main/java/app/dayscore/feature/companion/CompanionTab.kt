package app.dayscore.feature.companion

import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.unit.dp
import app.dayscore.LocalGraph
import app.dayscore.R
import app.dayscore.core.net.ApiError
import app.dayscore.core.net.bool
import app.dayscore.core.net.body
import app.dayscore.core.net.get
import app.dayscore.core.net.int
import app.dayscore.core.net.loc
import app.dayscore.core.net.objs
import app.dayscore.core.net.str
import app.dayscore.feature.faith.followsFaith
import app.dayscore.nav.Area
import app.dayscore.nav.FaithSpace
import app.dayscore.nav.LocalNav
import app.dayscore.nav.MoodLog
import app.dayscore.nav.WeeklyReview
import app.dayscore.ui.components.Btn
import app.dayscore.ui.components.BtnKind
import app.dayscore.ui.components.Card
import app.dayscore.ui.components.Gap
import app.dayscore.ui.components.HGap
import app.dayscore.ui.components.Ic
import app.dayscore.ui.components.IconBtn
import app.dayscore.ui.components.Tx
import app.dayscore.ui.theme.Ds
import app.dayscore.ui.theme.LocalLang
import app.dayscore.ui.theme.Theme
import app.dayscore.ui.theme.num
import app.dayscore.ui.theme.t
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonObject
import java.time.Instant
import java.time.ZoneId

/** One line of the chat. [content] grows while the reply streams in. */
class Msg(val id: String?, val role: String, content: String, val at: String? = null, safety: JsonObject? = null, card: String? = null) {
    var content by mutableStateOf(content)
    var safety by mutableStateOf(safety)
    var card by mutableStateOf(card)
}

/** Figma K2.02: the Companion tab. A warm chat with shortcuts at the top and quick replies after each answer. */
@Composable
fun CompanionTab() {
    val g = LocalGraph.current
    val nav = LocalNav.current
    val c = Theme.c
    val lang = LocalLang.current
    val scope = rememberCoroutineScope()
    val me = g.session.current
    val settings = me?.get("profile")?.get("settings")
    val buddy = settings.str("companionName")?.takeIf { it.isNotBlank() } ?: t("Mithu", "মিঠু")
    val name = me.str("name")?.substringBefore(' ') ?: ""
    val female = settings.str("gender")?.uppercase() == "FEMALE"
    val msgs = remember { mutableStateListOf<Msg>() }
    var loaded by remember { mutableStateOf(false) }
    var left by remember { mutableIntStateOf(10) }
    var limit by remember { mutableIntStateOf(10) }
    var sending by remember { mutableStateOf(false) }
    var limitHit by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    var input by remember { mutableStateOf("") }
    var menu by remember { mutableStateOf(false) }
    val list = rememberLazyListState()
    fun tr(en: String, bn: String) = if (lang == "en") en else bn

    fun read(d: kotlinx.serialization.json.JsonElement?) {
        left = d.int("left") ?: left; limit = d.int("limit") ?: limit
        msgs.clear()
        d?.get("messages").objs.forEach { m ->
            msgs += Msg(m.str("id"), m.str("role") ?: "assistant", m.str("content") ?: "", m.str("createdAt"), m["safety"] as? JsonObject)
        }
        loaded = true
    }
    LaunchedEffect(Unit) {
        g.api.cached("/companion")?.let { read(it) }
        try { read(g.api.get("/companion")); error = null } catch (e: CancellationException) { throw e } catch (e: ApiError) { if (!loaded) error = app.dayscore.core.util.userMessage(e, lang); loaded = true }
    }
    LaunchedEffect(msgs.size, msgs.lastOrNull()?.content?.length) { if (msgs.isNotEmpty()) list.animateScrollToItem(msgs.size + 1) }

    fun send(text: String) {
        val q = text.trim()
        if (q.isEmpty() || sending) return
        if (left <= 0) { limitHit = true; return }
        input = ""
        msgs += Msg(null, "user", q)
        val reply = Msg(null, "assistant", "")
        sending = true
        scope.launch {
            try {
                msgs += reply
                g.api.stream("/companion/chat", body("text" to q)) { ev ->
                    ev.str("delta")?.let { reply.content += it }
                    if (ev.bool("done") == true) {
                        left = ev.int("left") ?: (left - 1); limit = ev.int("limit") ?: limit
                        reply.safety = ev["safety"] as? JsonObject
                        reply.card = ev.str("card")
                    }
                }
                error = null
            } catch (e: CancellationException) { throw e } catch (e: ApiError) {
                msgs.remove(reply)
                if (e.status == 429 || e.body.bool("limitReached") == true) { left = 0; limitHit = true }
                else error = if (e.offline) tr("No internet. Your message was not sent.", "ইন্টারনেট নেই। বার্তা যায়নি।") else app.dayscore.core.util.userMessage(e, lang)
            } finally { sending = false }
        }
    }

    Column(Modifier.fillMaxSize().imePadding()) {
        Row(Modifier.fillMaxWidth().height(56.dp).padding(horizontal = Ds.s2), verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.size(Ds.touch))
            Tx(t("Companion", "সঙ্গী"), Theme.type.title, Modifier.weight(1f), align = androidx.compose.ui.text.style.TextAlign.Center)
            Box {
                IconBtn(R.drawable.ic_ellipsis, { menu = true }, t("More", "আরও"), bg = c.surface)
                DropdownMenu(menu, { menu = false }) {
                    DropdownMenuItem({ Tx(tr("I am not feeling well", "আজ শরীর ভালো নেই"), Theme.type.body) }, { menu = false; send(tr("I am sick", "আমি অসুস্থ")) }, leadingIcon = { Ic(R.drawable.ic_thermometer, size = 20.dp) })
                    DropdownMenuItem({ Tx(t("Today's plate", "আজকের প্লেট"), Theme.type.body) }, { menu = false; nav.navigate(Area("Food")) }, leadingIcon = { Ic(R.drawable.ic_utensils, size = 20.dp) })
                    if (followsFaith(me)) DropdownMenuItem({ Tx(t("Faith", "ধর্ম পালন"), Theme.type.body) }, { menu = false; nav.navigate(FaithSpace) }, leadingIcon = { Ic(app.dayscore.feature.faith.faithIcon(me), size = 20.dp) })
                }
            }
        }
        Row(Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()).padding(horizontal = Ds.s4), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Shortcut(t("How I feel", "মন কেমন আছে")) { nav.navigate(MoodLog) }
            Shortcut(tr("Today's motivation", "আজকের প্রেরণা")) { send(tr("Give me a little motivation for today", "আজকের জন্য একটু প্রেরণা দাও")) }
            Shortcut(t("Weekly review", "সাপ্তাহিক রিভিউ")) { nav.navigate(WeeklyReview) }
            Shortcut(tr("Plan my day", "আজকের পরিকল্পনা")) { send(tr("Plan my day", "আজকের পরিকল্পনা")) }
        }
        LazyColumn(Modifier.weight(1f).fillMaxWidth(), state = list, contentPadding = androidx.compose.foundation.layout.PaddingValues(horizontal = Ds.s4, vertical = 12.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            item {
                Row(Modifier.fillMaxWidth().padding(vertical = 8.dp), horizontalArrangement = Arrangement.Center, verticalAlignment = Alignment.CenterVertically) {
                    Image(painterResource(if (female) R.drawable.char_general_f_wave else R.drawable.char_general_m_wave), null,
                        Modifier.size(56.dp).clip(CircleShape).background(c.brandSoft), contentScale = ContentScale.Crop)
                    HGap(12.dp)
                    Column {
                        Tx(buddy, Theme.type.h2)
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Box(Modifier.size(8.dp).clip(CircleShape).background(c.mint)); HGap(6.dp)
                            Tx(t("Online · by your side · $left left today", "অনলাইন · আপনার পাশে · আজ ${num(left)}টি বাকি"), Theme.type.caption, color = c.text2)
                        }
                    }
                }
                msgs.firstOrNull()?.at?.let { Tx(stamp(it, lang), Theme.type.caption, Modifier.fillMaxWidth(), color = c.text3, align = androidx.compose.ui.text.style.TextAlign.Center) }
            }
            if (loaded && msgs.isEmpty()) item {
                Bubble(Msg(null, "assistant", t("Hello $name, I am $buddy. I can help you plan your day, think something through, or just talk. What is on your mind?",
                    "হ্যালো $name, আমি $buddy। দিনের পরিকল্পনা, কিছু ভাবা, বা শুধু গল্প করার জন্য আমি আছি। কী ভাবছেন?")))
            }
            items(msgs) { m ->
                Column {
                    Bubble(m)
                    m.safety?.let { Gap(10.dp); SafetyCard(it) }
                    when (m.card) {
                        "DIET_CHART" -> { Gap(10.dp); ActionCard(R.drawable.ic_utensils, t("Today's plate", "আজকের প্লেট"), t("Open your diet chart for today", "আজকের ডায়েট চার্ট দেখুন")) { nav.navigate(Area("Food")) } }
                        "SICK" -> { Gap(10.dp); ActionCard(R.drawable.ic_thermometer, t("Sick day care", "অসুস্থ দিনের যত্ন"), t("Switch today to a rest plan with a care guide", "আজকের দিন বিশ্রামের প্ল্যানে বদলান")) { nav.navigate(app.dayscore.nav.Tool("sick")) } }
                    }
                }
            }
            if (limitHit) item {
                Card(color = c.accentSoft) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Ic(R.drawable.ic_lock, tint = c.accentStrong); HGap(10.dp)
                        Tx(t("Today's $limit questions are done", "আজকের ${num(limit)}টি প্রশ্ন শেষ"), Theme.type.title)
                    }
                    Gap(6.dp)
                    Tx(t("Come back tomorrow, $buddy will be here. Premium gives you more questions every day.", "কাল আবার আসুন, $buddy থাকবে। প্রিমিয়ামে প্রতিদিন আরও বেশি প্রশ্ন করা যায়।"), Theme.type.small, color = c.text2)
                }
            }
            if (!sending && msgs.lastOrNull()?.safety == null && !limitHit && loaded) item {
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    listOf(t("Plan my day", "আজকের পরিকল্পনা"), t("I feel tired", "ক্লান্ত লাগছে"), t("How can I save money?", "টাকা জমাব কীভাবে?"), t("Help me sleep better", "ভালো ঘুমের উপায়"))
                        .forEach { s -> Reply(s) { send(s) } }
                }
            }
            error?.let { e -> item { Tx(e, Theme.type.small, color = c.danger) } }
        }
        Row(Modifier.fillMaxWidth().padding(start = Ds.s4, end = Ds.s4, top = 8.dp, bottom = 12.dp), verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.weight(1f).heightIn(min = 52.dp).clip(RoundedCornerShape(26.dp)).background(c.surface).padding(horizontal = 20.dp, vertical = 14.dp), contentAlignment = Alignment.CenterStart) {
                if (input.isEmpty()) Tx(t("Write something…", "কিছু লিখুন…"), Theme.type.body, color = c.text3)
                BasicTextField(input, { input = it }, Modifier.fillMaxWidth().semantics { contentDescription = tr("Message", "বার্তা") }, textStyle = Theme.type.body.copy(color = c.text), maxLines = 4,
                    cursorBrush = SolidColor(c.brand), keyboardOptions = KeyboardOptions(imeAction = ImeAction.Send), keyboardActions = KeyboardActions(onSend = { send(input) }))
            }
            HGap(8.dp)
            Box(Modifier.size(52.dp).clip(CircleShape).background(if (sending || input.isBlank()) c.track else c.brand).clickable(enabled = !sending) { send(input) }, contentAlignment = Alignment.Center) {
                Ic(R.drawable.ic_send, tint = c.onBrand, size = 22.dp, label = t("Send", "পাঠান"))
            }
        }
    }
}

private fun stamp(iso: String, lang: String): String = runCatching {
    val z = Instant.parse(iso).atZone(ZoneId.systemDefault())
    app.dayscore.core.util.longDate(z.toLocalDate().toString(), lang) + ", " + app.dayscore.core.util.clock("%02d:%02d".format(z.hour, z.minute), lang)
}.getOrDefault("")

@Composable
private fun Shortcut(label: String, onClick: () -> Unit) =
    Tx(label, Theme.type.small, Modifier.clip(CircleShape).background(Theme.c.surface).clickable(onClick = onClick).padding(horizontal = 16.dp, vertical = 10.dp), maxLines = 1)

@Composable
private fun Reply(label: String, onClick: () -> Unit) =
    Tx(label, Theme.type.small, Modifier.clip(CircleShape).border(1.5.dp, Theme.c.brand, CircleShape).clickable(onClick = onClick).padding(horizontal = 14.dp, vertical = 8.dp), color = Theme.c.brand)

@Composable
private fun Bubble(m: Msg) {
    val c = Theme.c
    val mine = m.role == "user"
    Row(Modifier.fillMaxWidth(), horizontalArrangement = if (mine) Arrangement.End else Arrangement.Start) {
        Box(Modifier.widthIn(max = 290.dp).clip(RoundedCornerShape(20.dp, 20.dp, if (mine) 6.dp else 20.dp, if (mine) 20.dp else 6.dp))
            .background(if (mine) c.brand else c.surface).padding(horizontal = 16.dp, vertical = 12.dp)) {
            if (m.content.isEmpty()) Tx("…", Theme.type.body, color = c.text2)
            else Tx(m.content, Theme.type.body, color = if (mine) c.onBrand else c.text)
        }
    }
}

@Composable
private fun ActionCard(icon: Int, title: String, sub: String, onClick: () -> Unit) {
    val c = Theme.c
    Card(onClick = onClick) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.size(40.dp).clip(RoundedCornerShape(Ds.rSm)).background(c.mintSoft), contentAlignment = Alignment.Center) { Ic(icon, size = 20.dp) }
            HGap(12.dp)
            Column(Modifier.weight(1f)) { Tx(title, Theme.type.title); Tx(sub, Theme.type.small, color = c.text2) }
            Ic(R.drawable.ic_chevron_right, tint = c.text3, size = 20.dp)
        }
    }
}

/** M48 F.5: words of self-harm or an emergency open this card with the admin's help lines. */
@Composable
fun SafetyCard(safety: JsonObject) {
    val c = Theme.c
    val lang = LocalLang.current
    val ctx = LocalContext.current
    val self = safety.str("kind") == "SELF_HARM"
    val lines = safety["sheet"]?.get("emergency").objs.ifEmpty { listOf(JsonObject(mapOf("label" to kotlinx.serialization.json.JsonPrimitive(t("National emergency", "জাতীয় জরুরি সেবা")), "number" to kotlinx.serialization.json.JsonPrimitive("999")))) }
    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(Ds.rLg)).background(c.surface).border(1.5.dp, c.danger.copy(alpha = .5f), RoundedCornerShape(Ds.rLg)).padding(16.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Ic(R.drawable.ic_heart_handshake, tint = c.danger, size = 20.dp); HGap(8.dp)
            Tx(if (self) t("You are not alone", "আপনি একা নন") else t("Get help now", "এখনই সাহায্য নিন"), Theme.type.title)
        }
        Gap(6.dp)
        Tx(if (self) t("Please talk to someone right now. These lines are there for you.", "এখনই কারও সাথে কথা বলুন। এই নম্বরগুলো আপনার জন্যই।")
            else t("Do not wait. Call, or go to the nearest hospital.", "দেরি করবেন না। কল করুন, বা কাছের হাসপাতালে যান।"), Theme.type.small, color = c.text2)
        lines.forEach { e ->
            val number = e.str("number") ?: return@forEach
            Gap(8.dp)
            Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp)).background(c.dangerSoft)
                .clickable { ctx.startActivity(Intent(Intent.ACTION_DIAL, Uri.parse("tel:$number"))) }.padding(horizontal = 12.dp, vertical = 10.dp), verticalAlignment = Alignment.CenterVertically) {
                Ic(R.drawable.ic_phone, tint = c.danger, size = 18.dp); HGap(8.dp)
                Tx(e["label"].loc(lang), Theme.type.small, Modifier.weight(1f), maxLines = 2)
                Tx(number, Theme.type.title, color = c.danger)
            }
        }
    }
}

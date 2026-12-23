package app.dayscore.feature.plan

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.unit.dp
import app.dayscore.LocalGraph
import app.dayscore.R
import app.dayscore.core.net.body
import app.dayscore.core.net.get
import app.dayscore.core.net.int
import app.dayscore.core.net.loc
import app.dayscore.core.net.objs
import app.dayscore.core.net.str
import app.dayscore.core.util.longDate
import app.dayscore.nav.LocalNav
import app.dayscore.nav.openLink
import app.dayscore.ui.components.Btn
import app.dayscore.ui.components.BtnKind
import app.dayscore.ui.components.Card
import app.dayscore.ui.components.Field
import app.dayscore.ui.components.Gap
import app.dayscore.ui.components.HGap
import app.dayscore.ui.components.Hub
import app.dayscore.ui.components.Ic
import app.dayscore.ui.components.ListRow
import app.dayscore.ui.components.Progress
import app.dayscore.ui.components.SectionTitle
import app.dayscore.ui.components.StatTile
import app.dayscore.ui.components.Tx
import app.dayscore.ui.components.rememberAction
import app.dayscore.ui.components.rememberGet
import app.dayscore.ui.theme.Ds
import app.dayscore.ui.theme.LocalLang
import app.dayscore.ui.theme.Theme
import app.dayscore.ui.theme.num
import app.dayscore.ui.theme.t
import app.dayscore.ui.components.DateField
import app.dayscore.ui.components.Photo
import java.time.LocalDate

/** Household: today's chores by rota, the month's bazar, and the family money tools. */
@Composable
fun FamilyHousehold() {
    val nav = LocalNav.current
    val lang = LocalLang.current
    val c = Theme.c
    val chores = rememberGet("/family/chores")
    val bazar = rememberGet("/family/bazar")
    if (chores.data == null && chores.error != null) {
        Card(color = c.brandSoft) {
            Tx(t("Bring your family in", "পরিবারকে যুক্ত করুন"), Theme.type.h2)
            Gap(Ds.s2)
            Tx(t("Share chores, bazar and family money. Children get their own safe space.", "ঘরের কাজ, বাজার আর পরিবারের টাকা ভাগ করে নিন। সন্তানদের জন্য আলাদা নিরাপদ জায়গা।"), Theme.type.body, color = c.text2)
            Gap(Ds.s3)
            Btn(t("Set up family", "পরিবার তৈরি করুন"), { openLink(nav, "/family") })
        }
        return
    }
    SectionTitle(t("Chores today", "আজকের ঘরের কাজ"))
    val list = chores.data.objs
    if (list.isEmpty()) Card { Tx(t("No chores yet.", "এখনো কোনো কাজ নেই।"), Theme.type.body, color = c.text2) }
    else Card(padding = PaddingValues(vertical = 4.dp)) {
        list.forEach { ch -> ListRow(ch["title"].loc(lang), ch["today"].str("name")?.let { t("Today: $it", "আজ: $it") }, R.drawable.ic_house) }
    }
    val items = bazar.data?.get("items").objs
    if (items.isNotEmpty()) {
        SectionTitle(t("This month's bazar", "এ মাসের বাজার"))
        Card(padding = PaddingValues(vertical = 4.dp)) {
            items.take(8).forEach { i -> ListRow(i["label"].loc(lang), listOfNotNull(i.str("qty")?.let { app.dayscore.core.util.digits(it.removeSuffix(".00"), lang) }, i.str("unit")?.let { app.dayscore.core.util.unitName(it, lang) }).joinToString(" "), trailing = { Tx(money(i.str("price"), lang), Theme.type.caption, color = c.text2) }) }
        }
    }
    SectionTitle(t("More for the family", "পরিবারের আরও"))
    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        StatTile(t("Family money", "পরিবারের টাকা"), t("Open", "খুলুন"), R.drawable.ic_wallet, c.accentSoft, Modifier.weight(1f)) { openLink(nav, "/family/money") }
        StatTile(t("Children", "সন্তান"), t("Open", "খুলুন"), R.drawable.ic_users, c.mintSoft, Modifier.weight(1f)) { openLink(nav, "/kids") }
    }
}

/** Trips: upcoming trips with their fund, ideas for places, and a quick new trip. */
@Composable
fun TripsScreen() = Hub(t("Trips", "ভ্রমণ"), listOf(t("My trips", "আমার ভ্রমণ"), t("Places", "জায়গা"))) { tab ->
    val g = LocalGraph.current
    val nav = LocalNav.current
    val lang = LocalLang.current
    val c = Theme.c
    val home = rememberGet("/tours/home")
    val d = home.data
    if (tab == 0) {
        val tours = d?.get("tours").objs
        if (d != null) Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            StatTile(t("Visited", "ঘুরেছি"), num(d["stats"].int("visited") ?: 0), R.drawable.ic_plane, c.mintSoft, Modifier.weight(1f))
            StatTile(t("Coming up", "আসছে"), num(d["stats"].int("upcoming") ?: 0), R.drawable.ic_calendar, c.brandSoft, Modifier.weight(1f))
        }
        SectionTitle(t("Upcoming", "সামনের ভ্রমণ"))
        if (tours.isEmpty()) Card { Tx(t("No trips planned. Start one below.", "কোনো ভ্রমণ ঠিক হয়নি। নিচে শুরু করুন।"), Theme.type.body, color = c.text2) }
        tours.forEach { tr ->
            Card(Modifier.padding(bottom = 10.dp), padding = PaddingValues(0.dp), onClick = { openLink(nav, "/trips/" + tr.str("id")) }) {
                tr.str("image")?.let { Photo(it, Modifier.fillMaxWidth().height(120.dp)) }
                Column(Modifier.padding(Ds.s4)) {
                    Tx(tr.str("title") ?: tr.str("destination") ?: "", Theme.type.title)
                    Tx(longDate(tr.str("startDate"), lang) + " · " + t("in ${tr.int("daysLeft") ?: 0} days", "${num(tr.int("daysLeft") ?: 0)} দিন পর"), Theme.type.caption, color = c.text2)
                    val fund = tr["fund"]
                    val target = fund.int("target") ?: 0
                    if (target > 0) { Gap(6.dp); Progress((fund.int("collected") ?: 0) / target.toFloat()); Tx(money(fund.str("collected"), lang) + " / " + money(fund.str("target"), lang), Theme.type.caption, color = c.text2) }
                }
            }
        }
        SectionTitle(t("Plan a trip", "নতুন ভ্রমণ"))
        var dest by rememberSaveable { mutableStateOf("") }
        var start by rememberSaveable { mutableStateOf(LocalDate.now().plusDays(14).toString()) }
        var days by rememberSaveable { mutableStateOf("3") }
        val act = rememberAction()
        Field(dest, { dest = it }, t("Where to?", "কোথায়?"), placeholder = t("Cox's Bazar", "কক্সবাজার"))
        Gap(Ds.s3)
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            DateField(start, { start = it }, t("Start", "কবে শুরু"), Modifier.weight(1.4f))
            Field(days, { days = it.filter(Char::isDigit).take(2) }, t("How many days", "কত দিন"), Modifier.weight(1f), type = androidx.compose.ui.text.input.KeyboardType.Number)
        }
        act.error?.let { Gap(6.dp); Tx(it, Theme.type.small, color = c.danger) }
        Gap(Ds.s3)
        Btn(t("Create trip", "ভ্রমণ তৈরি করুন"), {
            act {
                val s = LocalDate.parse(start.trim())
                g.api.post("/tours", body("destination" to dest.trim(), "title" to dest.trim(), "startDate" to s.toString(), "endDate" to s.plusDays(((days.toLongOrNull() ?: 1) - 1).coerceAtLeast(0)).toString()))
                dest = ""; home.reload()
            }
        }, busy = act.busy, enabled = dest.isNotBlank())
    } else {
        d?.get("places").objs.forEach { p ->
            Card(Modifier.padding(bottom = 10.dp), padding = PaddingValues(0.dp), onClick = { openLink(nav, "/tours/places/" + p.str("slug")) }) {
                p.str("image")?.let { Photo(it, Modifier.fillMaxWidth().height(140.dp)) }
                Column(Modifier.padding(Ds.s4)) {
                    Tx(p["name"].loc(lang), Theme.type.title)
                    p["region"].loc(lang).takeIf { it.isNotBlank() }?.let { Tx(it, Theme.type.caption, color = c.text2) }
                }
            }
        }
    }
}

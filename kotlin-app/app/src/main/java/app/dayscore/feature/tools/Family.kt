package app.dayscore.feature.tools

import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import app.dayscore.LocalGraph
import app.dayscore.R
import app.dayscore.core.net.arr
import app.dayscore.core.net.bool
import app.dayscore.core.net.body
import app.dayscore.core.net.dbl
import app.dayscore.core.net.int
import app.dayscore.core.net.loc
import app.dayscore.core.net.obj
import app.dayscore.core.net.objs
import app.dayscore.core.net.str
import app.dayscore.core.util.longDate
import app.dayscore.nav.LocalNav
import app.dayscore.nav.Tool
import app.dayscore.ui.components.Btn
import app.dayscore.ui.components.BtnKind
import app.dayscore.ui.components.Card
import app.dayscore.ui.components.Chip
import app.dayscore.ui.components.Field
import app.dayscore.ui.components.Gap
import app.dayscore.ui.components.Hub
import app.dayscore.ui.components.ListRow
import app.dayscore.ui.components.LoadView
import app.dayscore.ui.components.Progress
import app.dayscore.ui.components.SectionTitle
import app.dayscore.ui.components.Toggle
import app.dayscore.ui.components.Tx
import app.dayscore.ui.components.rememberAction
import app.dayscore.ui.components.rememberGet
import app.dayscore.ui.theme.Ds
import app.dayscore.ui.theme.LocalLang
import app.dayscore.ui.theme.Theme
import app.dayscore.ui.theme.num
import app.dayscore.ui.theme.t
import kotlinx.serialization.json.JsonObject

@Composable private fun tk(n: Double?) = taka(n?.toString())

/** The family group: people, shared wallets, goals, bills, chores, and requests from children. */
@Composable
fun FamilyScreen() {
    val g = LocalGraph.current
    val nav = LocalNav.current
    val lang = LocalLang.current
    val c = Theme.c
    val l = rememberGet("/family")
    val act = rememberAction()
    var name by rememberSaveable { mutableStateOf("") }
    var code by rememberSaveable { mutableStateOf("") }
    Hub(t("Family", "পরিবার"), emptyList()) {
        LoadView(l) { raw ->
            val d = raw.obj
            val fam = d["family"] as? JsonObject
            if (fam == null) {
                Tx(t("Keep the family's money, bazar, chores and children's plans in one place. Each person still keeps their own things private.", "পরিবারের টাকা, বাজার, ঘরের কাজ আর সন্তানের পরিকল্পনা এক জায়গায়। প্রত্যেকের নিজের জিনিস গোপন থাকে।"), Theme.type.body, color = c.text2)
                SectionTitle(t("Start a family", "পরিবার তৈরি করুন"))
                Field(name, { name = it }, t("Family name", "পরিবারের নাম"), placeholder = t("e.g. Uddin home", "যেমন: উদ্দিন বাড়ি"))
                Gap(Ds.s2)
                Btn(t("Create", "তৈরি করুন"), { act { g.api.post("/family", body("name" to name.trim())); l.reload() } }, enabled = name.isNotBlank(), busy = act.busy)
                SectionTitle(t("Or join with a code", "অথবা কোড দিয়ে যোগ দিন"))
                Field(code, { code = it.uppercase() }, t("Invite code", "আমন্ত্রণ কোড"))
                Gap(Ds.s2)
                Btn(t("Join", "যোগ দিন"), { act { g.api.post("/family/join", body("code" to code.trim())); l.reload() } }, kind = BtnKind.Secondary, enabled = code.isNotBlank())
                act.error?.let { Gap(Ds.s2); Tx(it, Theme.type.small, color = c.danger) }
                return@LoadView
            }
            val me = d["me"].obj; val can = me["can"]
            Card(color = c.brandSoft) {
                Tx((fam.str("emoji")?.let { "$it " } ?: "") + (fam.str("name") ?: ""), Theme.type.h2)
                fam.str("code")?.let { code ->
                    val ctx = androidx.compose.ui.platform.LocalContext.current
                    val msg = t("Join our family on DayScore with this code: $code", "DayScore-এ আমাদের পরিবারে যোগ দিন। কোড: $code")
                    Row(verticalAlignment = androidx.compose.ui.Alignment.CenterVertically) {
                        Tx(t("Invite code: $code", "আমন্ত্রণ কোড: $code"), Theme.type.small, Modifier.weight(1f), color = c.text2)
                        TextButton({ ctx.startActivity(android.content.Intent.createChooser(android.content.Intent(android.content.Intent.ACTION_SEND).setType("text/plain").putExtra(android.content.Intent.EXTRA_TEXT, msg), null)) }) { Tx(t("Share", "শেয়ার করুন"), Theme.type.button, color = c.brand) }
                    }
                }
                d["coach"].loc(lang).takeIf { it.isNotBlank() }?.let { Gap(Ds.s2); Tx(it, Theme.type.body) }
            }
            SectionTitle(t("People", "সদস্য"))
            Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                d["members"].objs.forEach { m -> Chip((m.str("name") ?: "") + (m.str("relation")?.takeIf { it.isNotBlank() }?.let { " · $it" } ?: ""), m.bool("isMe") == true, {}) }
            }
            val wallets = d["wallets"].objs
            if (wallets.isNotEmpty()) {
                SectionTitle(t("Wallets", "ওয়ালেট"), t("Money", "টাকা")) { nav.navigate(Tool("family-money")) }
                Card(padding = PaddingValues(vertical = 4.dp)) {
                    wallets.forEach { w -> ListRow(walletName(w.str("name")), null, R.drawable.ic_wallet, onClick = { nav.navigate(Tool("family-money")) }, trailing = { Tx(tk(w.dbl("balance")), Theme.type.title) }) }
                }
            }
            val bills = d["bills"].objs
            if (bills.isNotEmpty()) {
                SectionTitle(t("Bills coming", "আসছে বিল"))
                Card(padding = PaddingValues(vertical = 4.dp)) {
                    bills.forEach { b ->
                        val days = b.int("inDays") ?: 0
                        ListRow(b.str("title") ?: "", (if (days < 0) t("Overdue", "সময় পার") else t("In $days days", "${num(days)} দিন পর")) + (b.str("assignee")?.let { " · $it" } ?: ""), R.drawable.ic_receipt, trailing = {
                            TextButton({ act { g.api.post("/family/bills/${b.str("id")}/pay", body("walletId" to wallets.firstOrNull()?.str("id"))); l.reload() } }) { Tx(t("Paid ", "দিলাম ") + tk(b.dbl("amount")), Theme.type.caption, color = c.brand) }
                        })
                    }
                }
            }
            val goals = d["goals"].objs
            if (goals.isNotEmpty()) {
                SectionTitle(t("Saving for", "যার জন্য জমাচ্ছি"))
                goals.forEach { gl ->
                    Card(Modifier.padding(bottom = Ds.s2)) {
                        Tx(gl.str("title") ?: "", Theme.type.title)
                        Gap(6.dp); Progress((gl.int("pct") ?: 0) / 100f); Gap(4.dp)
                        Tx(tk(gl.dbl("saved")) + " / " + tk(gl.dbl("target")) + (gl.str("deadline")?.let { " · " + longDate(it, lang) } ?: ""), Theme.type.small, color = c.text2)
                    }
                }
            }
            val chores = d["chores"].objs
            if (chores.isNotEmpty()) {
                SectionTitle(t("Chores today", "আজকের ঘরের কাজ"))
                Card(padding = PaddingValues(vertical = 4.dp)) {
                    chores.forEach { ch ->
                        val done = ch.bool("done") == true
                        ListRow(ch["title"].loc(lang).ifBlank { ch.str("title") ?: "" }, ch.str("memberName"), R.drawable.ic_house, trailing = {
                            Toggle(done, { if (!done) act { g.api.post("/family/chores/${ch.str("id")}/done", body()); l.reload() } }, ch["title"].loc(lang))
                        })
                    }
                }
            }
            SectionTitle(t("Requests", "চাওয়া"))
            FamilyRequests(can.bool("approve") == true, can.bool("request") == true, wallets.firstOrNull()?.str("id"))
            Gap(Ds.s3)
            Btn(t("Children", "সন্তান"), { nav.navigate(Tool("kids")) }, kind = BtnKind.Secondary, icon = R.drawable.ic_users)
            act.error?.let { Gap(Ds.s2); Tx(it, Theme.type.small, color = c.danger) }
        }
    }
}

@Composable
private fun FamilyRequests(approve: Boolean, canAsk: Boolean, wallet: String?) {
    val g = LocalGraph.current
    val c = Theme.c
    val l = rememberGet("/family/requests")
    val act = rememberAction()
    var amount by rememberSaveable { mutableStateOf("") }
    var why by rememberSaveable { mutableStateOf("") }
    LoadView(l) { raw ->
        val rows = raw.arr.mapNotNull { it as? JsonObject }
        if (rows.isEmpty()) Tx(t("No requests.", "কোনো চাওয়া নেই।"), Theme.type.small, color = c.text2)
        else Card(padding = PaddingValues(vertical = 4.dp)) {
            rows.take(8).forEach { r ->
                val pending = r.str("status") == "PENDING"
                ListRow((r.str("memberName") ?: "") + " · " + tk(r.dbl("amount")), r.str("reason"), null, trailing = {
                    if (pending && approve && r.bool("mine") != true) Row {
                        TextButton({ act { g.api.post("/family/requests/${r.str("id")}/decide", body("approve" to true, "walletId" to wallet)); l.reload() } }) { Tx(t("Yes", "হ্যাঁ"), Theme.type.caption, color = c.mint) }
                        TextButton({ act { g.api.post("/family/requests/${r.str("id")}/decide", body("approve" to false)); l.reload() } }) { Tx(t("No", "না"), Theme.type.caption, color = c.danger) }
                    } else Tx(when (r.str("status")) { "APPROVED" -> t("Yes", "হ্যাঁ"); "DECLINED", "REJECTED" -> t("No", "না"); "PENDING" -> t("Waiting", "অপেক্ষায়"); else -> r.str("status") ?: "" }, Theme.type.caption, color = c.text2)
                })
            }
        }
        if (canAsk && !approve) {
            Gap(Ds.s3)
            Field(amount, { amount = it.filter(Char::isDigit) }, t("How much do you need?", "কত টাকা লাগবে?"), type = KeyboardType.Number)
            Gap(Ds.s2)
            Field(why, { why = it }, t("What for?", "কীসের জন্য?"))
            Gap(Ds.s2)
            Btn(t("Ask", "চাই"), { act { g.api.post("/family/requests", body("amount" to (amount.toIntOrNull() ?: 0), "reason" to why.trim())); amount = ""; why = ""; l.reload() } }, kind = BtnKind.Secondary, enabled = amount.isNotBlank() && why.isNotBlank())
        }
        act.error?.let { Gap(Ds.s2); Tx(it, Theme.type.small, color = c.danger) }
    }
}

/** The server names the first wallet itself, in English. */
@Composable
private fun walletName(n: String?) = if (n == null || n == "Family cash box") t("Family cash box", "পরিবারের টাকা") else n

/** Shared family money: this month's entries by wallet, and a quick add. */
@Composable
fun FamilyMoneyScreen() {
    val g = LocalGraph.current
    val lang = LocalLang.current
    val c = Theme.c
    val l = rememberGet("/family/money")
    val hub = rememberGet("/family")
    val act = rememberAction()
    var type by rememberSaveable { mutableStateOf("EXPENSE") }
    var amount by rememberSaveable { mutableStateOf("") }
    var cat by rememberSaveable { mutableStateOf<String?>(null) }
    var wallet by rememberSaveable { mutableStateOf<String?>(null) }
    var note by rememberSaveable { mutableStateOf("") }
    Hub(t("Family money", "পরিবারের টাকা"), emptyList()) {
        LoadView(l) { raw ->
            val d = raw.obj
            val ws = d["wallets"].objs
            val cats = hub.data.obj["categories"].objs
            Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                ws.forEach { w -> Card(Modifier.padding(end = 0.dp), color = if ((wallet ?: ws.firstOrNull()?.str("id")) == w.str("id")) c.brandSoft else c.surface, onClick = { wallet = w.str("id") }) {
                    Tx(walletName(w.str("name")), Theme.type.caption, color = c.text2); Tx(tk(w.dbl("balance")), Theme.type.title)
                } }
            }
            SectionTitle(t("Add", "যোগ করুন"))
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                Chip(t("Spent", "খরচ"), type == "EXPENSE", { type = "EXPENSE" }); Chip(t("Got", "আয়"), type == "INCOME", { type = "INCOME" })
            }
            Gap(Ds.s2)
            Field(amount, { amount = it.filter(Char::isDigit) }, t("Amount", "পরিমাণ"), type = KeyboardType.Number)
            if (type == "EXPENSE" && cats.isNotEmpty()) {
                Gap(Ds.s2)
                FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    cats.forEach { k -> Chip(k["name"].loc(lang), cat == k.str("id"), { cat = k.str("id") }) }
                }
            }
            Gap(Ds.s2)
            Field(note, { note = it }, t("Note (optional)", "নোট (ঐচ্ছিক)"))
            Gap(Ds.s2)
            Btn(t("Save", "সেভ"), {
                act {
                    g.api.post("/family/tx", body("walletId" to (wallet ?: ws.firstOrNull()?.str("id")), "type" to type, "amount" to (amount.toIntOrNull() ?: 0), "category" to cat, "note" to note.ifBlank { null }))
                    amount = ""; note = ""; l.reload()
                }
            }, enabled = amount.isNotBlank(), busy = act.busy)
            act.error?.let { Gap(Ds.s2); Tx(it, Theme.type.small, color = c.danger) }
            SectionTitle(t("This month", "এই মাস"))
            val entries = d["entries"].objs
            if (entries.isEmpty()) Tx(t("Nothing yet this month.", "এ মাসে এখনো কিছু নেই।"), Theme.type.small, color = c.text2)
            else Card(padding = PaddingValues(vertical = 4.dp)) {
                entries.take(40).forEach { e ->
                    val catName = cats.firstOrNull { it.str("id") == e.str("category") }?.get("name").loc(lang)
                    ListRow(e.str("note")?.ifBlank { null } ?: catName.ifBlank { if (e.str("type") == "INCOME") t("Income", "আয়") else t("Spent", "খরচ") },
                        listOfNotNull(e.str("memberName"), longDate(e.str("date"), lang)).joinToString(" · "), null, trailing = {
                            Tx((if (e.str("type") == "INCOME") "+" else "−") + tk(e.dbl("amount")), Theme.type.title, color = if (e.str("type") == "INCOME") c.mint else c.text)
                        })
                }
            }
        }
    }
}

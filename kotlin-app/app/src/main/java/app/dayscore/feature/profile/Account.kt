package app.dayscore.feature.profile

import android.content.Intent
import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.LifecycleResumeEffect
import app.dayscore.LocalGraph
import app.dayscore.R
import app.dayscore.core.net.arr
import app.dayscore.core.net.bool
import app.dayscore.core.net.body
import app.dayscore.core.net.int
import app.dayscore.core.net.loc
import app.dayscore.core.net.obj
import app.dayscore.core.net.objs
import app.dayscore.core.net.str
import app.dayscore.ui.components.Btn
import app.dayscore.ui.components.BtnKind
import app.dayscore.ui.components.Card
import app.dayscore.ui.components.Field
import app.dayscore.ui.components.Gap
import app.dayscore.ui.components.HGap
import app.dayscore.ui.components.Hub
import app.dayscore.ui.components.Ic
import app.dayscore.ui.components.ListRow
import app.dayscore.ui.components.LoadView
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
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.JsonObject

/** "2026-12-20T..." as a short date in the reader's language. */
private fun day(iso: String?, lang: String): String {
    val d = iso?.take(10) ?: return ""
    val p = d.split("-"); if (p.size < 3) return d
    val months = if (lang == "en") listOf("Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec")
    else listOf("জানু", "ফেব্রু", "মার্চ", "এপ্রিল", "মে", "জুন", "জুলাই", "আগস্ট", "সেপ্টে", "অক্টো", "নভে", "ডিসে")
    val n = "${p[2].toInt()} ${months[p[1].toInt() - 1]} ${p[0]}"
    return if (lang == "en") n else n.map { if (it in '0'..'9') "০১২৩৪৫৬৭৮৯"[it - '0'] else it }.joinToString("")
}

// ---- Privacy and data (merges Flutter's Privacy center, Devices and Data export) ------------------------------------------

@Composable
fun PrivacyScreen() {
    val g = LocalGraph.current
    val ctx = LocalContext.current
    val lang = LocalLang.current
    val c = Theme.c
    val pv = rememberGet("/me/privacy")
    val act = rememberAction()
    var note by remember { mutableStateOf<String?>(null) }
    var delArea by remember { mutableStateOf<JsonObject?>(null) }
    var delAccount by rememberSaveable { mutableStateOf(false) }
    val saveFile = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("application/json")) { uri ->
        if (uri != null) act {
            val data = runCatching { g.api.get("/me/privacy/export") }.getOrElse { g.api.get("/me/export") }
            withContext(Dispatchers.IO) { ctx.contentResolver.openOutputStream(uri)?.use { it.write(data.toString().toByteArray()) } }
            note = if (lang == "en") "Saved your data file." else "আপনার ডেটা ফাইল সেভ হয়েছে।"
        }
    }
    Hub(t("Privacy and data", "গোপনীয়তা ও ডেটা"), emptyList()) {
        LoadView(pv) { d ->
            d.str("deleteAfter")?.let { at ->
                Card(color = c.dangerSoft) {
                    Tx(t("Your account will be deleted on ${day(at, lang)}", "${day(at, lang)} তারিখে আপনার অ্যাকাউন্ট মুছে যাবে"), Theme.type.title, color = c.danger)
                    Gap(Ds.s2)
                    Btn(t("Keep my account", "অ্যাকাউন্ট রাখুন"), { act { g.api.post("/me/privacy/keep-account"); pv.reload() } }, kind = BtnKind.Secondary)
                }
                Gap(Ds.s3)
            }
            Card(color = c.brandSoft) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Ic(R.drawable.ic_shield, tint = c.brand); HGap(Ds.s3)
                    Tx(d.obj["admins"].loc(lang), Theme.type.body, Modifier.weight(1f))
                }
            }
            SectionTitle(t("What we keep", "আমরা কী রাখি"))
            Group {
                d.obj["areas"].objs.forEach { a ->
                    val n = a.int("count") ?: 0
                    ListRow(a["label"].loc(lang), a["what"].loc(lang), null, trailing = {
                        Column(horizontalAlignment = Alignment.End) {
                            Tx(t("$n rows", "${num(n)}টি"), Theme.type.caption, color = c.text2)
                            if (n > 0) TextButton({ delArea = a }) { Tx(t("Delete", "মুছুন"), Theme.type.caption, color = c.danger) }
                        }
                    })
                }
            }
            val sees = d.obj["sees"].objs
            SectionTitle(t("Who can see what", "কে কী দেখতে পায়"))
            Card {
                if (sees.isEmpty()) Tx(t("Only you. You have not joined a circle, family or institution.", "শুধু আপনি। কোনো সার্কেল, পরিবার বা প্রতিষ্ঠানে যোগ দেননি।"), Theme.type.body, color = c.text2)
                sees.forEachIndexed { i, s ->
                    if (i > 0) Gap(Ds.s3)
                    Tx(s["who"].loc(lang), Theme.type.title); Tx(s["what"].loc(lang), Theme.type.small, color = c.text2)
                }
            }
            val consents = d.obj["consents"].objs.groupBy { it.str("kind") }.mapNotNull { it.value.firstOrNull() }.filter { it.str("kind") != "TERMS" }
            if (consents.isNotEmpty()) {
                SectionTitle(t("Permissions you gave", "আপনার দেওয়া অনুমতি"))
                Group {
                    consents.forEach { k ->
                        val on = k.bool("granted") == true
                        ListRow(k["label"].loc(lang), day(k.str("at"), lang), null, trailing = {
                            Toggle(on, { v -> act { g.api.post("/me/privacy/consent", body("kind" to k.str("kind"), "granted" to v)); pv.reload() } }, k["label"].loc(lang))
                        })
                    }
                }
            }
            SectionTitle(t("Phones signed in", "যে ফোনে সাইন ইন আছে"))
            val phones = d.obj["sessions"].objs.sortedByDescending { it.bool("current") == true }
            var allPhones by rememberSaveable { mutableStateOf(false) }
            Group {
                (if (allPhones) phones else phones.take(5)).forEach { s ->
                    val here = s.bool("current") == true
                    ListRow(s.str("deviceName")?.takeIf { it != "Unknown device" } ?: t("Unknown device", "অজানা ফোন"), listOfNotNull(s.str("city"), day(s.str("lastSeenAt"), lang)).joinToString(" · "), R.drawable.ic_smartphone, trailing = {
                        if (here) Tx(t("This phone", "এই ফোন"), Theme.type.caption, color = c.brand)
                        else TextButton({ act { g.api.delete("/me/privacy/sessions/${s.str("id")}"); pv.reload() } }) { Tx(t("Sign out", "সাইন আউট"), Theme.type.caption, color = c.danger) }
                    })
                }
            }
            if (!allPhones && phones.size > 5) TextButton({ allPhones = true }) { Tx(t("Show all ${phones.size}", "সব ${num(phones.size)}টি দেখুন"), Theme.type.caption, color = c.brand) }
        }
        Gap(Ds.s5)
        Btn(t("Download my data", "আমার ডেটা ডাউনলোড"), { saveFile.launch("dayscore-data.json") }, kind = BtnKind.Secondary, icon = R.drawable.ic_download, busy = act.busy)
        (note ?: act.error)?.let { Gap(Ds.s2); Tx(it, Theme.type.small, color = if (note != null) c.text2 else c.danger) }
        Gap(Ds.s3)
        Btn(t("Delete my account", "অ্যাকাউন্ট মুছে ফেলুন"), { delAccount = true }, kind = BtnKind.Danger, icon = R.drawable.ic_trash_2)
        Tx(t("You get 30 days to change your mind: signing in again keeps the account.", "মত বদলাতে ৩০ দিন সময় পাবেন: আবার সাইন ইন করলে অ্যাকাউন্ট থেকে যাবে।"), Theme.type.small, Modifier.padding(top = Ds.s2), color = c.text2)
    }
    delArea?.let { a ->
        val label = a["label"].loc(lang)
        TypeToConfirm(
            t("Delete $label data?", "$label-এর ডেটা মুছবেন?"), a["what"].loc(lang) + " " + t("This cannot be undone.", "এটি আর ফেরানো যাবে না।"), label,
            onNo = { delArea = null },
        ) { delArea = null; act { g.api.post("/me/privacy/delete", body("area" to a.str("key"), "confirm" to true)); pv.reload() } }
    }
    if (delAccount) TypeToConfirm(
        t("Delete your account?", "অ্যাকাউন্ট মুছবেন?"),
        t("Everything is erased after 30 days. You will be signed out on every phone now.", "৩০ দিন পরে সব মুছে যাবে। এখনই সব ফোন থেকে সাইন আউট হবে।"), t("DELETE", "মুছুন"),
        onNo = { delAccount = false },
    ) { delAccount = false; act { g.api.delete("/me"); g.session.signOut() } }
}

/** A dangerous step: the person types [word] first. */
@Composable
private fun TypeToConfirm(title: String, body: String, word: String, onNo: () -> Unit, onYes: () -> Unit) {
    val c = Theme.c
    var typed by remember { mutableStateOf("") }
    val ok = typed.trim().equals(word, ignoreCase = true)
    AlertDialog(
        onDismissRequest = onNo, containerColor = c.surface, shape = RoundedCornerShape(Ds.rXl),
        title = { Tx(title, Theme.type.h2) },
        text = {
            Column {
                Tx(body, Theme.type.body, color = c.text2); Gap(Ds.s3)
                Field(typed, { typed = it }, t("Type \"$word\" to confirm", "নিশ্চিত করতে \"$word\" লিখুন"))
            }
        },
        confirmButton = { TextButton(onYes, enabled = ok) { Tx(t("Delete", "মুছুন"), Theme.type.button, color = if (ok) c.danger else c.text3) } },
        dismissButton = { TextButton(onNo) { Tx(t("Cancel", "বাদ"), Theme.type.button, color = c.text2) } },
    )
}

// ---- Premium (merges Flutter's Premium and Subscription pages) -----------------------------------------------------------

private val GATEWAY_NAMES = mapOf("bkash" to "bKash", "nagad" to "Nagad", "sslcommerz" to "Card / SSLCommerz")

@Composable
fun PremiumScreen() {
    val g = LocalGraph.current
    val ctx = LocalContext.current
    val lang = LocalLang.current
    val c = Theme.c
    val bill = rememberGet("/billing")
    val act = rememberAction()
    var picked by rememberSaveable { mutableStateOf<String?>(null) }
    var promo by rememberSaveable { mutableStateOf("") }
    var pending by rememberSaveable { mutableStateOf<String?>(null) }
    var note by remember { mutableStateOf<String?>(null) }
    // Back from the payment page: ask the server how it went, then show the new plan.
    LifecycleResumeEffect(pending) {
        val id = pending
        if (id != null) act {
            val r = g.api.get("/billing/payments/$id")
            note = when (r.str("status")) {
                "PAID" -> { pending = null; g.session.refreshMe(); bill.reload(); if (lang == "en") "Payment received. Premium is on." else "পেমেন্ট পাওয়া গেছে। প্রিমিয়াম চালু।" }
                "FAILED", "CANCELED" -> { pending = null; if (lang == "en") "The payment did not go through." else "পেমেন্ট সম্পন্ন হয়নি।" }
                else -> if (lang == "en") "Waiting for the payment to finish…" else "পেমেন্ট শেষ হওয়ার অপেক্ষায়…"
            }
        }
        onPauseOrDispose { }
    }
    Hub(t("Premium", "প্রিমিয়াম"), emptyList()) {
        LoadView(bill) { d ->
            val e = d.obj["entitlement"]
            if (e.bool("premium") == true) {
                Card(color = c.accentSoft) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Ic(R.drawable.ic_crown, tint = c.accent); HGap(Ds.s3)
                        Column(Modifier.weight(1f)) {
                            Tx(t("Premium is on", "প্রিমিয়াম চালু আছে"), Theme.type.title)
                            e.str("until")?.let { Tx(t("Until ${day(it, lang)}", "${day(it, lang)} পর্যন্ত"), Theme.type.small, color = c.text2) }
                            when (e.str("source")) {
                                "FAMILY" -> Tx(t("Through your family plan", "পরিবারের প্ল্যান থেকে"), Theme.type.small, color = c.text2)
                                "ORG" -> Tx(t("Through your institution", "প্রতিষ্ঠান থেকে"), Theme.type.small, color = c.text2)
                            }
                        }
                    }
                }
                val subs = d.obj["subs"].objs.filter { it.str("status") in listOf("ACTIVE", "TRIAL") && it.str("provider") !in listOf("GOOGLE_PLAY", "APP_STORE") }
                subs.forEach { s ->
                    Gap(Ds.s2)
                    TextButton({ act { g.api.post("/billing/subs/${s.str("id")}/cancel"); bill.reload() } }) { Tx(t("Stop renewal reminders", "নবায়নের রিমাইন্ডার বন্ধ"), Theme.type.caption, color = c.danger) }
                }
            } else {
                Card(color = c.brand) {
                    Ic(R.drawable.ic_crown, tint = c.onBrand)
                    Gap(Ds.s2)
                    Tx(t("Get more from your day", "আপনার দিন থেকে আরও বেশি"), Theme.type.h2, color = c.onBrand)
                    Tx(t("Everything you use today stays free. Premium adds more.", "আজ যা ব্যবহার করছেন সব ফ্রি থাকবে। প্রিমিয়ামে বাড়তি পাবেন।"), Theme.type.small, color = c.onBrand.copy(alpha = .85f))
                }
            }
            val plans = d.obj["plans"].objs.filter { it["price"] is JsonObject }
            if (plans.isNotEmpty()) SectionTitle(t("Plans", "প্ল্যান"))
            val sel = picked ?: plans.firstOrNull()?.str("code")
            plans.forEach { p ->
                val on = p.str("code") == sel
                val price = p["price"]
                Card(Modifier.padding(bottom = Ds.s2), color = if (on) c.brandSoft else c.surface, onClick = { picked = p.str("code") }) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Box(Modifier.size(20.dp).clip(CircleShape).background(if (on) c.brand else c.track))
                        HGap(Ds.s3)
                        Column(Modifier.weight(1f)) {
                            Tx(p["title"].loc(lang), Theme.type.title)
                            Tx(money(price.int("amount") ?: 0, price.str("currency") ?: "BDT", lang) + " / " + period(p.str("period"), lang), Theme.type.small, color = c.text2)
                        }
                        if (p.bool("trial") == true) Box(Modifier.clip(CircleShape).background(c.mintSoft).padding(horizontal = 8.dp, vertical = 2.dp)) {
                            Tx(t("${p.int("trialDays")} days free", "${num(p.int("trialDays") ?: 0)} দিন ফ্রি"), Theme.type.caption, color = c.mint)
                        }
                    }
                    if (on) p["features"].arr.forEach { f ->
                        Row(Modifier.padding(top = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                            Ic(R.drawable.ic_check, tint = c.brand, size = 16.dp); HGap(8.dp); Tx(f.loc(lang), Theme.type.small)
                        }
                    }
                }
            }
            val plan = plans.firstOrNull { it.str("code") == sel }
            if (plan != null && e.bool("premium") != true) {
                Gap(Ds.s2)
                if (plan.bool("trial") == true) {
                    Btn(t("Start free trial", "ফ্রি ট্রায়াল শুরু"), { act { g.api.post("/billing/trial", body("plan" to sel)); g.session.refreshMe(); bill.reload() } }, busy = act.busy)
                    Gap(Ds.s2)
                }
                val methods = d.obj["methods"].objs.filter { m -> m["platforms"].arr.any { it.toString().contains("android") } && m.str("id") in GATEWAY_NAMES }
                if (methods.isEmpty()) Tx(t("Payment is not open in the app yet. It will be soon.", "অ্যাপে পেমেন্ট এখনো চালু হয়নি। শীঘ্রই হবে।"), Theme.type.small, color = c.text2)
                methods.forEach { m ->
                    val id = m.str("id")!!
                    Btn(t("Pay with ${GATEWAY_NAMES[id]}", "${GATEWAY_NAMES[id]} দিয়ে পেমেন্ট"), {
                        act {
                            val r = g.api.post("/billing/checkout", body("plan" to sel, "gateway" to id, "promo" to promo.trim().ifBlank { null }))
                            val url = r.str("url")
                            if (r.str("status") == "PAID") { g.session.refreshMe(); bill.reload() }
                            else if (url != null) { pending = r.str("paymentId"); ctx.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url))) }
                        }
                    }, kind = if (plan.bool("trial") == true) BtnKind.Secondary else BtnKind.Primary, busy = act.busy)
                    Gap(Ds.s2)
                }
            }
            if (d.bool("promoCodes") == true) {
                SectionTitle(t("Have a code?", "কোড আছে?"))
                Field(promo, { promo = it.uppercase() }, t("Promo code", "প্রোমো কোড"))
                Gap(Ds.s2)
                Btn(t("Use code", "কোড ব্যবহার"), {
                    act {
                        val r = g.api.post("/billing/promo", body("code" to promo.trim()))
                        note = if (lang == "en") "Added ${r.int("days")} days of Premium." else "${(r.int("days") ?: 0).toString().map { ch -> if (ch in '0'..'9') "০১২৩৪৫৬৭৮৯"[ch - '0'] else ch }.joinToString("")} দিনের প্রিমিয়াম যোগ হয়েছে।"
                        g.session.refreshMe(); bill.reload()
                    }
                }, kind = BtnKind.Secondary, enabled = promo.isNotBlank())
            }
            val pays = d.obj["payments"].objs
            if (pays.isNotEmpty()) {
                SectionTitle(t("Payments", "পেমেন্ট"))
                Group {
                    pays.take(6).forEach { p ->
                        ListRow(money(p.int("amount") ?: 0, p.str("currency") ?: "BDT", lang), day(p.str("createdAt"), lang) + " · " + (p.str("provider") ?: ""), R.drawable.ic_receipt, trailing = {
                            Tx(status(p.str("status"), lang), Theme.type.caption, color = if (p.str("status") == "PAID") c.mint else c.text2)
                        })
                    }
                }
            }
        }
        (note ?: act.error)?.let { Gap(Ds.s3); Tx(it, Theme.type.small, color = if (note != null) c.text2 else c.danger) }
    }
}

private fun money(n: Int, cur: String, lang: String) = if (lang == "en") "$cur $n" else (if (cur == "BDT") "৳" else "$cur ") + n.toString().map { if (it in '0'..'9') "০১২৩৪৫৬৭৮৯"[it - '0'] else it }.joinToString("")
private fun period(p: String?, lang: String) = when (p) { "YEAR" -> if (lang == "en") "year" else "বছর"; "WEEK" -> if (lang == "en") "week" else "সপ্তাহ"; else -> if (lang == "en") "month" else "মাস" }
private fun status(s: String?, lang: String) = when (s) {
    "PAID" -> if (lang == "en") "Paid" else "পরিশোধিত"; "PENDING" -> if (lang == "en") "Waiting" else "অপেক্ষায়"
    "FAILED" -> if (lang == "en") "Failed" else "ব্যর্থ"; else -> s ?: ""
}

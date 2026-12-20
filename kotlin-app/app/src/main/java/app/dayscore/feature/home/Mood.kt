package app.dayscore.feature.home

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.unit.dp
import app.dayscore.LocalGraph
import app.dayscore.core.net.body
import app.dayscore.core.net.get
import app.dayscore.core.net.int
import app.dayscore.core.net.objs
import app.dayscore.core.net.str
import app.dayscore.core.util.dayLetter
import app.dayscore.nav.LocalNav
import app.dayscore.ui.components.AppBar
import app.dayscore.ui.components.Btn
import app.dayscore.ui.components.Card
import app.dayscore.ui.components.Field
import app.dayscore.ui.components.Gap
import app.dayscore.ui.components.Tx
import app.dayscore.ui.components.rememberAction
import app.dayscore.ui.components.rememberGet
import app.dayscore.ui.theme.Ds
import app.dayscore.ui.theme.LocalLang
import app.dayscore.ui.theme.Theme
import app.dayscore.ui.theme.t
import java.time.LocalDate

/** Mood check-in with a short note, and the last two weeks at a glance. */
@Composable
fun MoodScreen() {
    val g = LocalGraph.current
    val nav = LocalNav.current
    val lang = LocalLang.current
    val c = Theme.c
    val female = g.session.current?.get("profile")?.get("settings").str("gender")?.uppercase() == "FEMALE"
    val history = rememberGet("/r/moods")
    var pick by rememberSaveable { mutableStateOf<Int?>(null) }
    var note by rememberSaveable { mutableStateOf("") }
    val act = rememberAction()
    Column(Modifier.fillMaxSize().background(c.page).imePadding()) {
        AppBar(t("Mood", "মন"), onBack = { nav.popBackStack() })
        Column(Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(horizontal = Ds.s4)) {
            Tx(t("How are you feeling?", "এখন মন কেমন?"), Theme.type.h1)
            Gap(Ds.s4)
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                MOODS.forEach { m ->
                    val on = pick == m.v
                    Column(
                        Modifier.weight(1f).clip(RoundedCornerShape(40.dp)).background(if (on) c.brand else c.surface).clickable(role = Role.RadioButton) { pick = m.v }.padding(vertical = 10.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                    ) {
                        Image(painterResource(if (female) m.f else m.m), null, Modifier.size(56.dp, 76.dp))
                        Tx(t(m.en, m.bn), Theme.type.caption, color = if (on) c.onBrand else c.text)
                    }
                }
            }
            Gap(Ds.s4)
            Field(note, { note = it }, t("Want to say why? (optional)", "কেন, বলতে চান? (ঐচ্ছিক)"), ime = ImeAction.Done)
            act.error?.let { Gap(8.dp); Tx(it, Theme.type.small, color = c.danger) }
            val recent = history.data.objs.sortedByDescending { it.str("date") }.distinctBy { it.str("date") }.take(14).reversed()
            if (recent.isNotEmpty()) {
                Gap(Ds.s5)
                Tx(t("Last two weeks", "গত দুই সপ্তাহ"), Theme.type.title)
                Gap(Ds.s3)
                Card {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                        recent.forEach { r ->
                            val v = r.int("mood") ?: 3
                            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                                Box(Modifier.size(14.dp, 12.dp + (v * 8).dp).clip(RoundedCornerShape(7.dp)).background(if (v >= 4) c.brand else if (v == 3) c.brandSoft else c.accent))
                                Gap(4.dp)
                                Tx(dayLetter(r.str("date")?.take(10) ?: "", lang), Theme.type.caption, color = c.text3)
                            }
                        }
                    }
                }
            }
            Gap(Ds.s6)
        }
        Box(Modifier.padding(Ds.s4)) {
            Btn(t("Save", "সেভ করুন"), {
                val v = pick ?: return@Btn
                act { g.api.sendOrQueue("POST", "/r/moods", body("date" to LocalDate.now().toString(), "mood" to v, "note" to note.ifBlank { null })); nav.popBackStack() }
            }, busy = act.busy, enabled = pick != null)
        }
    }
}

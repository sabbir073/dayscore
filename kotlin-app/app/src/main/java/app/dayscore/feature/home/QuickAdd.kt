package app.dayscore.feature.home

import androidx.annotation.DrawableRes
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import app.dayscore.LocalGraph
import app.dayscore.R
import app.dayscore.core.net.body
import app.dayscore.core.net.int
import app.dayscore.ui.components.Btn
import app.dayscore.ui.components.Field
import app.dayscore.ui.components.Gap
import app.dayscore.ui.components.Ic
import app.dayscore.ui.components.Tx
import app.dayscore.ui.components.rememberAction
import app.dayscore.ui.theme.Ds
import app.dayscore.ui.theme.Theme
import app.dayscore.ui.theme.t
import java.time.LocalDate

private enum class Quick { Menu, Task, Expense, Note }

/** Figma K1.03: one + for everything you note during the day. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun QuickAddSheet(onClose: () -> Unit, onSaved: () -> Unit, openMood: () -> Unit) {
    val state = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    var step by rememberSaveable { mutableStateOf(Quick.Menu) }
    ModalBottomSheet(onDismissRequest = onClose, sheetState = state, containerColor = Theme.c.page) {
        Column(Modifier.fillMaxWidth().padding(horizontal = Ds.s4).padding(bottom = Ds.s6).navigationBarsPadding()) {
            when (step) {
                Quick.Menu -> Menu(pick = { step = it }, water = { onSaved(); onClose() }, mood = { onClose(); openMood() })
                Quick.Task -> TaskQuick(onDone = { onSaved(); onClose() })
                Quick.Expense -> ExpenseQuick(onDone = { onSaved(); onClose() })
                Quick.Note -> NoteQuick(onDone = { onSaved(); onClose() })
            }
        }
    }
}

@Composable
private fun Menu(pick: (Quick) -> Unit, water: () -> Unit, mood: () -> Unit) {
    val g = LocalGraph.current
    val act = rememberAction()
    val c = Theme.c
    Tx(t("Add", "যোগ করুন"), Theme.type.h2)
    Gap(Ds.s4)
    val items = listOf(
        Triple(R.drawable.ic_list_checks, t("Task", "কাজ"), c.brandSoft) to { pick(Quick.Task) },
        Triple(R.drawable.ic_wallet, t("Expense", "খরচ"), c.accentSoft) to { pick(Quick.Expense) },
        Triple(R.drawable.ic_droplet, t("A glass of water", "এক গ্লাস পানি"), c.mintSoft) to {
            act { val now = g.api.get("/water").int("glasses") ?: 0; g.api.sendOrQueue("PUT", "/water", body("glasses" to now + 1)); water() }
        },
        Triple(R.drawable.ic_smile, t("Mood", "মন"), c.brandSoft) to mood,
        Triple(R.drawable.ic_notebook_pen, t("Note", "নোট"), c.surface2) to { pick(Quick.Note) },
    )
    items.chunked(3).forEach { row ->
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            row.forEach { (v, go) -> QuickTile(v.first, v.second, v.third, Modifier.weight(1f), go) }
            repeat(3 - row.size) { Box(Modifier.weight(1f)) }
        }
        Gap(10.dp)
    }
    act.error?.let { Tx(it, Theme.type.small, color = c.danger) }
}

@Composable
private fun QuickTile(@DrawableRes icon: Int, label: String, bg: Color, modifier: Modifier, onClick: () -> Unit) =
    Column(modifier.clip(RoundedCornerShape(Ds.rLg)).background(Theme.c.surface).clickable(role = Role.Button, onClick = onClick).padding(vertical = 16.dp), horizontalAlignment = Alignment.CenterHorizontally) {
        Box(Modifier.size(48.dp).clip(RoundedCornerShape(Ds.rMd)).background(bg), contentAlignment = Alignment.Center) { Ic(icon) }
        Gap(8.dp)
        Tx(label, Theme.type.caption, maxLines = 1)
    }

@Composable
private fun TaskQuick(onDone: () -> Unit) {
    val g = LocalGraph.current
    var title by rememberSaveable { mutableStateOf("") }
    var daily by rememberSaveable { mutableStateOf(true) }
    var time by rememberSaveable { mutableStateOf<String?>(null) }
    var picking by rememberSaveable { mutableStateOf(false) }
    val lang = app.dayscore.ui.theme.LocalLang.current
    val act = rememberAction()
    val save = { if (title.isNotBlank()) act { g.api.post("/tasks", body("title" to title.trim(), "rrule" to if (daily) "FREQ=DAILY" else "FREQ=ONCE", "time" to time)); onDone() } }
    Tx(t("New task", "নতুন কাজ"), Theme.type.h2); Gap(Ds.s4)
    Field(title, { title = it }, t("What will you do?", "কী করবেন?"), ime = ImeAction.Done, onDone = save)
    Gap(Ds.s3)
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        app.dayscore.ui.components.Chip(t("Every day", "প্রতিদিন"), daily, { daily = true })
        app.dayscore.ui.components.Chip(t("Only today", "শুধু আজ"), !daily, { daily = false })
    }
    Gap(Ds.s2)
    app.dayscore.ui.components.Chip(time?.let { t("Remind me at ", "মনে করাব: ") + app.dayscore.core.util.clock(it, lang) } ?: t("Set a reminder time", "মনে করানোর সময় দিন"), time != null, { picking = true })
    if (picking) app.dayscore.ui.components.TimePick(time, { time = it }) { picking = false }
    act.error?.let { Gap(8.dp); Tx(it, Theme.type.small, color = Theme.c.danger) }
    Gap(Ds.s4); Btn(t("Add task", "কাজ যোগ করুন"), save, busy = act.busy, enabled = title.isNotBlank())
}

@Composable
private fun ExpenseQuick(onDone: () -> Unit) {
    val g = LocalGraph.current
    var amount by rememberSaveable { mutableStateOf("") }
    var note by rememberSaveable { mutableStateOf("") }
    val act = rememberAction()
    val n = amount.map { if (it in '০'..'৯') '0' + (it - '০') else it }.joinToString("").toDoubleOrNull()
    val save = { if (n != null && n > 0) act { g.api.sendOrQueue("POST", "/r/transactions", body("type" to "EXPENSE", "amount" to n, "note" to note.ifBlank { null }, "date" to LocalDate.now().toString())); onDone() } }
    Tx(t("New expense", "নতুন খরচ"), Theme.type.h2); Gap(Ds.s4)
    Field(amount, { amount = it }, t("Amount (৳)", "টাকার পরিমাণ (৳)"), type = KeyboardType.Decimal, prefix = "৳")
    Gap(Ds.s3)
    Field(note, { note = it }, t("What for? (optional)", "কিসের জন্য? (ঐচ্ছিক)"), ime = ImeAction.Done, onDone = save)
    act.error?.let { Gap(8.dp); Tx(it, Theme.type.small, color = Theme.c.danger) }
    Gap(Ds.s4); Btn(t("Save expense", "খরচ সেভ করুন"), save, busy = act.busy, enabled = n != null && n > 0)
}

@Composable
private fun NoteQuick(onDone: () -> Unit) {
    val g = LocalGraph.current
    var text by rememberSaveable { mutableStateOf("") }
    val act = rememberAction()
    val save = { if (text.isNotBlank()) act { g.api.sendOrQueue("POST", "/r/notes", body("title" to text.trim().take(80), "body" to text.trim())); onDone() } }
    Tx(t("New note", "নতুন নোট"), Theme.type.h2); Gap(Ds.s4)
    Field(text, { text = it }, t("Write something", "কিছু লিখুন"), ime = ImeAction.Done, onDone = save)
    act.error?.let { Gap(8.dp); Tx(it, Theme.type.small, color = Theme.c.danger) }
    Gap(Ds.s4); Btn(t("Save note", "নোট সেভ করুন"), save, busy = act.busy, enabled = text.isNotBlank())
}

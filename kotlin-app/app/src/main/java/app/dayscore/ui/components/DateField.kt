package app.dayscore.ui.components

import androidx.compose.foundation.layout.Column
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import app.dayscore.core.util.digits
import app.dayscore.core.util.longDate
import app.dayscore.ui.theme.LocalLang
import app.dayscore.ui.theme.Theme
import app.dayscore.ui.theme.t
import java.time.LocalDate

/** A label with the date in words; a tap opens the calendar. [value] is "2027-01-04"; [year] adds the year, for birth dates. */
@Composable
fun DateField(value: String, onChange: (String) -> Unit, label: String, modifier: Modifier = Modifier, year: Boolean = false) {
    var open by rememberSaveable { mutableStateOf(false) }
    val day = runCatching { LocalDate.parse(value.take(10)) }.getOrNull()
    Column(modifier) {
        Tx(label, Theme.type.caption, color = Theme.c.text2); Gap(6.dp)
        Chip(if (day == null) t("Pick a date", "তারিখ দিন") else longDate(day.toString(), LocalLang.current) + if (year) " " + digits(day.year.toString(), LocalLang.current) else "", day != null, { open = true })
    }
    if (open) DatePick(value, onChange) { open = false }
}

package app.dayscore.ui.components

import android.content.res.Configuration
import android.view.ContextThemeWrapper
import androidx.compose.material3.DatePicker
import androidx.compose.material3.DatePickerDialog
import androidx.compose.material3.DatePickerState
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.remember
import androidx.compose.foundation.layout.padding
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalContext
import app.dayscore.ui.theme.LocalLang
import app.dayscore.ui.theme.Theme
import app.dayscore.ui.theme.t
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneOffset
import java.util.Locale

/** Android's own words (month names, "AM", "Select date") in the app's language, whatever the phone is set to. */
@Composable
fun AppLocale(content: @Composable () -> Unit) {
    val lang = LocalLang.current
    val ctx = LocalContext.current
    val now = LocalConfiguration.current
    val conf = remember(lang, now) { Configuration(now).apply { setLocale(Locale(if (lang == "en") "en" else "bn", "BD")) } }
    val own = remember(ctx, conf) { ContextThemeWrapper(ctx, 0).apply { applyOverrideConfiguration(conf) } }
    CompositionLocalProvider(LocalContext provides own, LocalConfiguration provides conf, content = content)
}

/** Lets go of the text field behind a picker, so the keyboard does not jump back over the Save button. */
@Composable
fun LeaveField() {
    val focus = androidx.compose.ui.platform.LocalFocusManager.current
    androidx.compose.runtime.LaunchedEffect(Unit) { focus.clearFocus() }
}

/** The calendar dialog. [value] and the answer are "2027-01-04". */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun DatePick(value: String?, onPick: (String) -> Unit, onClose: () -> Unit) {
    LeaveField()
    val lang = LocalLang.current
    val st = remember {
        val day = value?.let { runCatching { LocalDate.parse(it.take(10)) }.getOrNull() } ?: LocalDate.now()
        DatePickerState(Locale(if (lang == "en") "en" else "bn", "BD"), day.atStartOfDay().toInstant(ZoneOffset.UTC).toEpochMilli())
    }
    DatePickerDialog(onDismissRequest = onClose, confirmButton = {
        TextButton({ st.selectedDateMillis?.let { onPick(Instant.ofEpochMilli(it).atZone(ZoneOffset.UTC).toLocalDate().toString()) }; onClose() }) { Tx(t("OK", "ঠিক আছে"), Theme.type.button, color = Theme.c.brand) }
    }, dismissButton = { TextButton(onClose) { Tx(t("Cancel", "বাদ"), Theme.type.button, color = Theme.c.text2) } }) { AppLocale {
        DatePicker(st, headline = {
            val day = st.selectedDateMillis?.let { Instant.ofEpochMilli(it).atZone(ZoneOffset.UTC).toLocalDate() }
            if (day != null) Tx(app.dayscore.core.util.longDate(day.toString(), lang) + " " + app.dayscore.core.util.digits(day.year.toString(), lang), Theme.type.h2, Modifier.padding(start = 24.dp, end = 12.dp, bottom = 12.dp))
        })
    } }
}

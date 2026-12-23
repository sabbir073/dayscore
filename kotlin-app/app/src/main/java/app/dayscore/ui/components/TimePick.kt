package app.dayscore.ui.components

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.TimePicker
import androidx.compose.material3.TimePickerDefaults
import androidx.compose.material3.rememberTimePickerState
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import app.dayscore.ui.theme.Ds
import app.dayscore.ui.theme.Theme
import app.dayscore.ui.theme.t

/** A clock dialog in the app's colours. [hm] and the answer are "HH:mm". */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun TimePick(hm: String?, onPick: (String) -> Unit, onClose: () -> Unit) {
    LeaveField()
    val c = Theme.c
    // Nothing picked yet: start at the coming full hour, the nearest useful time.
    val init = (hm ?: "%02d:00".format((java.time.LocalTime.now().hour + 1) % 24)).split(":")
    val st = rememberTimePickerState(init.getOrNull(0)?.toIntOrNull() ?: 7, init.getOrNull(1)?.toIntOrNull() ?: 0, is24Hour = false)
    Dialog(onDismissRequest = onClose) {
        Card(radius = Ds.rXl, padding = PaddingValues(Ds.s5)) {
            Tx(t("Pick a time", "সময় বেছে নিন"), Theme.type.h2); Gap(Ds.s4)
            AppLocale { TimePicker(st, colors = TimePickerDefaults.colors(
                selectorColor = c.brand, clockDialSelectedContentColor = c.onBrand, clockDialColor = c.surface2,
                timeSelectorSelectedContainerColor = c.brandSoft, timeSelectorSelectedContentColor = c.brand,
                periodSelectorSelectedContainerColor = c.brandSoft, periodSelectorSelectedContentColor = c.brand,
            )) }
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Btn(t("Cancel", "বাদ"), onClose, Modifier.weight(1f), kind = BtnKind.Secondary)
                Btn(t("OK", "ঠিক আছে"), { onPick("%02d:%02d".format(st.hour, st.minute)); onClose() }, Modifier.weight(1f))
            }
        }
    }
}

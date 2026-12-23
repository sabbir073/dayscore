package app.dayscore.ui.components

import androidx.annotation.DrawableRes
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.dp
import app.dayscore.R
import app.dayscore.core.util.latinDigits
import app.dayscore.ui.theme.Ds
import app.dayscore.ui.theme.Theme
import app.dayscore.ui.theme.t

/** A labelled text box. [onBrand] gives the white-on-purple look of the sign-in pages. More than one of [lines] makes room for longer text, where Enter starts a new line. */
@Composable
fun Field(
    value: String, onChange: (String) -> Unit, label: String, modifier: Modifier = Modifier,
    placeholder: String = "", type: KeyboardType = KeyboardType.Text, password: Boolean = false,
    ime: ImeAction = ImeAction.Next, onDone: () -> Unit = {}, onBrand: Boolean = false, error: String? = null,
    @DrawableRes leading: Int? = null, prefix: String? = null, lines: Int = 1,
) {
    val c = Theme.c
    var show by rememberSaveable { mutableStateOf(false) }
    val fg = if (onBrand) Color.White else c.text
    val hint = if (onBrand) Color.White.copy(alpha = .6f) else c.text3
    val shape = RoundedCornerShape(Ds.rLg)
    val numeric = type == KeyboardType.Number || type == KeyboardType.Decimal || type == KeyboardType.Phone || type == KeyboardType.NumberPassword
    Column(modifier.fillMaxWidth()) {
        if (!onBrand) { Tx(label, Theme.type.caption, color = c.text2); Gap(6.dp) }
        Row(
            Modifier.fillMaxWidth().heightIn(min = 56.dp).clip(shape)
                .background(if (onBrand) Color.White.copy(alpha = .14f) else c.surface)
                .border(1.5.dp, when { error != null -> c.danger; onBrand -> Color.White.copy(alpha = .28f); else -> c.border }, shape)
                .padding(horizontal = Ds.s4),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            if (leading != null) { Ic(leading, tint = hint, size = 20.dp); HGap(Ds.s3) }
            if (prefix != null) { Tx(prefix, Theme.type.title, color = fg); HGap(Ds.s3) }
            BasicTextField(
                value, { v -> onChange(if (numeric) latinDigits(v) else v) }, Modifier.weight(1f).padding(vertical = 16.dp).semantics { contentDescription = label },
                textStyle = Theme.type.body.copy(color = fg), singleLine = lines == 1, minLines = lines, cursorBrush = SolidColor(if (onBrand) Color.White else c.brand),
                keyboardOptions = KeyboardOptions(hintLocales = if (password || type == KeyboardType.Email) androidx.compose.ui.text.intl.LocaleList("en") else null, keyboardType = if (password) KeyboardType.Password else type, imeAction = if (lines > 1) ImeAction.Default else ime),
                keyboardActions = KeyboardActions(onDone = { onDone() }, onGo = { onDone() }),
                visualTransformation = if (password && !show) PasswordVisualTransformation() else VisualTransformation.None,
                decorationBox = { inner -> if (value.isEmpty()) Tx(placeholder.ifEmpty { if (onBrand) label else "" }, Theme.type.body, color = hint); inner() },
            )
            if (password) IconBtn(if (show) R.drawable.ic_eye_off else R.drawable.ic_eye, { show = !show }, label = if (show) t("Hide password", "পাসওয়ার্ড লুকান") else t("Show password", "পাসওয়ার্ড দেখুন"), tint = hint)
        }
        if (error != null) { Gap(4.dp); Tx(error, Theme.type.caption, color = if (onBrand) Color(0xFFFFD2D2) else c.danger) }
    }
}

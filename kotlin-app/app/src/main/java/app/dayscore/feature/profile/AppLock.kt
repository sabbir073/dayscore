package app.dayscore.feature.profile

import android.view.HapticFeedbackConstants
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.systemBarsPadding
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import app.dayscore.R
import app.dayscore.ui.components.Gap
import app.dayscore.ui.components.Ic
import app.dayscore.ui.components.Tx
import app.dayscore.ui.theme.Ds
import app.dayscore.ui.theme.Theme
import app.dayscore.ui.theme.num
import app.dayscore.ui.theme.t
import java.security.MessageDigest

fun pinHash(pin: String): String =
    MessageDigest.getInstance("SHA-256").digest("dayscore:$pin".toByteArray()).joinToString("") { "%02x".format(it) }

/**
 * Four dots and a number pad. [onDone] gets the four digits and answers whether they were right;
 * a wrong PIN shakes the dots empty again.
 */
@Composable
fun PinPad(title: String, sub: String? = null, onCancel: (() -> Unit)? = null, onForgot: (() -> Unit)? = null, onDone: (String) -> Boolean) {
    val c = Theme.c
    val view = LocalView.current
    var pin by remember(title) { mutableStateOf("") }
    var wrong by remember(title) { mutableStateOf(false) }
    fun press(d: String) {
        view.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP)
        if (pin.length >= 4) return
        pin += d; wrong = false
        if (pin.length == 4) { val ok = onDone(pin); if (!ok) { wrong = true; pin = "" } }
    }
    Column(
        Modifier.fillMaxSize().background(c.page).systemBarsPadding()
            .clickable(remember { MutableInteractionSource() }, indication = null) {}.padding(Ds.s6),
        horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center,
    ) {
        Box(Modifier.size(64.dp).clip(CircleShape).background(c.brandSoft), contentAlignment = Alignment.Center) { Ic(R.drawable.ic_lock, tint = c.brand, size = 28.dp) }
        Gap(Ds.s4)
        Tx(title, Theme.type.h2, align = TextAlign.Center)
        Tx(if (wrong) t("That PIN is not right. Try again.", "পিনটি ঠিক হয়নি। আবার চেষ্টা করুন।") else sub ?: "", Theme.type.small, color = if (wrong) c.danger else c.text2, align = TextAlign.Center)
        Gap(Ds.s5)
        Row(horizontalArrangement = Arrangement.spacedBy(16.dp)) {
            repeat(4) { i -> Box(Modifier.size(16.dp).clip(CircleShape).background(if (i < pin.length) c.brand else c.track)) }
        }
        Gap(Ds.s6)
        listOf(listOf("1", "2", "3"), listOf("4", "5", "6"), listOf("7", "8", "9"), listOf("x", "0", "<")).forEach { row ->
            Row(horizontalArrangement = Arrangement.spacedBy(20.dp)) {
                row.forEach { k ->
                    Box(
                        Modifier.padding(vertical = 8.dp).size(72.dp).clip(CircleShape)
                            .background(if (k == "x" || k == "<") c.page else c.surface)
                            .clickable(enabled = k != "x" || onCancel != null, role = Role.Button) {
                                when (k) { "<" -> pin = pin.dropLast(1); "x" -> onCancel?.invoke(); else -> press(k) }
                            },
                        contentAlignment = Alignment.Center,
                    ) {
                        when (k) {
                            "<" -> Ic(R.drawable.ic_arrow_left, tint = c.text2, label = t("Delete", "মুছুন"))
                            "x" -> if (onCancel != null) Tx(t("Cancel", "বাদ"), Theme.type.caption, color = c.text2)
                            else -> Tx(num(k), Theme.type.h2)
                        }
                    }
                }
            }
        }
        if (onForgot != null) {
            Gap(Ds.s4)
            Tx(t("Forgot the PIN?", "পিন ভুলে গেছেন?"), Theme.type.small, Modifier.clip(CircleShape).clickable(role = Role.Button, onClick = onForgot).padding(Ds.s3), color = c.brand)
        }
    }
}

/** Shown over the app when it opens with the lock on. */
@Composable
fun LockScreen(hash: String, onForgot: () -> Unit, onOpen: () -> Unit) {
    var ask by remember { mutableStateOf(false) }
    PinPad(t("Enter your PIN", "পিন দিন"), t("DayScore is locked on this phone.", "এই ফোনে DayScore লক করা আছে।"), onForgot = { ask = true }) { p ->
        (pinHash(p) == hash).also { if (it) onOpen() }
    }
    if (ask) Confirm(
        t("Sign in again?", "আবার সাইন ইন করবেন?"),
        t("You will be logged out and the PIN removed. Your data is safe in your account.", "আপনি লগ আউট হবেন, পিনও মুছে যাবে। আপনার সব তথ্য অ্যাকাউন্টে নিরাপদ থাকবে।"),
        t("Log out", "লগ আউট"), onNo = { ask = false },
    ) { ask = false; onForgot() }
}

/** Choose a PIN, then type it again. */
@Composable
fun SetPin(onCancel: () -> Unit, onSet: (String) -> Unit) {
    var first by remember { mutableStateOf<String?>(null) }
    var mismatch by remember { mutableStateOf(false) }
    val f = first
    if (f == null) PinPad(t("Choose a 4-digit PIN", "৪ সংখ্যার পিন বাছুন"), if (mismatch) t("The two PINs were different. Choose again.", "দুবার দুই রকম পিন হয়েছে। আবার বাছুন।") else t("You will type it when the app opens.", "অ্যাপ খুলতে এটি লাগবে।"), onCancel) { first = it; true }
    else PinPad(t("Enter the PIN again", "পিনটি আবার দিন"), null, onCancel) { p -> (p == f).also { if (it) onSet(pinHash(p)) else { first = null; mismatch = true } } }
}

package app.dayscore.feature.auth

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import app.dayscore.LocalGraph
import app.dayscore.R
import app.dayscore.ui.components.Btn
import app.dayscore.ui.components.BtnKind
import app.dayscore.ui.components.Field
import app.dayscore.ui.components.Gap
import app.dayscore.ui.components.Tx
import app.dayscore.ui.components.rememberAction
import app.dayscore.ui.theme.Theme
import app.dayscore.ui.theme.t

private val White = Color.White

@Composable
private fun LinkText(text: String, onClick: () -> Unit, modifier: Modifier = Modifier) =
    Box(modifier.fillMaxWidth().clip(CircleShape).clickable(role = Role.Button, onClick = onClick).padding(12.dp), contentAlignment = Alignment.Center) {
        Tx(text, Theme.type.button, color = White, align = TextAlign.Center)
    }

@Composable
private fun ErrorBox(error: String?) {
    if (error == null) return
    Gap(12.dp)
    Box(Modifier.fillMaxWidth().clip(androidx.compose.foundation.shape.RoundedCornerShape(14.dp)).padding(0.dp)) {
        Tx(error, Theme.type.small.copy(fontWeight = FontWeight.Medium), Modifier.fillMaxWidth(), color = Color(0xFFFFE1E1), align = TextAlign.Center)
    }
}

@Composable
fun LangToggle() {
    val prefs = LocalGraph.current.prefs
    val lang by prefs.lang.collectAsState()
    Row(horizontalArrangement = Arrangement.spacedBy(2.dp)) {
        listOf("bn" to "বাংলা", "en" to "EN").forEach { (code, label) ->
            Box(Modifier.clip(CircleShape).clickable { prefs.setLang(code) }.padding(horizontal = 8.dp, vertical = 10.dp)) {
                Tx(label, if (lang == code) Theme.type.caption.copy(fontWeight = FontWeight.SemiBold) else Theme.type.caption, color = if (lang == code) White else White.copy(alpha = .7f))
            }
        }
    }
}

/** Figma 02: first page for someone without an account. */
@Composable
fun WelcomeScreen(expired: Boolean, onStart: () -> Unit, onSignIn: () -> Unit) {
    BrandPage(dots = 3, dot = 0, top = { LangToggle() }, bottom = {
        Btn(t("Get started", "শুরু করুন"), onStart, kind = BtnKind.OnBrand)
        Gap(4.dp)
        LinkText(t("I already have an account", "আমার অ্যাকাউন্ট আছে"), onSignIn)
    }) {
        Gap(24.dp)
        Character(modifier = Modifier.align(Alignment.CenterHorizontally), size = 220.dp)
        Gap(16.dp)
        BrandTitle(
            t("A companion for every day", "প্রতিদিনের একজন সঙ্গী"),
            t("Health, work, money and family: the whole day in one place, with one score at the end. No pressure, just by your side.",
                "স্বাস্থ্য, কাজ, টাকা আর পরিবার — দিনের সব কাজ এক জায়গায়, দিন শেষে একটি স্কোর। ধমক নয়, পাশে থাকা।"),
        )
        if (expired) { Gap(12.dp); Tx(t("You were signed out. Please sign in again.", "আপনি সাইন আউট হয়ে গেছেন। আবার সাইন ইন করুন।"), Theme.type.small, Modifier.fillMaxWidth(), color = White, align = TextAlign.Center) }
    }
}

/** What is wrong with a typed email, or null. Bangla phonetic keyboards turn an address into Bangla letters, so that gets its own words. */
@Composable
internal fun emailCheck(): (String) -> String? {
    val letters = t("Type your email in English letters.", "ইমেইলটি ইংরেজি অক্ষরে লিখুন। কিবোর্ড ইংরেজিতে বদলে নিন।")
    val shape = t("Enter a full email, like name@gmail.com.", "পুরো ইমেইল লিখুন, যেমন name@gmail.com।")
    return { e -> when { e.any { it.code > 127 } -> letters; !EMAIL.matches(e.trim()) -> shape; else -> null } }
}

/** A hidden password in Bangla letters could not be typed again on another keyboard. */
@Composable
private fun banglaPassword() = t("Your password has Bangla letters in it. Switch the keyboard to English and type it again.", "পাসওয়ার্ডে বাংলা অক্ষর ঢুকে গেছে। কিবোর্ড ইংরেজিতে বদলে আবার লিখুন।")

private val EMAIL = Regex("[^\\s@]+@[^\\s@]+\\.[^\\s@]{2,}")

/** Email + password sign-in, with the phone code as the other way in. */
@Composable
fun SignInScreen(onBack: () -> Unit, onSignUp: () -> Unit, onForgot: () -> Unit, onPhone: (() -> Unit)?) {
    val session = LocalGraph.current.session
    var email by rememberSaveable { mutableStateOf("") }
    var pass by rememberSaveable { mutableStateOf("") }
    val act = rememberAction()
    val missing = t("Enter your email and password.", "ইমেইল আর পাসওয়ার্ড লিখুন।")
    val check = emailCheck()
    val bangla = banglaPassword()
    val go = {
        val bad = check(email)
        when {
            email.isBlank() || pass.isBlank() -> act.error = missing
            bad != null -> act.error = bad
            // Not refused up front: someone may really have set such a password before.
            else -> act {
                try { session.signIn(email, pass) }
                catch (e: app.dayscore.core.net.ApiError) { throw if (!e.offline && (e.status ?: 0) in 400..499 && pass.any { it.code > 127 }) app.dayscore.core.net.ApiError(bangla, e.status) else e }
            }
        }
    }
    BrandPage(onBack = onBack, dots = 3, dot = 1) {
        Character(R.drawable.char_general_f_wave, 150.dp, Modifier.align(Alignment.CenterHorizontally))
        Gap(12.dp)
        BrandTitle(t("Welcome back", "আবার স্বাগতম"), t("Sign in to pick up where you left off.", "যেখানে থেমেছিলেন সেখান থেকে শুরু করতে সাইন ইন করুন।"))
        Gap(24.dp)
        Field(email, { email = it }, t("Email", "ইমেইল"), type = KeyboardType.Email, onBrand = true, leading = R.drawable.ic_mail)
        Gap(12.dp)
        Field(pass, { pass = it }, t("Password", "পাসওয়ার্ড"), password = true, ime = ImeAction.Go, onDone = go, onBrand = true, leading = R.drawable.ic_lock)
        Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.CenterEnd) {
            Box(Modifier.clip(CircleShape).clickable(onClick = onForgot).padding(12.dp)) { Tx(t("Forgot password?", "পাসওয়ার্ড ভুলে গেছেন?"), Theme.type.caption, color = White) }
        }
        ErrorBox(act.error)
        Gap(12.dp)
        Btn(t("Sign in", "সাইন ইন"), go, kind = BtnKind.OnBrand, busy = act.busy)
        if (onPhone != null) { Gap(12.dp); Btn(t("Use a phone code", "ফোন কোড দিয়ে ঢুকুন"), onPhone, kind = BtnKind.OnBrandSoft, icon = R.drawable.ic_smartphone) }
        LinkText(t("New here? Create an account", "নতুন? অ্যাকাউন্ট খুলুন"), onSignUp)
    }
}

@Composable
fun SignUpScreen(onBack: () -> Unit, onSignIn: () -> Unit, onPhone: (() -> Unit)?) {
    val session = LocalGraph.current.session
    var name by rememberSaveable { mutableStateOf("") }
    var email by rememberSaveable { mutableStateOf("") }
    var pass by rememberSaveable { mutableStateOf("") }
    val act = rememberAction()
    val tooShort = t("Use at least 8 characters for the password.", "পাসওয়ার্ডে কমপক্ষে ৮টি অক্ষর দিন।")
    val bangla = banglaPassword()
    val missing = t("Fill in your name, email and password.", "নাম, ইমেইল আর পাসওয়ার্ড লিখুন।")
    val check = emailCheck()
    val go = {
        val bad = check(email)
        when {
            name.isBlank() || email.isBlank() || pass.isBlank() -> act.error = missing
            bad != null -> act.error = bad
            pass.length < 8 -> act.error = tooShort
            pass.any { it.code > 127 } -> act.error = bangla
            else -> act { session.signUp(name, email, pass) }
        }
    }
    BrandPage(onBack = onBack, dots = 3, dot = 1) {
        Character(R.drawable.char_general_m_joy, 140.dp, Modifier.align(Alignment.CenterHorizontally))
        Gap(12.dp)
        BrandTitle(t("Create your account", "আপনার অ্যাকাউন্ট খুলুন"), t("It takes a minute. Your data stays yours.", "এক মিনিট লাগবে। আপনার তথ্য আপনারই থাকবে।"))
        Gap(24.dp)
        Field(name, { name = it }, t("Your name", "আপনার নাম"), onBrand = true, leading = R.drawable.ic_user)
        Gap(12.dp)
        Field(email, { email = it }, t("Email", "ইমেইল"), type = KeyboardType.Email, onBrand = true, leading = R.drawable.ic_mail)
        Gap(12.dp)
        Field(pass, { pass = it }, t("Password (8 or more)", "পাসওয়ার্ড (৮ বা বেশি অক্ষর)"), password = true, ime = ImeAction.Go, onDone = go, onBrand = true, leading = R.drawable.ic_lock)
        ErrorBox(act.error)
        Gap(20.dp)
        Btn(t("Create account", "অ্যাকাউন্ট খুলুন"), go, kind = BtnKind.OnBrand, busy = act.busy)
        if (onPhone != null) { Gap(12.dp); Btn(t("Use a phone code instead", "ফোন কোড দিয়ে খুলুন"), onPhone, kind = BtnKind.OnBrandSoft, icon = R.drawable.ic_smartphone) }
        LinkText(t("I already have an account", "আমার অ্যাকাউন্ট আছে"), onSignIn)
        Tx(t("By continuing you agree to the Terms and Privacy Policy.", "চালিয়ে গেলে আপনি শর্তাবলি ও গোপনীয়তা নীতিতে সম্মত হচ্ছেন।"), Theme.type.caption, Modifier.fillMaxWidth(), color = White.copy(alpha = .8f), align = TextAlign.Center)
    }
}

/** Figma 03: phone number. Bangladesh numbers are written without the +880. */
@Composable
fun PhoneScreen(onBack: () -> Unit, onCode: (phone: String, devCode: String?) -> Unit) {
    val session = LocalGraph.current.session
    var phone by rememberSaveable { mutableStateOf("") }
    val act = rememberAction()
    val bad = t("Enter an 11-digit mobile number, like 01712 345 678.", "১১ সংখ্যার মোবাইল নম্বর লিখুন, যেমন ০১৭১২ ৩৪৫ ৬৭৮।")
    val go = {
        val digits = phone.filter { it.isDigit() }.let { d -> d.map { c -> if (c in '০'..'৯') '0' + (c - '০') else c }.joinToString("") }.removePrefix("880").removePrefix("88")
        val local = if (digits.startsWith("0")) digits else "0$digits"
        if (local.length != 11) act.error = bad else act { val full = "+88$local"; onCode(full, session.phoneStart(full)) }
    }
    BrandPage(onBack = onBack, dots = 3, dot = 1) {
        Character(size = 170.dp, modifier = Modifier.align(Alignment.CenterHorizontally))
        Gap(12.dp)
        BrandTitle(t("Your phone number", "আপনার ফোন নম্বর"), t("We'll send a short code to check it.", "নম্বরটি যাচাই করতে একটি ছোট কোড পাঠাব।"))
        Gap(24.dp)
        Field(phone, { phone = it }, t("Phone number", "ফোন নম্বর"), placeholder = "01712 345 678", type = KeyboardType.Phone, ime = ImeAction.Go, onDone = go, onBrand = true, prefix = "+880")
        ErrorBox(act.error)
        Gap(16.dp)
        Btn(t("Send code", "কোড পাঠান"), go, kind = BtnKind.OnBrand, busy = act.busy)
    }
}

/** Figma 04: six-digit code, for phone sign-in and for confirming an email address. */
@Composable
fun CodeScreen(
    target: String, devCode: String?, onBack: (() -> Unit)?, verify: suspend (String) -> Unit, resend: suspend () -> String?,
    extra: (@Composable () -> Unit)? = null,
) {
    var code by rememberSaveable { mutableStateOf("") }
    var shownCode by rememberSaveable { mutableStateOf(devCode) }
    var sentAgain by rememberSaveable { mutableStateOf(false) }
    val act = rememberAction()
    val go = { if (code.length >= 4) act { verify(code) } }
    LaunchedEffect(code) { if (code.length == 6) go() }
    BrandPage(onBack = onBack, dots = 3, dot = 2) {
        Character(R.drawable.char_general_m_calm, 150.dp, Modifier.align(Alignment.CenterHorizontally))
        Gap(12.dp)
        BrandTitle(t("Enter the code", "কোডটি লিখুন"), t("We sent it to $target.", "$target-এ কোড পাঠানো হয়েছে।"))
        if (shownCode != null) { Gap(8.dp); Tx(t("Test code: $shownCode", "পরীক্ষার কোড: $shownCode"), Theme.type.caption, Modifier.fillMaxWidth(), color = White, align = TextAlign.Center) }
        Gap(24.dp)
        Field(code, { v -> code = app.dayscore.core.util.latinDigits(v).filter { it.isDigit() }.take(6) }, t("6-digit code", "৬ সংখ্যার কোড"), type = KeyboardType.NumberPassword, ime = ImeAction.Go, onDone = go, onBrand = true)
        ErrorBox(act.error)
        Gap(16.dp)
        Btn(t("Confirm", "নিশ্চিত করুন"), go, kind = BtnKind.OnBrand, busy = act.busy, enabled = code.length >= 4)
        LinkText(if (sentAgain) t("Code sent again", "আবার কোড পাঠানো হয়েছে") else t("Send the code again", "আবার কোড পাঠান"), { act { shownCode = resend() ?: shownCode; sentAgain = true } })
        extra?.invoke()
    }
}

/** Forgot password: send a code to the email or phone, then set a new password. */
@Composable
fun ForgotScreen(onBack: () -> Unit, onDone: () -> Unit) {
    val session = LocalGraph.current.session
    var to by rememberSaveable { mutableStateOf("") }
    var sent by rememberSaveable { mutableStateOf(false) }
    var dev by rememberSaveable { mutableStateOf<String?>(null) }
    var code by rememberSaveable { mutableStateOf("") }
    var pass by rememberSaveable { mutableStateOf("") }
    var done by rememberSaveable { mutableStateOf(false) }
    val bangla = banglaPassword()
    var again by rememberSaveable { mutableStateOf(false) }
    val check = emailCheck()
    val act = rememberAction()
    val short = t("Use at least 8 characters for the password.", "পাসওয়ার্ডে কমপক্ষে ৮টি অক্ষর দিন।")
    BrandPage(onBack = onBack) {
        Character(R.drawable.char_general_f_calm, 140.dp, Modifier.align(Alignment.CenterHorizontally))
        Gap(12.dp)
        when {
            done -> {
                BrandTitle(t("Password changed", "পাসওয়ার্ড বদলানো হয়েছে"), t("Sign in with your new password.", "নতুন পাসওয়ার্ড দিয়ে সাইন ইন করুন।"))
                Gap(24.dp); Btn(t("Go to sign in", "সাইন ইনে যান"), onDone, kind = BtnKind.OnBrand)
            }
            !sent -> {
                BrandTitle(t("Reset your password", "পাসওয়ার্ড রিসেট"), t("Enter the email of your account. We'll send a code.", "অ্যাকাউন্টের ইমেইল লিখুন। আমরা একটি কোড পাঠাব।"))
                Gap(24.dp)
                Field(to, { to = it }, t("Email", "ইমেইল"), type = KeyboardType.Email, onBrand = true, leading = R.drawable.ic_mail)
                ErrorBox(act.error); Gap(16.dp)
                Btn(t("Send code", "কোড পাঠান"), { val bad = check(to); if (bad != null) act.error = bad else act { dev = session.forgot(to); sent = true } }, kind = BtnKind.OnBrand, busy = act.busy)
            }
            else -> {
                BrandTitle(t("Set a new password", "নতুন পাসওয়ার্ড দিন"), t("Enter the code we sent to $to. Check the spam folder too.", "$to-এ পাঠানো কোডটি লিখুন। স্প্যাম ফোল্ডারও দেখুন।"))
                if (dev != null) { Gap(8.dp); Tx(t("Test code: $dev", "পরীক্ষার কোড: $dev"), Theme.type.caption, Modifier.fillMaxWidth(), color = White, align = TextAlign.Center) }
                Gap(24.dp)
                Field(code, { v -> code = app.dayscore.core.util.latinDigits(v).filter { it.isDigit() }.take(6) }, t("Code", "কোড"), type = KeyboardType.NumberPassword, onBrand = true)
                Gap(12.dp)
                Field(pass, { pass = it }, t("New password", "নতুন পাসওয়ার্ড"), password = true, ime = ImeAction.Done, onBrand = true, leading = R.drawable.ic_lock)
                ErrorBox(act.error); Gap(16.dp)
                Btn(t("Save password", "পাসওয়ার্ড সেভ করুন"), { if (pass.length < 8) act.error = short else if (pass.any { it.code > 127 }) act.error = bangla else act { session.reset(to, code, pass); done = true } }, kind = BtnKind.OnBrand, busy = act.busy)
                LinkText(if (again) t("Code sent again", "আবার কোড পাঠানো হয়েছে") else t("Send the code again", "আবার কোড পাঠান"), { act { dev = session.forgot(to); again = true } })
                LinkText(t("Use another email", "অন্য ইমেইল দিন"), { sent = false; again = false; code = ""; act.error = null })
            }
        }
    }
}

/** Shown after sign-up while the admin has email checks on. */
@Composable
fun EmailCodeScreen(email: String) {
    val session = LocalGraph.current.session
    var first by rememberSaveable { mutableStateOf(true) }
    var dev by rememberSaveable { mutableStateOf(session.devCode) }
    val out = rememberAction()
    LaunchedEffect(Unit) { if (first && dev == null) { first = false; dev = runCatching { session.sendEmailCode() }.getOrNull() } }
    CodeScreen(
        target = email, devCode = dev, onBack = null,
        verify = { session.verifyEmail(it) }, resend = { session.sendEmailCode() },
        extra = { LinkText(t("Use another account", "অন্য অ্যাকাউন্ট ব্যবহার করুন"), { out { session.signOut() } }) },
    )
}


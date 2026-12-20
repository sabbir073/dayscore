package app.dayscore.nav

import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.rememberNavController
import androidx.navigation.toRoute
import app.dayscore.LocalGraph
import app.dayscore.R
import app.dayscore.core.session.AuthState
import app.dayscore.feature.auth.CodeScreen
import app.dayscore.feature.auth.EmailCodeScreen
import app.dayscore.feature.auth.ForgotScreen
import app.dayscore.feature.auth.PhoneScreen
import app.dayscore.feature.auth.SignInScreen
import app.dayscore.feature.auth.SignUpScreen
import app.dayscore.feature.auth.WelcomeScreen
import app.dayscore.feature.shell.MainShell
import app.dayscore.ui.components.Btn
import app.dayscore.ui.components.BtnKind
import app.dayscore.ui.components.StateView
import app.dayscore.ui.components.rememberAction
import app.dayscore.ui.theme.Theme
import app.dayscore.ui.theme.t
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull

@Serializable data object Welcome
@Serializable data object SignIn
@Serializable data object SignUp
@Serializable data object Phone
@Serializable data class PhoneCode(val phone: String, val devCode: String? = null)
@Serializable data object Forgot

/** Which part of the app shows follows the sign-in state: welcome pages, email code, first-run questions, or the five tabs. */
@Composable
fun AppNav() {
    val session = LocalGraph.current.session
    val state by session.state.collectAsState()
    when (val s = state) {
        AuthState.Loading -> Box(Modifier.fillMaxSize().background(Theme.c.brand))
        AuthState.SignedOut -> AuthNav(session.expired)
        is AuthState.NeedsEmailCode -> EmailCodeScreen((s.me["email"] as? JsonPrimitive)?.contentOrNull ?: "")
        is AuthState.NeedsOnboarding -> OnboardingPlaceholder()
        is AuthState.SignedIn -> MainShell()
    }
}

@Composable
private fun AuthNav(expired: Boolean) {
    val nav = rememberNavController()
    val phoneOn = LocalGraph.current.features.on("core.auth.phoneOtp")
    val session = LocalGraph.current.session
    NavHost(nav, startDestination = Welcome, enterTransition = { fadeIn() }, exitTransition = { fadeOut() }) {
        composable<Welcome> { WelcomeScreen(expired, onStart = { nav.navigate(SignUp) }, onSignIn = { nav.navigate(SignIn) }) }
        composable<SignIn> {
            SignInScreen(onBack = { nav.popBackStack() }, onSignUp = { nav.navigate(SignUp) { popUpTo(Welcome) } }, onForgot = { nav.navigate(Forgot) },
                onPhone = if (phoneOn) ({ nav.navigate(Phone) }) else null)
        }
        composable<SignUp> {
            SignUpScreen(onBack = { nav.popBackStack() }, onSignIn = { nav.navigate(SignIn) { popUpTo(Welcome) } },
                onPhone = if (phoneOn) ({ nav.navigate(Phone) }) else null)
        }
        composable<Phone> { PhoneScreen(onBack = { nav.popBackStack() }, onCode = { p, d -> nav.navigate(PhoneCode(p, d)) }) }
        composable<PhoneCode> { e ->
            val r = e.toRoute<PhoneCode>()
            CodeScreen(r.phone, r.devCode, onBack = { nav.popBackStack() }, verify = { session.phoneVerify(r.phone, it) }, resend = { session.phoneStart(r.phone) })
        }
        composable<Forgot> { ForgotScreen(onBack = { nav.popBackStack() }, onDone = { nav.navigate(SignIn) { popUpTo(Welcome) } }) }
    }
}

/** The first-run questions are built in the next wave; until then the account can still sign out. */
@Composable
private fun OnboardingPlaceholder() {
    val session = LocalGraph.current.session
    val out = rememberAction()
    Column(Modifier.fillMaxSize().background(Theme.c.page).safeDrawingPadding().padding(androidx.compose.ui.unit.Dp(24f)), horizontalAlignment = Alignment.CenterHorizontally) {
        StateView(t("Let's set up your day", "চলুন আপনার দিন সাজাই"), t("The first-run questions arrive in the next build.", "শুরুর প্রশ্নগুলো পরের বিল্ডে আসছে।"), icon = R.drawable.ic_sunrise)
        Btn(t("Sign out", "সাইন আউট"), { out { session.signOut() } }, kind = BtnKind.Secondary, busy = out.busy)
    }
}

package app.dayscore.nav

import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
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
import app.dayscore.feature.plan.AreaScreen
import app.dayscore.feature.plan.MedicineAddScreen
import app.dayscore.feature.plan.PlayerScreen
import app.dayscore.feature.plan.VisitEditScreen
import app.dayscore.feature.res.ResEditScreen
import app.dayscore.feature.faith.FaithOptInScreen
import app.dayscore.feature.faith.FaithSpaceScreen
import app.dayscore.feature.home.MoodScreen
import app.dayscore.feature.misc.NotificationsScreen
import app.dayscore.feature.misc.SearchScreen
import app.dayscore.feature.misc.SoonScreen
import app.dayscore.feature.onboarding.OnboardingFlow
import app.dayscore.feature.tasks.ManageTasksScreen
import app.dayscore.feature.tasks.TaskDetailScreen
import app.dayscore.feature.tasks.TaskEditScreen
import androidx.compose.animation.slideInHorizontally
import androidx.compose.animation.slideOutHorizontally
import androidx.compose.runtime.CompositionLocalProvider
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
        is AuthState.NeedsOnboarding -> OnboardingFlow()
        is AuthState.SignedIn -> MainNav()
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

/** The five tabs, and every page that opens on top of them. Back always returns to where you were. */
@Composable
private fun MainNav() {
    val nav = rememberNavController()
    androidx.compose.runtime.LaunchedEffect(Unit) {
        PendingLink.next.collect { l -> if (l != null) { PendingLink.next.value = null; openLink(nav, l) } }
    }
    CompositionLocalProvider(LocalNav provides nav) {
        NavHost(nav, startDestination = Main, enterTransition = { slideInHorizontally { it / 4 } + fadeIn() }, exitTransition = { fadeOut() },
            popEnterTransition = { fadeIn() }, popExitTransition = { slideOutHorizontally { it / 4 } + fadeOut() }) {
            composable<Main> { MainShell() }
            composable<TaskEdit> { Page { TaskEditScreen(it.toRoute<TaskEdit>().id) } }
            composable<ManageTasks> { Page { ManageTasksScreen() } }
            composable<TaskDetail> { Page { TaskDetailScreen(it.toRoute<TaskDetail>().id) } }
            composable<Notifications> { Page { NotificationsScreen() } }
            composable<Search> { Page { SearchScreen() } }
            composable<MoodLog> { Page { MoodScreen() } }
            composable<FaithSpace> { Page { FaithSpaceScreen() } }
            composable<FaithOptIn> { Page { FaithOptInScreen(onDone = { nav.popBackStack() }) } }
            composable<Area> { Page { AreaScreen(it.toRoute<Area>().name) } }
            composable<ResEdit> { Page { val r = it.toRoute<ResEdit>(); ResEditScreen(r.name, r.id) } }
            composable<MedicineAdd> { Page { MedicineAddScreen() } }
            composable<VisitEdit> { Page { VisitEditScreen(it.toRoute<VisitEdit>().id) } }
            composable<Player> { Page { PlayerScreen(it.toRoute<Player>().slug) } }
            composable<FaithTool> { Page { app.dayscore.feature.faith.FaithToolScreen(it.toRoute<FaithTool>().key) } }
            composable<QuranRead> { Page { val r = it.toRoute<QuranRead>(); app.dayscore.feature.faith.QuranReadScreen(r.n, r.ayah) } }
            composable<StreakInfo> { Page { app.dayscore.feature.report.StreakScreen() } }
            composable<WeeklyReview> { Page { app.dayscore.feature.report.WeeklyReviewScreen() } }
            composable<Goals> { Page { app.dayscore.feature.report.GoalsScreen() } }
            composable<History> { Page { app.dayscore.feature.report.HistoryScreen() } }
            composable<ScoreHelp> { Page { app.dayscore.feature.report.ScoreHelpScreen() } }
            composable<Settings> { Page { app.dayscore.feature.profile.SettingsScreen(it.toRoute<Settings>().key) } }
            composable<Tool> { Page { app.dayscore.feature.tools.ToolScreen(it.toRoute<Tool>().key) } }
            composable<Soon> { Page { SoonScreen(it.toRoute<Soon>().title) } }
        }
    }
}

/** Every page above the tabs keeps clear of the navigation bar and the keyboard; the top is kept clear by its AppBar. */
@Composable
private fun Page(content: @Composable () -> Unit) =
    Box(Modifier.fillMaxSize().background(Theme.c.page).navigationBarsPadding().imePadding()) { content() }

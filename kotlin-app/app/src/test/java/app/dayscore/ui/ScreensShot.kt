package app.dayscore.ui

import androidx.compose.foundation.background
import android.app.Application
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onRoot
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import app.dayscore.AppGraph
import app.dayscore.LocalGraph
import app.dayscore.feature.auth.PhoneScreen
import app.dayscore.feature.auth.SignInScreen
import app.dayscore.feature.auth.WelcomeScreen
import app.dayscore.feature.shell.MainShell
import app.dayscore.core.net.FileReadCache
import app.dayscore.feature.faith.FaithOptInScreen
import app.dayscore.feature.faith.FaithSpaceScreen
import app.dayscore.feature.home.MoodScreen
import app.dayscore.feature.onboarding.OnboardingFlow
import app.dayscore.feature.tasks.ManageTasksScreen
import app.dayscore.feature.tasks.TaskDetailScreen
import app.dayscore.feature.tasks.TaskEditScreen
import app.dayscore.nav.LocalNav
import androidx.navigation.compose.rememberNavController
import java.io.File
import app.dayscore.ui.theme.DayScoreTheme
import app.dayscore.ui.theme.ThemeMode
import com.github.takahirom.roborazzi.captureRoboImage
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

/** Pictures of screens for design review, made on the JVM without a phone. Run: ./gradlew testDebugUnitTest -Pscreens */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [35], qualifiers = "w390dp-h844dp-xxhdpi", application = Application::class)
class ScreensShot {
    @get:Rule val rule = createComposeRule()

    /** Puts a saved server answer in place, so a screen shows real-looking data without the internet. */
    private fun fixture(path: String, file: String) {
        val ctx = ApplicationProvider.getApplicationContext<Application>()
        val text = javaClass.classLoader!!.getResource("fixtures/$file")!!.readText()
        FileReadCache(File(ctx.filesDir, "reads")).put(path, text)
    }

    private fun shot(name: String, dark: Boolean = false, lang: String = "bn", signedIn: Boolean = false, content: @Composable () -> Unit) {
        val graph = AppGraph(ApplicationProvider.getApplicationContext())
        if (signedIn) graph.session.onboarded(kotlinx.serialization.json.Json.parseToJsonElement(javaClass.classLoader!!.getResource("fixtures/me.json")!!.readText()) as kotlinx.serialization.json.JsonObject)
        rule.setContent {
            CompositionLocalProvider(LocalGraph provides graph, LocalNav provides rememberNavController()) {
                DayScoreTheme(if (dark) ThemeMode.Dark else ThemeMode.Light, lang) { content() }
            }
        }
        rule.waitForIdle()
        rule.onRoot().captureRoboImage("build/screens/$name.png")
    }

    @Test fun welcome() = shot("01-welcome") { WelcomeScreen(false, {}, {}) }
    @Test fun signIn() = shot("02-signin") { SignInScreen({}, {}, {}, {}) }
    @Test fun signInEn() = shot("02-signin-en", lang = "en") { SignInScreen({}, {}, {}, {}) }
    @Test fun phone() = shot("03-phone") { PhoneScreen({}, { _, _ -> }) }
    @Test fun home() { fixture("/home", "home.json"); shot("10-home") { MainShell() } }
    @Test fun homeDark() { fixture("/home", "home.json"); shot("10-home-dark", dark = true) { MainShell() } }
    @Test fun homeEn() { fixture("/home", "home.json"); shot("10-home-en", lang = "en") { MainShell() } }
    @Test fun taskNew() = shot("11-task-new") { TaskEditScreen(null) }
    @Test fun tasksManage() { fixture("/tasks?all=1", "tasks.json"); shot("12-tasks-manage") { ManageTasksScreen() } }
    @Test fun taskDetail() { fixture("/tasks/t3/stats", "stats.json"); shot("13-task-detail") { TaskDetailScreen("t3") } }
    @Test fun faithOptIn() { fixture("/config", "config.json"); shot("14-faith-optin") { FaithOptInScreen({}) } }
    @Test fun faithSpace() { fixture("/home", "home.json"); shot("15-faith-space") { FaithSpaceScreen() } }
    @Test fun onboarding() = shot("05-onboarding") { OnboardingFlow() }
    @Test fun plan() { fixture("/home", "home.json"); fixture("/areas", "areas.json"); shot("20-plan") { app.dayscore.feature.plan.PlanTab() } }
    @Test fun money() { fixture("/finance/summary", "money.json"); shot("21-money") { app.dayscore.feature.plan.MoneyHub() } }
    @Test fun health() { fixture("/health/medicines", "meds.json"); shot("22-health") { app.dayscore.feature.plan.HealthHub() } }
    @Test fun lists() { fixture("/r/todos", "todos.json"); shot("23-lists") { app.dayscore.feature.plan.ListsHub() } }
    @Test fun mood() = shot("16-mood") { MoodScreen() }
    @Test fun report() { fixture("/home", "home.json"); fixture("/insights?range=month", "insights.json"); fixture("/insights?range=week", "insights-week.json"); shot("30-report") { androidx.compose.foundation.layout.Box(androidx.compose.ui.Modifier.background(app.dayscore.ui.theme.Theme.c.page)) { app.dayscore.feature.report.ReportTab() } } }
    @Test fun companion() { fixture("/companion", "companion.json"); shot("31-companion") { androidx.compose.foundation.layout.Box(androidx.compose.ui.Modifier.background(app.dayscore.ui.theme.Theme.c.page)) { app.dayscore.feature.companion.CompanionTab() } } }
    @Test fun streak() { fixture("/days", "days.json"); shot("32-streak") { app.dayscore.feature.report.StreakScreen() } }
    @Test fun history() { fixture("/days?from=${java.time.LocalDate.now().withDayOfMonth(1)}&to=${java.time.LocalDate.now().withDayOfMonth(1).plusMonths(1).minusDays(1)}", "days.json"); shot("33-history") { app.dayscore.feature.report.HistoryScreen() } }
    @Test fun faithHome() { fixture("/faith/today", "faith-today.json"); fixture("/qada", "qada.json"); shot("40-faith") { FaithSpaceScreen() } }
    @Test fun quran() { fixture("/quran/surahs", "quran-surahs.json"); fixture("/quran/state", "quran-state.json"); shot("41-quran") { app.dayscore.feature.faith.FaithToolScreen("quran") } }
    @Test fun quranRead() { fixture("/quran/surahs/1", "quran-1.json"); shot("42-quran-read") { app.dayscore.feature.faith.QuranReadScreen(1, 1) } }
    @Test fun qada() { fixture("/qada", "qada.json"); shot("43-qada") { app.dayscore.feature.faith.FaithToolScreen("qada") } }
    @Test fun tasbih() = shot("44-tasbih") { app.dayscore.feature.faith.FaithToolScreen("tasbih") }
    @Test fun profile() { fixture("/home", "home.json"); shot("50-profile", signedIn = true) { androidx.compose.foundation.layout.Box(androidx.compose.ui.Modifier.background(app.dayscore.ui.theme.Theme.c.page)) { app.dayscore.feature.profile.ProfileTab() } } }
    @Test fun profileEn() { fixture("/home", "home.json"); shot("50-profile-en", lang = "en", signedIn = true) { androidx.compose.foundation.layout.Box(androidx.compose.ui.Modifier.background(app.dayscore.ui.theme.Theme.c.page)) { app.dayscore.feature.profile.ProfileTab() } } }
    @Test fun featuresIUse() { fixture("/areas", "areas.json"); shot("51-areas", signedIn = true) { app.dayscore.feature.profile.SettingsScreen("areas") } }
    @Test fun notifySettings() = shot("52-notify", signedIn = true) { app.dayscore.feature.profile.SettingsScreen("notify") }
    @Test fun privacy() { fixture("/me/privacy", "privacy.json"); shot("53-privacy", signedIn = true) { app.dayscore.feature.profile.SettingsScreen("privacy") } }
    @Test fun premium() { fixture("/billing", "billing.json"); shot("54-premium", signedIn = true) { app.dayscore.feature.profile.SettingsScreen("premium") } }
    @Test fun times() = shot("55-times", signedIn = true) { app.dayscore.feature.profile.SettingsScreen("times") }
    @Test fun lock() = shot("56-lock") { app.dayscore.feature.profile.LockScreen("x", onForgot = {}) {} }
    @Test fun kids() { fixture("/kids", "kids.json"); shot("60-kids") { app.dayscore.feature.tools.KidsScreen() } }
    @Test fun kidVax() { fixture("/kids/k2/vaccines", "kid-vax.json"); shot("61-kid-vaccines") { app.dayscore.feature.tools.KidScreen("k2") } }
    @Test fun sick() { fixture("/health/sick-care", "sick.json"); shot("62-sick") { app.dayscore.feature.tools.SickCareScreen() } }
    @Test fun pregnancy() { fixture("/pregnancy", "pregnancy.json"); shot("63-pregnancy") { app.dayscore.feature.tools.PregnancyScreen() } }
    @Test fun cycle() { fixture("/health/cycle", "cycle.json"); fixture("/health/cycle/today", "cycle-today.json"); shot("64-cycle") { app.dayscore.feature.tools.CycleScreen() } }
}

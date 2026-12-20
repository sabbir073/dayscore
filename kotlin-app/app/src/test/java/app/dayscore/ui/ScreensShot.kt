package app.dayscore.ui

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

    private fun shot(name: String, dark: Boolean = false, lang: String = "bn", content: @Composable () -> Unit) {
        val graph = AppGraph(ApplicationProvider.getApplicationContext())
        rule.setContent {
            CompositionLocalProvider(LocalGraph provides graph) {
                DayScoreTheme(if (dark) ThemeMode.Dark else ThemeMode.Light, lang) { content() }
            }
        }
        rule.onRoot().captureRoboImage("build/screens/$name.png")
    }

    @Test fun welcome() = shot("01-welcome") { WelcomeScreen(false, {}, {}) }
    @Test fun signIn() = shot("02-signin") { SignInScreen({}, {}, {}, {}) }
    @Test fun signInEn() = shot("02-signin-en", lang = "en") { SignInScreen({}, {}, {}, {}) }
    @Test fun phone() = shot("03-phone") { PhoneScreen({}, { _, _ -> }) }
    @Test fun shell() = shot("10-shell") { MainShell() }
    @Test fun shellDark() = shot("10-shell-dark", dark = true) { MainShell() }
}

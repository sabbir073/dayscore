package app.dayscore

import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.test.ext.junit.runners.AndroidJUnit4
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config

/** The real app starts and, with no saved sign-in, lands on the welcome page. */
@RunWith(AndroidJUnit4::class)
@Config(sdk = [35])
class AppStartTest {
    @get:Rule val rule = createAndroidComposeRule<MainActivity>()

    @Test fun `fresh install opens welcome`() {
        rule.waitUntil(15_000) { rule.onAllNodes(androidx.compose.ui.test.hasText("শুরু করুন")).fetchSemanticsNodes().isNotEmpty() }
        rule.onNodeWithText("আমার অ্যাকাউন্ট আছে").assertExists()
    }
}

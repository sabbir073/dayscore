package app.dayscore

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.Density
import app.dayscore.feature.profile.LockScreen
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import androidx.lifecycle.lifecycleScope
import app.dayscore.core.session.AuthState
import app.dayscore.nav.AppNav
import app.dayscore.ui.theme.DayScoreTheme
import kotlinx.coroutines.launch
import app.dayscore.core.notify.Push
import app.dayscore.core.notify.Reminders
import app.dayscore.nav.PendingLink

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        val graph = (application as DayScoreApp).graph
        // The splash stays until we know whether someone is signed in (works offline from the saved profile).
        installSplashScreen().setKeepOnScreenCondition { graph.session.state.value == AuthState.Loading }
        enableEdgeToEdge()
        super.onCreate(savedInstanceState)
        locked = graph.prefs.pinHash != null
        if (graph.session.state.value == AuthState.Loading) lifecycleScope.launch { graph.session.restore() }
        takeLink(intent)
        // Signed out: this phone stops ringing for the account.
        lifecycleScope.launch {
            graph.session.state.collect { s ->
                if (s is AuthState.SignedIn) { graph.appScope.launch { Reminders.sync(graph, force = true); Push.start(graph) } }
                // Also when the server refused the saved sign-in at start. Offline with a sign-in kept: reminders stay.
                else if (s == AuthState.SignedOut && !graph.api.hasSession) { Reminders.clear(this@MainActivity); graph.appScope.launch { Push.stop(graph) } }
            }
        }
        setContent {
            val lang by graph.prefs.lang.collectAsState()
            val theme by graph.prefs.theme.collectAsState()
            val big by graph.prefs.bigText.collectAsState()
            val density = LocalDensity.current
            CompositionLocalProvider(LocalGraph provides graph, LocalDensity provides if (big) Density(density.density, density.fontScale * 1.2f) else density) {
                DayScoreTheme(theme, lang) {
                    app.dayscore.ui.components.StatusBarFor(app.dayscore.ui.theme.Theme.c.page)
                    Box(Modifier.fillMaxSize()) {
                        AppNav()
                        val hash = graph.prefs.pinHash
                        if (locked && hash != null) LockScreen(hash, onForgot = {
                            graph.prefs.pinHash = null; locked = false
                            lifecycleScope.launch { graph.session.signOut() }
                        }) { locked = false }
                    }
                }
            }
        }
    }

    /** App lock: asks for the PIN when the app opens, and again after a minute away. */
    private var locked by mutableStateOf(false)
    private var leftAt = 0L

    override fun onStop() {
        super.onStop()
        leftAt = System.currentTimeMillis()
    }

    override fun onStart() {
        super.onStart()
        if (leftAt > 0 && System.currentTimeMillis() - leftAt > 60_000 && (application as DayScoreApp).graph.prefs.pinHash != null) locked = true
    }

    override fun onNewIntent(intent: android.content.Intent) {
        super.onNewIntent(intent)
        takeLink(intent)
    }

    private fun takeLink(i: android.content.Intent?) {
        i?.getStringExtra(Reminders.EXTRA_LINK)?.let { PendingLink.next.value = it; i.removeExtra(Reminders.EXTRA_LINK) }
    }

    override fun onResume() {
        super.onResume()
        val graph = (application as DayScoreApp).graph
        // Reads the admin's switches again and sends any offline ticks.
        if (graph.session.state.value != AuthState.Loading) lifecycleScope.launch {
            graph.features.load(graph.api.hasSession)
            if (graph.api.hasSession) runCatching { graph.api.flush() }
            if (graph.session.state.value is AuthState.SignedIn) graph.appScope.launch { Reminders.sync(graph) }
        }
    }
}

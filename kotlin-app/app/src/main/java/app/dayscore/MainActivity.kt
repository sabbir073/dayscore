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

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        val graph = (application as DayScoreApp).graph
        // The splash stays until we know whether someone is signed in (works offline from the saved profile).
        installSplashScreen().setKeepOnScreenCondition { graph.session.state.value == AuthState.Loading }
        enableEdgeToEdge()
        super.onCreate(savedInstanceState)
        if (graph.session.state.value == AuthState.Loading) lifecycleScope.launch { graph.session.restore() }
        setContent {
            val lang by graph.prefs.lang.collectAsState()
            val theme by graph.prefs.theme.collectAsState()
            val big by graph.prefs.bigText.collectAsState()
            val density = LocalDensity.current
            CompositionLocalProvider(LocalGraph provides graph, LocalDensity provides if (big) Density(density.density, density.fontScale * 1.2f) else density) {
                DayScoreTheme(theme, lang) {
                    Box(Modifier.fillMaxSize()) {
                        AppNav()
                        val hash = graph.prefs.pinHash
                        if (locked && hash != null) LockScreen(hash) { locked = false }
                    }
                }
            }
        }
    }

    /** App lock: asks for the PIN when the app opens, and again after a minute away. */
    private var locked by mutableStateOf(true)
    private var leftAt = 0L

    override fun onStop() {
        super.onStop()
        leftAt = System.currentTimeMillis()
    }

    override fun onStart() {
        super.onStart()
        if (leftAt > 0 && System.currentTimeMillis() - leftAt > 60_000) locked = true
    }

    override fun onResume() {
        super.onResume()
        val graph = (application as DayScoreApp).graph
        // Reads the admin's switches again and sends any offline ticks.
        if (graph.session.state.value != AuthState.Loading) lifecycleScope.launch {
            graph.features.load(graph.api.hasSession)
            if (graph.api.hasSession) runCatching { graph.api.flush() }
        }
    }
}

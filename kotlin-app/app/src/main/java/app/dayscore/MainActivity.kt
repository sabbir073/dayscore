package app.dayscore

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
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
            CompositionLocalProvider(LocalGraph provides graph) {
                DayScoreTheme(theme, lang) { AppNav() }
            }
        }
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

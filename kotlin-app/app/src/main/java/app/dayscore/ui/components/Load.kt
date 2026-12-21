package app.dayscore.ui.components

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import app.dayscore.LocalGraph
import app.dayscore.R
import app.dayscore.core.net.ApiError
import app.dayscore.ui.theme.Theme
import app.dayscore.ui.theme.t
import kotlinx.coroutines.CancellationException
import kotlinx.serialization.json.JsonElement

/** One server read for a screen: shows the saved answer at once, then the fresh one. */
class Loaded internal constructor(path: String) {
    var path by mutableStateOf(path)
    var data by mutableStateOf<JsonElement?>(null)
    var error by mutableStateOf<ApiError?>(null)
    var loading by mutableStateOf(true)
    internal var tick by mutableIntStateOf(0)
    /** Reads again (after a change, or pull to refresh). */
    fun reload() { tick++ }
}

@Composable
fun rememberGet(path: String): Loaded {
    val api = LocalGraph.current.api
    val l = remember(path) { Loaded(path).also { it.data = api.cached(path) } }
    LaunchedEffect(path, l.tick) {
        l.loading = true
        try { l.data = api.get(path); l.error = null }
        catch (e: CancellationException) { throw e }
        catch (e: ApiError) { if (l.data == null || !e.offline) l.error = e }
        catch (_: Exception) { l.error = ApiError("Something went wrong", 0) }
        finally { l.loading = false }
    }
    return l
}

/** Shows [content] once there is data; a spinner or a friendly error before that. */
@Composable
fun LoadView(l: Loaded, content: @Composable (JsonElement) -> Unit) {
    val d = l.data
    when {
        d != null -> content(d)
        l.error != null -> {
            val e = l.error!!
            val off = e.code == "FEATURE_OFF"
            Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                StateView(
                    title = when { off -> t("Turned off for now", "এখন বন্ধ আছে"); e.offline -> t("No internet", "ইন্টারনেট নেই"); else -> t("Couldn't load", "লোড হয়নি") },
                    body = when { off -> t("This part is switched off for now. It will be back soon.", "এই অংশটি এখন বন্ধ আছে। শিগগিরই ফিরবে।")
                        e.offline -> t("Check the connection and try again.", "সংযোগ দেখে আবার চেষ্টা করুন।")
                        else -> app.dayscore.core.util.userMessage(e, app.dayscore.ui.theme.LocalLang.current) ?: "" },
                    icon = if (e.offline) R.drawable.ic_wifi_off else R.drawable.ic_circle_alert,
                    action = t("Try again", "আবার চেষ্টা করুন"), onAction = l::reload,
                )
            }
        }
        else -> Box(Modifier.fillMaxSize().padding(48.dp), contentAlignment = Alignment.Center) { CircularProgressIndicator(color = Theme.c.brand) }
    }
}

package app.dayscore.ui.components

import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import app.dayscore.core.net.ApiError
import app.dayscore.ui.theme.t
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch

/** Runs one server action at a time for a form: busy flag, and a plain-language error. */
class Action internal constructor(private val launch: (suspend () -> Unit) -> Unit) {
    var busy by mutableStateOf(false); internal set
    var error by mutableStateOf<String?>(null)
    operator fun invoke(block: suspend () -> Unit) { if (!busy) launch(block) }
}

@Composable
fun rememberAction(): Action {
    val scope = rememberCoroutineScope()
    val offline = t("No internet. Check the connection and try again.", "ইন্টারনেট নেই। সংযোগ দেখে আবার চেষ্টা করুন।")
    val generic = t("Something went wrong. Please try again.", "কিছু একটা ভুল হয়েছে। আবার চেষ্টা করুন।")
    val lang = androidx.compose.runtime.rememberUpdatedState(app.dayscore.ui.theme.LocalLang.current)
    lateinit var a: Action
    a = remember {
        Action { block ->
            scope.launch {
                a.busy = true; a.error = null
                try { block() }
                catch (e: CancellationException) { throw e }
                catch (e: ApiError) { a.error = if (e.offline) offline else app.dayscore.core.util.userMessage(e, lang.value) ?: generic }
                catch (e: Exception) { a.error = generic }
                finally { a.busy = false }
            }
        }
    }
    return a
}

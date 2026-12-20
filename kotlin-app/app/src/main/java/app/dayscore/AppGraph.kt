package app.dayscore

import android.content.Context
import androidx.compose.runtime.staticCompositionLocalOf
import app.dayscore.core.Prefs
import app.dayscore.core.net.ApiClient
import app.dayscore.core.net.FileReadCache
import app.dayscore.core.net.FileWriteQueue
import app.dayscore.core.net.PrefsTokenStore
import app.dayscore.core.session.Features
import app.dayscore.core.session.Session
import okhttp3.Cache
import okhttp3.OkHttpClient
import java.io.File
import java.util.concurrent.TimeUnit

/** Plain constructor wiring for the whole app (no DI framework, keeps the app small). */
class AppGraph(val context: Context) {
    val prefs = Prefs(context)
    /** Work that must finish even when the screen that started it closes (saving the reading place, counts). */
    val appScope = kotlinx.coroutines.CoroutineScope(kotlinx.coroutines.SupervisorJob() + kotlinx.coroutines.Dispatchers.Main.immediate)
    val http: OkHttpClient = OkHttpClient.Builder()
        .connectTimeout(15, TimeUnit.SECONDS).readTimeout(30, TimeUnit.SECONDS)
        .cache(Cache(File(context.cacheDir, "http"), 20L * 1024 * 1024))
        .build()
    val api = ApiClient(
        BuildConfig.API_BASE, PrefsTokenStore(context),
        FileReadCache(File(context.filesDir, "reads")), FileWriteQueue(File(context.filesDir, "queue.txt")),
        http, BuildConfig.VERSION_NAME,
    )
    val features = Features(api)
    val session = Session(api, features) { prefs.lang.value }
}

val LocalGraph = staticCompositionLocalOf<AppGraph> { error("AppGraph not provided") }

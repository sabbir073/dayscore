package app.dayscore.core.notify

import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import app.dayscore.AppGraph
import app.dayscore.DayScoreApp
import app.dayscore.R
import app.dayscore.core.net.body
import app.dayscore.core.net.bool
import app.dayscore.core.net.str
import com.google.firebase.FirebaseApp
import com.google.firebase.FirebaseOptions
import com.google.firebase.messaging.FirebaseMessaging
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlin.coroutines.resume

/**
 * Server push, the backup for the phone's own alarms. Firebase starts only once the admin has saved the push keys
 * (Admin → Integrations → Push): the app reads the public start values from the server, so no rebuild is needed,
 * and with no keys no Firebase code runs.
 */
object Push {
    @Volatile private var started = false

    suspend fun start(graph: AppGraph) {
        if (started) return
        try {
            val c = graph.api.get("/loop/push/config")
            if (c.bool("ready") != true) return
            val ctx = graph.context
            if (FirebaseApp.getApps(ctx).isEmpty()) {
                FirebaseApp.initializeApp(ctx, FirebaseOptions.Builder()
                    .setApiKey(c.str("apiKey") ?: return).setApplicationId(c.str("appId") ?: return)
                    .setGcmSenderId(c.str("senderId")).setProjectId(c.str("projectId")).build())
            }
            val token = suspendCancellableCoroutine<String?> { k ->
                FirebaseMessaging.getInstance().token.addOnCompleteListener { k.resume(if (it.isSuccessful) it.result else null) }
            } ?: return
            graph.api.post("/loop/push/token", body("token" to token))
            started = true
        } catch (_: Throwable) { /* push is a backup: never in the way */ }
    }

    suspend fun stop(graph: AppGraph) {
        runCatching { graph.api.post("/loop/push/token", body("token" to "")) }
        runCatching { if (FirebaseApp.getApps(graph.context).isNotEmpty()) FirebaseMessaging.getInstance().deleteToken() }
        started = false
    }
}

class PushService : FirebaseMessagingService() {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    override fun onNewToken(token: String) {
        val graph = (applicationContext as DayScoreApp).graph
        if (graph.api.hasSession) scope.launch { runCatching { graph.api.post("/loop/push/token", body("token" to token)) } }
    }

    /** While the app is open Firebase hands the message to us instead of showing it. */
    override fun onMessageReceived(m: RemoteMessage) {
        val n = m.notification ?: return
        Reminders.channels(this)
        val id = (System.currentTimeMillis() / 1000 % 100000).toInt() + 900000
        val b = NotificationCompat.Builder(this, n.channelId ?: "task_reminders")
            .setSmallIcon(R.drawable.ic_bell).setColor(0xFF6B2BFF.toInt())
            .setContentTitle(n.title ?: "DayScore").setContentText(n.body).setAutoCancel(true)
            .setContentIntent(Reminders.openIntent(this, m.data["link"] ?: "/home", id))
        runCatching { NotificationManagerCompat.from(this).notify(id, b.build()) }
    }
}

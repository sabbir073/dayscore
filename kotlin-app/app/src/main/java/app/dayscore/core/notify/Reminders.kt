package app.dayscore.core.notify

import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.media.RingtoneManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import app.dayscore.AppGraph
import app.dayscore.DayScoreApp
import app.dayscore.MainActivity
import app.dayscore.R
import app.dayscore.core.net.arr
import app.dayscore.core.net.body
import app.dayscore.core.net.dbl
import app.dayscore.core.net.get
import app.dayscore.core.net.int
import app.dayscore.core.net.objs
import app.dayscore.core.net.str
import app.dayscore.feature.faith.prayerTimesFor
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import kotlinx.serialization.json.Json
import kotlinx.coroutines.sync.withLock
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.ZoneId

/**
 * Phone notifications. The server plans the next 48 hours of reminders (/loop/reminders); the phone keeps them as alarms,
 * so medicines, tasks and prayers ring without internet. Done / In 10 minutes / Not today work from the notification,
 * offline too (they wait in the app's send queue). Prayer alerts are worked out on the phone from the saved location.
 */
object Reminders {
    const val EXTRA = "r"
    const val EXTRA_LINK = "link"
    private const val SP = "notify"
    private const val K_LIST = "scheduled"
    private const val K_SYNCED = "syncedAt"
    private val json = Json { ignoreUnknownKeys = true }

    fun channels(ctx: Context) {
        if (Build.VERSION.SDK_INT < 26) return
        val nm = ctx.getSystemService(NotificationManager::class.java)
        val bn = ctx.getSharedPreferences("prefs", Context.MODE_PRIVATE).getString("lang", "bn") != "en"
        fun ch(id: String, en: String, b: String, imp: Int, sound: Boolean = true) = NotificationChannel(id, if (bn) b else en, imp).apply {
            if (!sound) { setSound(null, null); enableVibration(false) }
            else setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION), AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION_EVENT).build())
        }
        nm.createNotificationChannels(listOf(
            ch("loop_care", "Medicines and care", "ওষুধ ও যত্ন", NotificationManager.IMPORTANCE_HIGH),
            ch("loop_plan", "Today's tasks", "আজকের কাজ", NotificationManager.IMPORTANCE_DEFAULT),
            ch("loop_nudge", "Gentle nudges", "হালকা মনে করানো", NotificationManager.IMPORTANCE_LOW, sound = false),
            ch("loop_quiet", "Quiet reminders", "নিঃশব্দ রিমাইন্ডার", NotificationManager.IMPORTANCE_LOW, sound = false),
            ch("prayer", "Prayer times", "নামাজের সময়", NotificationManager.IMPORTANCE_HIGH),
            ch("prayer_silent", "Prayer times (silent)", "নামাজের সময় (নিঃশব্দ)", NotificationManager.IMPORTANCE_LOW, sound = false),
            ch("task_reminders", "Reminders from DayScore", "DayScore-এর রিমাইন্ডার", NotificationManager.IMPORTANCE_DEFAULT),
        ))
    }

    private fun sp(ctx: Context) = ctx.getSharedPreferences(SP, Context.MODE_PRIVATE)
    private fun alarms(ctx: Context) = ctx.getSystemService(AlarmManager::class.java)
    private fun canExact(ctx: Context) = Build.VERSION.SDK_INT < 31 || alarms(ctx).canScheduleExactAlarms()

    /** Downloads the plan and the prayer times and replaces every alarm. Quiet: never throws. */
    suspend fun sync(graph: AppGraph, force: Boolean = false) {
        val ctx = graph.context
        val last = sp(ctx).getLong(K_SYNCED, 0)
        if (!force && System.currentTimeMillis() - last < 10 * 60_000) return
        val list = mutableListOf<JsonObject>()
        val loop = runCatching { graph.session.settingsLock.withLock { graph.api.get("/loop/reminders") } }.getOrNull() ?: return // offline: keep what is set
        val zone = ZoneId.systemDefault()
        val now = System.currentTimeMillis()
        val raw = loop["reminders"].objs
        // Every notification of one item, so "Done" on one clears the rest.
        val sibs = HashMap<String, MutableList<Int>>()
        raw.forEach { x -> x["items"].arr.forEach { id -> sibs.getOrPut("${x.str("date")}|${(id as? JsonPrimitive)?.content}") { mutableListOf() }.add(x.int("nid") ?: 0) } }
        fun at(x: JsonObject, k: String): Long? {
            val hm = x.str(k)?.takeIf { Regex("""^\d{1,2}:\d{2}""").containsMatchIn(it) } ?: return null
            val d = runCatching { LocalDate.parse(x.str("date")) }.getOrNull() ?: return null
            val (h, m) = hm.take(5).split(':').map { it.toInt() }
            return d.atTime(h % 24, m).atZone(zone).toInstant().toEpochMilli()
        }
        raw.forEach { x ->
            val whenMs = at(x, "at") ?: return@forEach
            if (whenMs <= now) return@forEach
            val items = x["items"].arr.mapNotNull { (it as? JsonPrimitive)?.content }
            val live = x.str("kind") == "MAIN" || x.str("kind") == "REPEAT"
            val tier = x.int("tier") ?: 2
            val quiet = x["quiet"]?.let { (it as? JsonPrimitive)?.content == "true" } == true
            list += buildJsonObject {
                put("nid", x.int("nid") ?: 0); put("at", whenMs); put("title", x.str("title") ?: ""); put("body", x.str("body") ?: "")
                put("channel", if (quiet) "loop_quiet" else if (tier <= 1) "loop_care" else if (tier == 2) "loop_plan" else "loop_nudge")
                put("exact", tier <= 2); put("tier", tier); put("date", x.str("date") ?: ""); put("link", x.str("link") ?: "/home")
                put("actions", live && items.isNotEmpty())
                at(x, "deadline")?.takeIf { live && it > whenMs }?.let { put("until", it) }
                put("items", JsonArray(items.map { JsonPrimitive(it) }))
                put("sibs", JsonArray(items.flatMap { sibs["${x.str("date")}|$it"].orEmpty() }.distinct().map { JsonPrimitive(it) }))
            }
        }
        list += withoutTwins(prayerAlarms(graph), list)
        replace(ctx, list)
        sp(ctx).edit().putLong(K_SYNCED, System.currentTimeMillis()).apply()
        runCatching { graph.session.settingsLock.withLock { graph.api.post("/loop/synced", body("at" to java.time.Instant.now().toString())) } }
    }

    /** A prayer that is also a task in the plan already rings at that minute, with its buttons: one ring is enough. */
    internal fun withoutTwins(prayers: List<JsonObject>, plan: List<JsonObject>): List<JsonObject> {
        val taken = plan.filter { it.int("tier") == 1 }.mapNotNull { it.dbl("at") }.toSet()
        return prayers.filter { it.dbl("at") !in taken }
    }

    /** Five prayers for today and tomorrow, for people who follow the faith and have a location saved. */
    private suspend fun prayerAlarms(graph: AppGraph): List<JsonObject> {
        val me = (graph.session.state.value as? app.dayscore.core.session.AuthState.SignedIn)?.me
        // "Not now" to faith means no prayer alerts either, whatever the religion on the profile.
        if (!app.dayscore.feature.faith.followsFaith(me)) return emptyList()
        val f = runCatching { graph.api.get("/faith/today") }.getOrNull() ?: return emptyList()
        if (f.str("layout") != "PRAYER_TIMES") return emptyList()
        val settings = me?.get("profile")?.get("settings")
        val off = settings["prayerRemindersOff"].arr.mapNotNull { (it as? JsonPrimitive)?.content?.lowercase() }.toSet()
        val alerts = runCatching { graph.api.get("/me/prayer-alerts") }.getOrNull()
        val en = graph.prefs.lang.value == "en"
        val keys = listOf("fajr", "dhuhr", "asr", "maghrib", "isha")
        val names = listOf("Fajr" to "ফজর", "Dhuhr" to "যোহর", "Asr" to "আসর", "Maghrib" to "মাগরিব", "Isha" to "এশা")
        val out = mutableListOf<JsonObject>()
        val now = LocalDateTime.now()
        for (d in 0..1) {
            val times = prayerTimesFor(f, settings, LocalDate.now().plusDays(d.toLong())) ?: return out
            times.take(5).forEachIndexed { i, t0 ->
                val p = alerts["prayers"][keys[i]]
                val offset = p.int("offset") ?: 0
                val t = t0.plusMinutes(offset.toLong())
                if (keys[i] in off || t.isBefore(now)) return@forEachIndexed
                val (ne, nb) = names[i]
                out += buildJsonObject {
                    put("nid", 101 + d * 5 + i); put("at", t.atZone(ZoneId.systemDefault()).toInstant().toEpochMilli())
                    put("title", if (en) "$ne prayer" else "$nb নামাজ")
                    put("body", if (offset < 0) (if (en) "In ${-offset} minutes" else "${-offset} মিনিট পরে") else if (en) "It is time for $ne." else "$nb-এর সময় হয়েছে।")
                    put("channel", if (p.str("mode") == "SILENT") "prayer_silent" else "prayer"); put("exact", true); put("link", "/faith"); put("actions", false)
                }
            }
        }
        return out
    }

    private fun replace(ctx: Context, list: List<JsonObject>) {
        cancelAlarms(ctx)
        list.forEach { set(ctx, it) }
        sp(ctx).edit().putString(K_LIST, JsonArray(list).toString()).apply()
    }

    private fun stored(ctx: Context): List<JsonObject> =
        runCatching { (json.parseToJsonElement(sp(ctx).getString(K_LIST, "[]")!!) as JsonArray).mapNotNull { it as? JsonObject } }.getOrDefault(emptyList())

    private fun cancelAlarms(ctx: Context) {
        stored(ctx).forEach { r -> alarms(ctx).cancel(firePi(ctx, r)) }
    }

    /** After a restart the phone forgets alarms: set the saved ones again. */
    fun restore(ctx: Context) {
        val now = System.currentTimeMillis()
        stored(ctx).filter { (it.dbl("at") ?: 0.0) > now }.forEach { set(ctx, it) }
    }

    /** Signing out: nothing more rings on this phone. */
    fun clear(ctx: Context) {
        cancelAlarms(ctx)
        sp(ctx).edit().clear().apply()
        NotificationManagerCompat.from(ctx).cancelAll()
    }

    private fun firePi(ctx: Context, r: JsonObject): PendingIntent =
        PendingIntent.getBroadcast(ctx, r.int("nid") ?: 0, Intent(ctx, ReminderReceiver::class.java).setAction(ReminderReceiver.FIRE).putExtra(EXTRA, r.toString()),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)

    private fun set(ctx: Context, r: JsonObject) {
        val at = r.dbl("at")?.toLong() ?: return
        val pi = firePi(ctx, r)
        val am = alarms(ctx)
        if (r["exact"]?.let { (it as? JsonPrimitive)?.content == "true" } == true && canExact(ctx)) {
            // Realme, Oppo and others stretch a plain "exact" alarm by up to an hour. Only an alarm-clock alarm rings on the minute there.
            am.setAlarmClock(AlarmManager.AlarmClockInfo(at, openIntent(ctx, r.str("link") ?: "/home", r.int("nid") ?: 0)), pi)
        }
        else am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi)
    }

    /** "In 10 minutes": the same reminder once more; the deadline does not move. */
    fun snooze(ctx: Context, r: JsonObject) {
        val next = JsonObject(r + mapOf("at" to JsonPrimitive(System.currentTimeMillis() + 10 * 60_000), "nid" to JsonPrimitive((r.int("nid") ?: 0) + 7), "snoozed" to JsonPrimitive(true)))
        set(ctx, next)
    }

    /** False once everything the reminder is about was done or skipped. [day] is the answer of /loop/today. */
    internal fun stillOpen(day: JsonObject?, r: JsonObject): Boolean {
        val ids = r["items"].arr.mapNotNull { (it as? JsonPrimitive)?.content }
        val status = day?.values.orEmpty().flatMap { it.objs }.associate { it.str("id") to it.str("status") }
        return ids.isEmpty() || ids.any { status[it] == null || status[it] == "PENDING" }
    }

    fun openIntent(ctx: Context, link: String, code: Int): PendingIntent =
        PendingIntent.getActivity(ctx, code, Intent(ctx, MainActivity::class.java).putExtra(EXTRA_LINK, link).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)

    /** Shows one reminder now. */
    fun show(ctx: Context, r: JsonObject) {
        channels(ctx)
        val nid = r.int("nid") ?: 0
        val en = ctx.getSharedPreferences("prefs", Context.MODE_PRIVATE).getString("lang", "bn") == "en"
        val b = NotificationCompat.Builder(ctx, r.str("channel") ?: "loop_plan")
            .setSmallIcon(R.drawable.ic_bell).setColor(0xFF6B2BFF.toInt())
            .setContentTitle(r.str("title")).setContentText(r.str("body")?.takeIf { it.isNotBlank() })
            .setCategory(NotificationCompat.CATEGORY_REMINDER).setGroup("dayscore.loop").setAutoCancel(true)
            .setPriority(if ((r.int("tier") ?: 2) <= 1) NotificationCompat.PRIORITY_HIGH else NotificationCompat.PRIORITY_DEFAULT)
            .setContentIntent(openIntent(ctx, r.str("link") ?: "/home", nid))
        r.dbl("until")?.toLong()?.let { until ->
            b.setWhen(until).setUsesChronometer(true).setShowWhen(true)
            if (Build.VERSION.SDK_INT >= 24) b.setChronometerCountDown(true)
            val left = until - System.currentTimeMillis()
            if (left > 0) b.setTimeoutAfter(left)
        }
        if (r["actions"]?.let { (it as? JsonPrimitive)?.content == "true" } == true) {
            fun act(a: String, i: Int) = PendingIntent.getBroadcast(ctx, nid * 4 + i, Intent(ctx, ReminderReceiver::class.java).setAction(a).putExtra(EXTRA, r.toString()),
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
            b.addAction(0, if (en) "Done" else "হয়ে গেছে", act(ReminderReceiver.DONE, 1))
            b.addAction(0, if (en) "In 10 minutes" else "১০ মিনিট পরে", act(ReminderReceiver.SNOOZE, 2))
            b.addAction(0, if (en) "Not today" else "আজ না", act(ReminderReceiver.SKIP, 3))
        }
        runCatching { NotificationManagerCompat.from(ctx).notify(nid, b.build()) } // no permission: nothing shows
    }
}

/** Fires the alarms, handles the notification buttons, and sets the alarms again after the phone restarts. */
class ReminderReceiver : BroadcastReceiver() {
    companion object {
        const val FIRE = "app.dayscore.FIRE"
        const val DONE = "app.dayscore.DONE"
        const val SKIP = "app.dayscore.SKIP"
        const val SNOOZE = "app.dayscore.SNOOZE"
        private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    }

    override fun onReceive(ctx: Context, intent: Intent) {
        val action = intent.action ?: return
        if (action == Intent.ACTION_BOOT_COMPLETED || action == Intent.ACTION_MY_PACKAGE_REPLACED || action == "android.app.action.SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED") {
            Reminders.restore(ctx); return
        }
        val r = intent.getStringExtra(Reminders.EXTRA)?.let { runCatching { Json.parseToJsonElement(it) as JsonObject }.getOrNull() } ?: return
        when (action) {
            // Put off earlier: it may have been done in the app since then.
            FIRE -> if (r["snoozed"] != null) {
                val graph = (ctx.applicationContext as DayScoreApp).graph
                val pending = goAsync()
                scope.launch {
                    try {
                        val day = kotlinx.coroutines.withTimeoutOrNull(5_000) { runCatching { graph.api.get("/loop/today") as? JsonObject }.getOrNull() }
                        if (Reminders.stillOpen(day, r)) Reminders.show(ctx, r)
                    } finally { pending.finish() }
                }
            } else if ((r.dbl("until") ?: Double.MAX_VALUE) > System.currentTimeMillis()) Reminders.show(ctx, r) // too late to be useful: stay quiet
            SNOOZE -> { NotificationManagerCompat.from(ctx).cancel(r.int("nid") ?: 0); Reminders.snooze(ctx, r) }
            DONE, SKIP -> {
                val nm = NotificationManagerCompat.from(ctx)
                nm.cancel(r.int("nid") ?: 0)
                r["sibs"].arr.forEach { (it as? JsonPrimitive)?.content?.toIntOrNull()?.let(nm::cancel) }
                val graph = (ctx.applicationContext as DayScoreApp).graph
                val pending = goAsync()
                scope.launch {
                    try {
                        r["items"].arr.mapNotNull { (it as? JsonPrimitive)?.content }.forEach { id ->
                            runCatching {
                                if (action == DONE) graph.api.sendOrQueue("POST", "/loop/done/$id", body("date" to r.str("date"), "source" to "NOTIFICATION"))
                                else graph.api.sendOrQueue("POST", "/loop/skip/$id", body("date" to r.str("date"), "reason" to "OTHER"))
                            }
                        }
                    } finally { pending.finish() }
                }
            }
        }
    }
}

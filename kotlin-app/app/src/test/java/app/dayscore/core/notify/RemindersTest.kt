package app.dayscore.core.notify

import android.app.AlarmManager
import android.app.Application
import android.app.NotificationManager
import android.content.Intent
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import app.dayscore.AppGraph
import app.dayscore.core.net.FileReadCache
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import java.io.File
import java.time.LocalDate
import java.time.LocalTime

@RunWith(AndroidJUnit4::class)
@Config(sdk = [35], application = Application::class)
class RemindersTest {
    @Test fun aSnoozedReminderStaysQuietWhenTheTaskIsDone() {
        fun j(s: String) = kotlinx.serialization.json.Json.parseToJsonElement(s) as kotlinx.serialization.json.JsonObject
        val r = j("""{"items":["a"]}""")
        assertTrue(Reminders.stillOpen(null, r))
        assertTrue(Reminders.stillOpen(j("""{"date":"x","open":[{"id":"a","status":"PENDING"}]}"""), r))
        assertEquals(false, Reminders.stillOpen(j("""{"open":[],"done":[{"id":"a","status":"DONE"}]}"""), r))
    }

    @Test fun aPrayerInThePlanRingsOnce() {
        fun a(at: Long, tier: Int?) = kotlinx.serialization.json.buildJsonObject { put("at", kotlinx.serialization.json.JsonPrimitive(at)); tier?.let { put("tier", kotlinx.serialization.json.JsonPrimitive(it)) } }
        val left = Reminders.withoutTwins(listOf(a(1000, null), a(2000, null)), listOf(a(1000, 1), a(2000, 2)))
        assertEquals(listOf(a(2000, null)), left)
    }

    private val ctx = ApplicationProvider.getApplicationContext<Application>()

    @Test fun syncSetsAlarmsAndFiringShowsActions() = runBlocking {
        val inOneHour = LocalTime.now().plusHours(1).withSecond(0)
        val date = if (inOneHour.isBefore(LocalTime.now())) LocalDate.now().plusDays(1) else LocalDate.now()
        val hm = "%02d:%02d".format(inOneHour.hour, inOneHour.minute)
        val dl = "%02d:%02d".format(inOneHour.plusMinutes(30).hour, inOneHour.plusMinutes(30).minute)
        FileReadCache(File(ctx.filesDir, "reads")).put("/loop/reminders", """{"reminders":[
            {"key":"a","nid":4242,"date":"$date","at":"$hm","deadline":"$dl","tier":1,"kind":"MAIN","items":["t1"],"title":"Take medicine","body":"After food"},
            {"key":"b","nid":4243,"date":"2000-01-01","at":"08:00","deadline":null,"tier":2,"kind":"MAIN","items":["t2"],"title":"Old","body":""}]}""")
        val graph = AppGraph(ctx, "http://127.0.0.1:1/v1") // nobody answers: the saved copy is used
        org.robolectric.shadows.ShadowAlarmManager.setCanScheduleExactAlarms(true)
        Reminders.sync(graph, force = true)

        val am = shadowOf(ctx.getSystemService(AlarmManager::class.java))
        assertEquals("only the future reminder is set", 1, am.scheduledAlarms.size)

        assertTrue("rings on the minute, like an alarm clock", am.scheduledAlarms.first().alarmClockInfo != null)
        val fire = shadowOf(am.scheduledAlarms.first().operation).savedIntent
        ReminderReceiver().onReceive(ctx, Intent(fire))
        val n = shadowOf(ctx.getSystemService(NotificationManager::class.java)).getNotification(4242)
        assertEquals("Take medicine", shadowOf(n).contentTitle)
        assertEquals(3, n.actions.size)
        assertEquals("loop_care", n.channelId)

        Reminders.clear(ctx)
        assertTrue(shadowOf(ctx.getSystemService(AlarmManager::class.java)).scheduledAlarms.isEmpty())
    }
}

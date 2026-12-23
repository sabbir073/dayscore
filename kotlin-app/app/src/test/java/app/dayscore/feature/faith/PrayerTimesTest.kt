package app.dayscore.feature.faith

import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneId

class PrayerTimesTest {
    private fun near(t: java.time.LocalDateTime, hm: String, slack: Long = 3) {
        val want = LocalTime.parse(hm)
        val diff = kotlin.math.abs(java.time.Duration.between(want, t.toLocalTime()).toMinutes())
        assertTrue("$t vs $hm", diff <= slack)
    }

    /** Dhaka, 20 Dec 2026, Karachi method, Hanafi (Islamic Foundation tables give about these). */
    @Test fun dhaka() {
        val p = PrayerTimes.of(LocalDate.of(2026, 12, 20), 23.8103, 90.4125, "KARACHI", "HANAFI", ZoneId.of("Asia/Dhaka"))
        near(p[0], "05:15"); near(p[1], "11:56"); near(p[2], "15:38"); near(p[3], "17:15"); near(p[4], "18:34")
    }
}

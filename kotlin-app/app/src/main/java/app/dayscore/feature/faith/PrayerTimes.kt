package app.dayscore.feature.faith

import java.time.LocalDate
import java.time.LocalDateTime
import java.time.LocalTime
import java.time.ZoneId
import kotlin.math.abs
import kotlin.math.acos
import kotlin.math.asin
import kotlin.math.atan
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.floor
import kotlin.math.sin
import kotlin.math.tan

/**
 * The five prayer times, worked out on the phone with no internet, from the place and method the server gives
 * (the same methods the Flutter app offered). Standard solar formulas; good to about a minute.
 */
object PrayerTimes {
    /** Fajr angle, Isha angle (or minutes after Maghrib when [ishaMin] is set). */
    private data class Method(val fajr: Double, val isha: Double, val ishaMin: Int? = null)
    private val METHODS = mapOf(
        "KARACHI" to Method(18.0, 18.0), "MWL" to Method(18.0, 17.0), "EGYPT" to Method(19.5, 17.5),
        "UMM_AL_QURA" to Method(18.5, 0.0, 90), "DUBAI" to Method(18.2, 18.2), "SINGAPORE" to Method(20.0, 18.0),
    )

    /** Fajr, Dhuhr, Asr, Maghrib, Isha for [date]. Hanafi Asr unless [madhab] is SHAFI. */
    fun of(date: LocalDate, lat: Double, lng: Double, method: String = "KARACHI", madhab: String = "HANAFI", zone: ZoneId = ZoneId.systemDefault()): List<LocalDateTime> {
        val m = METHODS[method] ?: METHODS.getValue("KARACHI")
        val tz = zone.rules.getOffset(date.atTime(12, 0)).totalSeconds / 3600.0
        val jd = julian(date) - lng / (15 * 24)
        fun sun(t: Double): Pair<Double, Double> { // declination, equation of time (hours)
            val d = jd + t / 24 - 2451545.0
            val g = fix(357.529 + 0.98560028 * d, 360.0)
            val q = fix(280.459 + 0.98564736 * d, 360.0)
            val l = fix(q + 1.915 * dsin(g) + 0.020 * dsin(2 * g), 360.0)
            val e = 23.439 - 0.00000036 * d
            val ra = fix(datan2(dcos(e) * dsin(l), dcos(l)) / 15, 24.0)
            return dasin(dsin(e) * dsin(l)) to (q / 15 - ra)
        }
        fun noon(t: Double) = fix(12 - sun(t).second, 24.0)
        fun angleTime(angle: Double, t: Double, ccw: Boolean): Double {
            val dec = sun(t).first
            val v = dacos(((-dsin(angle)) - dsin(dec) * dsin(lat)) / (dcos(dec) * dcos(lat))) / 15
            return noon(t) + if (ccw) -v else v
        }
        fun asr(factor: Int, t: Double): Double {
            val dec = sun(t).first
            val angle = -dacot(factor + dtan(abs(lat - dec)))
            return angleTime(angle, t, false)
        }
        // Two passes: first guess, then refine at those times.
        var ts = doubleArrayOf(5.0, 12.0, 13.0, 18.0, 18.0, 20.0)
        repeat(2) {
            ts = doubleArrayOf(
                angleTime(m.fajr, ts[0], true), noon(ts[1]), asr(if (madhab == "SHAFI") 1 else 2, ts[2]),
                angleTime(0.833, ts[3], false), angleTime(0.833, ts[4], false), angleTime(m.isha, ts[5], false),
            )
        }
        val shift = tz - lng / 15
        val dhuhr = ts[1] + shift + 1.0 / 60 // a minute after the sun passes the middle
        val maghrib = ts[3] + shift + 1.0 / 60
        val isha = if (m.ishaMin != null) maghrib + m.ishaMin / 60.0 else ts[5] + shift
        return listOf(ts[0] + shift, dhuhr, ts[2] + shift, maghrib, isha).map { h -> at(date, h) }
    }

    private fun at(date: LocalDate, hours: Double): LocalDateTime {
        val mins = Math.round(fix(hours, 24.0) * 60).toInt() % (24 * 60)
        return LocalDateTime.of(date, LocalTime.of(mins / 60, mins % 60))
    }
    private fun julian(d: LocalDate): Double {
        var y = d.year; var mo = d.monthValue
        if (mo <= 2) { y -= 1; mo += 12 }
        val a = floor(y / 100.0); val b = 2 - a + floor(a / 4)
        return floor(365.25 * (y + 4716)) + floor(30.6001 * (mo + 1)) + d.dayOfMonth + b - 1524.5
    }
    private fun fix(a: Double, b: Double) = (a - b * floor(a / b)).let { if (it < 0) it + b else it }
    private fun r(x: Double) = Math.toRadians(x)
    private fun deg(x: Double) = Math.toDegrees(x)
    private fun dsin(x: Double) = sin(r(x))
    private fun dcos(x: Double) = cos(r(x))
    private fun dtan(x: Double) = tan(r(x))
    private fun dasin(x: Double) = deg(asin(x))
    private fun dacos(x: Double) = deg(acos(x.coerceIn(-1.0, 1.0)))
    private fun datan2(y: Double, x: Double) = deg(atan2(y, x))
    private fun dacot(x: Double) = deg(atan(1 / x))
}

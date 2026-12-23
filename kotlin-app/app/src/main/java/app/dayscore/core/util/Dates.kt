package app.dayscore.core.util

import java.time.LocalDate

private val bnDays = listOf("সোমবার", "মঙ্গলবার", "বুধবার", "বৃহস্পতিবার", "শুক্রবার", "শনিবার", "রবিবার")
private val enDays = listOf("Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday")
private val bnMonths = listOf("জানুয়ারি", "ফেব্রুয়ারি", "মার্চ", "এপ্রিল", "মে", "জুন", "জুলাই", "আগস্ট", "সেপ্টেম্বর", "অক্টোবর", "নভেম্বর", "ডিসেম্বর")
private val enMonths = listOf("January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December")
private val bnDigits = "০১২৩৪৫৬৭৮৯"

fun digits(s: String, lang: String) = if (lang == "en") s else s.map { if (it in '0'..'9') bnDigits[it - '0'] else it }.joinToString("")

/** "০১৭" typed on a Bangla keyboard, as the "017" the server reads. */
fun latinDigits(s: String) = s.map { if (it in '০'..'৯') '0' + (it - '০') else it }.joinToString("")

/** "2026-10" shown as a month name: "অক্টোবর". */
fun monthName(ym: String?, lang: String): String =
    ym?.drop(5)?.take(2)?.toIntOrNull()?.takeIf { it in 1..12 }?.let { (if (lang == "en") enMonths else bnMonths)[it - 1] } ?: ""

private val bnShort = listOf("জানু", "ফেব", "মার্চ", "এপ্রি", "মে", "জুন", "জুলাই", "আগ", "সেপ্টে", "অক্টো", "নভে", "ডিসে")

/** A short month name for chart labels. */
fun monthShort(ym: String?, lang: String): String =
    ym?.drop(5)?.take(2)?.toIntOrNull()?.takeIf { it in 1..12 }?.let { if (lang == "en") enMonths[it - 1].take(3) else bnShort[it - 1] } ?: ""

/** The next time a yearly day comes round: 16 December seen on 21 December is next year's. */
fun nextYearly(iso: String, today: LocalDate = LocalDate.now()): String {
    var d = runCatching { LocalDate.parse(iso.take(10)) }.getOrNull() ?: return iso
    if (d < today) { d = d.withYear(today.year); if (d < today) d = d.plusYears(1) }
    return d.toString()
}

/** "রবিবার, ১৩ ডিসেম্বর" from "2026-12-13". */
fun longDate(iso: String?, lang: String): String {
    val d = runCatching { LocalDate.parse(iso ?: "") }.getOrNull() ?: LocalDate.now()
    val day = (if (lang == "en") enDays else bnDays)[d.dayOfWeek.value - 1]
    val mon = (if (lang == "en") enMonths else bnMonths)[d.monthValue - 1]
    return if (lang == "en") "$day, ${d.dayOfMonth} $mon" else "$day, ${digits(d.dayOfMonth.toString(), lang)} $mon"
}

/** Short weekday letter for charts (শ র সো ম বু বৃ শু). */
fun dayLetter(iso: String, lang: String): String {
    val d = runCatching { LocalDate.parse(iso) }.getOrNull() ?: return ""
    return if (lang == "en") enDays[d.dayOfWeek.value - 1].take(1) else listOf("সো", "ম", "বু", "বৃ", "শু", "শ", "র")[d.dayOfWeek.value - 1]
}

/** "07:30" shown in 12-hour form in the reader's digits, with the part of the day: "সকাল ৭:৩০", "7:30 am". */
fun clock(hm: String?, lang: String): String {
    if (hm == null || !Regex("""^\d\d:\d\d""").containsMatchIn(hm)) return ""
    val h = hm.substring(0, 2).toInt(); val m = hm.substring(3, 5)
    val h12 = if (h % 12 == 0) 12 else h % 12
    val time = digits("$h12:$m", lang)
    if (lang == "en") return time + if (h < 12) " am" else " pm"
    val part = when (h) { in 4..5 -> "ভোর"; in 6..11 -> "সকাল"; in 12..14 -> "দুপুর"; in 15..17 -> "বিকেল"; in 18..19 -> "সন্ধ্যা"; else -> "রাত" }
    return "$part $time"
}

/** A shopping unit from the server ("kg", "litre") in the app's language. */
fun unitName(code: String, lang: String): String = if (lang == "en") code else when (code) {
    "kg" -> "কেজি"; "g" -> "গ্রাম"; "litre" -> "লিটার"; "piece" -> "পিস"; "dozen" -> "ডজন"; "packet" -> "প্যাকেট"
    "bottle" -> "বোতল"; "bundle" -> "আঁটি"; "roll" -> "রোল"; "tube" -> "টিউব"; else -> code
}

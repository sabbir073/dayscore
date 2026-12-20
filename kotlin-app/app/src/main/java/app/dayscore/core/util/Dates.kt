package app.dayscore.core.util

import java.time.LocalDate

private val bnDays = listOf("সোমবার", "মঙ্গলবার", "বুধবার", "বৃহস্পতিবার", "শুক্রবার", "শনিবার", "রবিবার")
private val enDays = listOf("Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday")
private val bnMonths = listOf("জানুয়ারি", "ফেব্রুয়ারি", "মার্চ", "এপ্রিল", "মে", "জুন", "জুলাই", "আগস্ট", "সেপ্টেম্বর", "অক্টোবর", "নভেম্বর", "ডিসেম্বর")
private val enMonths = listOf("January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December")
private val bnDigits = "০১২৩৪৫৬৭৮৯"

fun digits(s: String, lang: String) = if (lang == "en") s else s.map { if (it in '0'..'9') bnDigits[it - '0'] else it }.joinToString("")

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

/** "07:30" shown in 12-hour form in the reader's digits: "৭:৩০". */
fun clock(hm: String?, lang: String): String {
    if (hm == null || !Regex("""^\d\d:\d\d""").containsMatchIn(hm)) return ""
    val h = hm.substring(0, 2).toInt(); val m = hm.substring(3, 5)
    val h12 = if (h % 12 == 0) 12 else h % 12
    return digits("$h12:$m", lang) + if (lang == "en") (if (h < 12) " am" else " pm") else ""
}

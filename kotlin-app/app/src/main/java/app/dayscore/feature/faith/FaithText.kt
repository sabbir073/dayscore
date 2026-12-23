package app.dayscore.feature.faith

import app.dayscore.core.util.digits

private val books = listOf(
    "Sahih al-Bukhari" to "সহিহ বুখারি", "Sahih Muslim" to "সহিহ মুসলিম", "Sunan Abi Dawud" to "সুনানে আবু দাউদ",
    "Sunan at-Tirmidhi" to "জামে তিরমিযি", "Jami at-Tirmidhi" to "জামে তিরমিযি", "Sunan Ibn Majah" to "সুনানে ইবনে মাজাহ",
    "Sunan an-Nasai" to "সুনানে নাসায়ি", "Musnad Ahmad" to "মুসনাদে আহমাদ", "Abu Dawud" to "আবু দাউদ", "Tirmidhi" to "তিরমিযি",
    "Bukhari" to "বুখারি", "Muslim" to "মুসলিম", "Qur’an" to "কুরআন", "Qur'an" to "কুরআন", "Quran" to "কুরআন",
    "Bhagavad Gita" to "ভগবদ্গীতা", "Dhammapada" to "ধম্মপদ", "Matthew" to "মথি", "Psalms" to "গীতসংহিতা", "Psalm" to "গীতসংহিতা",
    "Proverbs" to "হিতোপদেশ", "Philippians" to "ফিলিপীয়", "John" to "যোহন", "Luke" to "লূক", "DayScore editorial" to "ডে-স্কোর",
)

/** The source under a verse, dua or hadith in the reader's language: "Sahih Muslim 963" becomes "সহিহ মুসলিম ৯৬৩". */
fun faithRef(ref: String, lang: String): String {
    if (lang == "en") return ref
    var out = ref.replace(Regex("""\s*\([^)]*\)"""), "")
    for ((en, bn) in books) out = out.replace(en, bn)
    return digits(out, lang)
}

/** How strong a hadith's chain is, in the reader's language. */
fun gradeName(g: String?, lang: String): String? = when (g?.uppercase()) {
    null, "" -> null
    "SAHIH" -> if (lang == "en") "Sahih" else "সহিহ"
    "HASAN" -> if (lang == "en") "Hasan" else "হাসান"
    else -> g.lowercase().replaceFirstChar { it.uppercase() }
}

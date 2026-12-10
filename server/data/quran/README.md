# Quran source data (M29)

Imported once by `server/src/seed/seed-quran.ts`. After that, admin owns the data (Admin > Quran).
Everything starts as REVIEW ("pending review" note in the app) until two faith reviewers approve it.

| File | What | Source | Licence |
|---|---|---|---|
| tanzil-uthmani.txt.gz | Arabic text, Uthmani script (Hafs), 6,236 ayahs | Tanzil Project, https://tanzil.net/download/ | Tanzil Quran Text, CC BY 3.0, verbatim, with attribution to tanzil.net |
| tanzil-bn.bengali.txt.gz | Bangla translation, Muhiuddin Khan | Tanzil translations, https://tanzil.net/trans/ | Non-commercial redistribution with attribution, per Tanzil translation terms |
| tanzil-en.sahih.txt.gz | English translation, Saheeh International | Tanzil translations, https://tanzil.net/trans/ | As above |
| qurancom-wbw.json.gz | Word by word (Arabic, transliteration, bn, en), Madani page, juz, hizb | Quran.com API v4, https://quran.com | Quran.com word data, with attribution |
| quran-morphology.txt.gz | Word roots and lemmas | Quranic Arabic Corpus 0.4, https://corpus.quran.com | GNU GPL |
| tafsir-juz-amma.json.gz | Short tafsir note per ayah for Juz Amma (564 ayahs, bn + en) | Al-Mukhtasar fi Tafsir al-Quran, Tafsir Center for Quranic Studies, via https://qul.tarteel.ai/resources/tafsir/267 and /266 | Free distribution with attribution, per the publisher |

Audio is streamed from EveryAyah (https://everyayah.com): Mishary Alafasy and Abdul Basit (Murattal).
The Tanzil Arabic file carries the basmala inside ayah 1 of each surah; the importer moves it to a header (except surahs 1 and 9).

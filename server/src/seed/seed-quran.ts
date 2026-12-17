/**
 * Phase 3 M29 content: the full Quran from free, open, attributed sources (owner decision 2026-12-09).
 *  - Arabic: Tanzil Uthmani (tanzil.net, text unchanged, Creative Commons Attribution 3.0 terms of Tanzil)
 *  - Bangla: Muhiuddin Khan, English: Saheeh International (both via tanzil.net translations, non-commercial terms noted)
 *  - Word by word: Quran.com API v4 (bn + en meanings, transliteration), roots and lemmas: Quranic Arabic Corpus (GPL)
 *  - Reciters: EveryAyah.com (Mishary Alafasy, Abdul Basit Murattal)
 * Imports run once (when the edition does not exist yet) and stay "pending review" until two faith reviewers approve;
 * the app shows them with a pending-review note meanwhile (owner decision 2026-12-09 for unreviewed faith texts).
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { checksum, parseMorphology, parsePipe, plainArabic, verifyCounts, stripBasmala } from '../quran-data';

const DIR = join(process.cwd(), 'data', 'quran');
const read = (f: string) => { const p = join(DIR, f); if (!existsSync(p)) return null; const b = readFileSync(p); return (f.endsWith('.gz') ? gunzipSync(b) : b).toString('utf8'); };
const chunk = <T,>(a: T[], n: number) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));

export async function phase3Quran(db: any) {
  if (await db.quranEdition.findUnique({ where: { id: 'tanzil-uthmani' } })) return; // already imported; admin owns it now
  const ar = read('tanzil-uthmani.txt.gz');
  if (!ar) { console.log('Quran data files not found; skipping the Quran import.'); return; }
  const rows = stripBasmala(parsePipe(ar));
  const perSurah = new Map<number, number>((await db.quranSurah.findMany()).map((s: any) => [s.number, s.ayahs]));
  const problems = verifyCounts(rows, perSurah);
  if (problems.length) { console.log('Quran import stopped:', problems.slice(0, 5).join('; ')); return; }
  const bn = new Map(parsePipe(read('tanzil-bn.bengali.txt.gz') ?? '').map((r) => [`${r.surah}:${r.ayah}`, r.text]));
  const en = new Map(parsePipe(read('tanzil-en.sahih.txt.gz') ?? '').map((r) => [`${r.surah}:${r.ayah}`, r.text]));
  const wbw: Record<string, { p: number; j: number; h: number; w: { a: string; t: string; bn?: string; en?: string }[] }> = JSON.parse(read('qurancom-wbw.json.gz') ?? '{}');
  const morph = parseMorphology(read('quran-morphology.txt.gz') ?? '');
  const sum = checksum(rows);

  await db.quranEdition.create({ data: {
    id: 'tanzil-uthmani', name: { en: 'Tanzil Uthmani (Hafs)', bn: 'তানজিল উসমানি (হাফস)' }, source: 'Tanzil Project', sourceUrl: 'https://tanzil.net/download/',
    licence: 'Tanzil Quran Text, CC BY 3.0 (verbatim copy, attribution to tanzil.net)', isDefault: true, checksum: sum, locked: true, ayahCount: rows.length, status: 'REVIEW',
  } });
  for (const part of chunk(rows, 1000)) await db.quranEditionAyah.createMany({ data: part.map((r) => ({ editionId: 'tanzil-uthmani', ...r })), skipDuplicates: true });

  // The served text (QuranAyah) gets every ayah, with page, juz and hizb from Quran.com's Madani layout.
  await db.quranAyah.deleteMany({});
  for (const part of chunk(rows, 500)) {
    await db.quranAyah.createMany({ data: part.map((r) => {
      const k = `${r.surah}:${r.ayah}`; const w = wbw[k];
      return { id: k, surah: r.surah, ayah: r.ayah, arabic: r.text, plain: plainArabic(r.text), bn: bn.get(k) ?? '', en: en.get(k) ?? '', page: w?.p ?? 0, juz: w?.j ?? 0, hizb: w?.h ?? 0, editionId: 'tanzil-uthmani', version: 1 };
    }) });
  }

  const tr = [
    { id: 'bn-muhiuddin-khan', language: 'bn', name: { en: 'Muhiuddin Khan', bn: 'মুহিউদ্দীন খান' }, translator: 'Muhiuddin Khan', map: bn },
    { id: 'en-sahih', language: 'en', name: { en: 'Saheeh International', bn: 'সহীহ ইন্টারন্যাশনাল' }, translator: 'Saheeh International', map: en },
  ];
  for (const [i, t] of tr.entries()) {
    if (!t.map.size) continue;
    await db.quranTranslation.create({ data: { id: t.id, language: t.language, name: t.name, translator: t.translator, source: 'Tanzil Project translations', sourceUrl: 'https://tanzil.net/trans/', licence: 'Tanzil translations: free for non-commercial use with attribution; check translator terms before commercial use', isDefault: true, sortOrder: i, status: 'REVIEW', count: t.map.size } });
    for (const part of chunk([...t.map.entries()], 1000)) await db.quranTranslationText.createMany({ data: part.map(([k, text]) => { const [s, a] = k.split(':').map(Number); return { translationId: t.id, surah: s, ayah: a, text }; }), skipDuplicates: true });
  }

  const words: any[] = [];
  for (const [k, v] of Object.entries(wbw)) {
    const [s, a] = k.split(':').map(Number);
    v.w.forEach((w, i) => { const m = morph.get(`${s}:${a}:${i + 1}`); words.push({ surah: s, ayah: a, position: i + 1, arabic: w.a, translit: w.t ?? '', bn: w.bn ?? '', en: w.en ?? '', root: m?.root ?? null, lemma: m?.lemma ?? null }); });
  }
  if (words.length) {
    await db.quranWordSet.create({ data: { id: 'qurancom-wbw', name: { en: 'Quran.com word by word (bn, en) + Quranic Arabic Corpus roots', bn: 'কুরআন.কম শব্দে শব্দে (বাংলা, ইংরেজি) + করপাস মূলধাতু' }, source: 'Quran.com API v4; Quranic Arabic Corpus 0.4', sourceUrl: 'https://quran.com ; https://corpus.quran.com', licence: 'Quran.com word data with attribution; Corpus morphology GNU GPL', status: 'REVIEW', count: words.length } });
    for (const part of chunk(words, 2000)) await db.quranWord.createMany({ data: part, skipDuplicates: true });
  }

  const reciters = [
    { id: 'alafasy', name: { en: 'Mishary Rashid Alafasy', bn: 'মিশারি রাশিদ আলাফাসি' }, baseUrl: 'https://everyayah.com/data/Alafasy_128kbps/{sss}{aaa}.mp3', isDefault: true, sortOrder: 0 },
    { id: 'abdulbasit', name: { en: 'Abdul Basit (Murattal)', bn: 'আবদুল বাসিত (মুরাত্তাল)' }, baseUrl: 'https://everyayah.com/data/Abdul_Basit_Murattal_192kbps/{sss}{aaa}.mp3', isDefault: false, sortOrder: 1 },
  ];
  for (const r of reciters) await db.reciter.create({ data: { ...r, style: 'MURATTAL', source: 'EveryAyah.com', sourceUrl: 'https://everyayah.com/recitations_ayat.html', licence: 'Free to stream from EveryAyah.com with attribution', status: 'REVIEW' } });

  await db.appConfig.upsert({ where: { key: 'quran.display' }, create: { key: 'quran.display', value: { view: 'AYAH', fontSize: 28, translation: 'auto', wordByWord: false, autoScroll: true, premium: [] } }, update: {} });
  console.log(`Quran imported: ${rows.length} ayahs, ${words.length} words, checksum ${sum.slice(0, 12)}`);
}

/** Tafsir notes for Juz Amma are reviewer-written content: seeded as drafts from the file when present. */
export async function phase3Tafsir(db: any) {
  const raw = read('tafsir-juz-amma.json.gz');
  if (!raw) return;
  const notes: { surah: number; ayah: number; bn: string; en: string; source: string }[] = JSON.parse(raw);
  for (const n of notes) {
    const key = { surah_ayah: { surah: n.surah, ayah: n.ayah } };
    if (await db.tafsirNote.findUnique({ where: key })) continue;
    await db.tafsirNote.create({ data: { surah: n.surah, ayah: n.ayah, text: { bn: n.bn, en: n.en }, source: n.source, status: 'REVIEW' } });
  }
}

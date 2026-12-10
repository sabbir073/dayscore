/**
 * Phase 3 M29 — Quran data helpers: parse import files, checksums, normalisation for search, hifz spacing.
 * Scripture is never generated or edited by code: only imported from licensed sources and edited by reviewers.
 */
import { createHash } from 'node:crypto';

export type AyahRow = { surah: number; ayah: number; text: string };

/** Tanzil "txt-2" format: `surah|ayah|text`, comment lines start with #. */
export function parsePipe(text: string): AyahRow[] {
  const out: AyahRow[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const m = /^(\d+)\|(\d+)\|(.*)$/.exec(line);
    if (m) out.push({ surah: Number(m[1]), ayah: Number(m[2]), text: m[3].trim() });
  }
  return out;
}

/** JSON import: [{surah, ayah, text}] or {"s:a": text}. */
export function parseJsonRows(v: unknown): AyahRow[] {
  if (Array.isArray(v)) return v.map((r: any) => ({ surah: Number(r.surah ?? r.chapter), ayah: Number(r.ayah ?? r.verse), text: String(r.text ?? '') })).filter((r) => r.surah && r.ayah);
  if (v && typeof v === 'object') return Object.entries(v as Record<string, string>).map(([k, text]) => { const [s, a] = k.split(':').map(Number); return { surah: s, ayah: a, text: String(text) }; }).filter((r) => r.surah && r.ayah);
  return [];
}

export const QURAN_AYAHS = 6236;

/** Checksum over the ordered text, so any change to any letter shows. */
export function checksum(rows: AyahRow[]) {
  const h = createHash('sha256');
  for (const r of [...rows].sort((a, b) => a.surah - b.surah || a.ayah - b.ayah)) h.update(`${r.surah}|${r.ayah}|${r.text}\n`);
  return h.digest('hex');
}

/** Count check: 6,236 ayahs, 114 surahs, each surah complete and in order. */
export function verifyCounts(rows: AyahRow[], perSurah: Map<number, number>) {
  const problems: string[] = [];
  if (rows.length !== QURAN_AYAHS) problems.push(`expected ${QURAN_AYAHS} ayahs, got ${rows.length}`);
  const got = new Map<number, number>();
  for (const r of rows) got.set(r.surah, (got.get(r.surah) ?? 0) + 1);
  for (const [s, n] of perSurah) if ((got.get(s) ?? 0) !== n) problems.push(`surah ${s}: expected ${n}, got ${got.get(s) ?? 0}`);
  const empty = rows.filter((r) => !r.text).length;
  if (empty) problems.push(`${empty} empty ayahs`);
  return problems;
}

/** Arabic without diacritics and with letter variants folded, for search "with or without harakat". */
export function plainArabic(s: string) {
  return s
    .replace(/[ؐ-ًؚ-ٰٟۖ-ۭ࣓-ࣿ]/g, '')
    .replace(/[آأإٱٲٳ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ـ/g, '')
    .replace(/[^ء-ي\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Quranic Arabic Corpus morphology (mustafa0x fork): `s:a:w:seg\tform\ttag\tfeatures`. Returns root and lemma per word. */
export function parseMorphology(text: string) {
  const out = new Map<string, { root?: string; lemma?: string }>();
  for (const line of text.split('\n')) {
    const [loc, , , feats] = line.split('\t');
    if (!feats) continue;
    const [s, a, w] = loc.split(':');
    const key = `${s}:${a}:${w}`;
    const cur = out.get(key) ?? {};
    const root = /ROOT:([^|]+)/.exec(feats)?.[1];
    const lemma = /LEM:([^|]+)/.exec(feats)?.[1];
    // the stem segment carries the root; prefixes only carry a lemma
    if (root && !cur.root) { cur.root = root; if (lemma) cur.lemma = lemma; }
    else if (lemma && !cur.lemma && !feats.includes('PREF') && !feats.includes('SUFF')) cur.lemma = lemma;
    out.set(key, cur);
  }
  return out;
}

// ---- Hifz spacing (Part 3.1): "মনে আছে" grows the gap, "আবার" brings it back to tomorrow --------------------------------
export const HIFZ_STEPS = [1, 2, 4, 7, 15, 30, 60, 120];
export function hifzNext(item: { stage: number; ease: number }, result: 'REMEMBERED' | 'AGAIN') {
  if (result === 'AGAIN') return { stage: Math.max(0, item.stage - 2), ease: Math.max(1.3, item.ease - 0.2), intervalDays: 1 };
  const stage = Math.min(HIFZ_STEPS.length - 1, item.stage + 1);
  return { stage, ease: Math.min(3, item.ease + 0.05), intervalDays: HIFZ_STEPS[stage] };
}

/** Beginner hifz ranges: Juz Amma, shortest surahs first (Part 3.2 "Plans & hifz"). */
export const JUZ_AMMA_ORDER = [1, 114, 113, 112, 111, 110, 109, 108, 107, 106, 105, 104, 103, 102, 101, 100, 99, 98, 97, 96, 95, 94, 93, 92, 91, 90, 89, 88, 87, 86, 85, 84, 83, 82, 81, 80, 79, 78];

/** Tanzil puts the basmala at the start of ayah 1 of every surah but 1 and 9; the reader shows it as a header instead. */
export function stripBasmala<T extends { surah: number; ayah: number; text: string }>(rows: T[]): T[] {
  const b = rows.find((r) => r.surah === 1 && r.ayah === 1)?.text;
  if (!b) return rows;
  const bp = plainArabic(b);
  // Some surahs spell it with a shadda (بِّسْمِ) after the previous surah's ending, so compare the plain letters of the first 4 words.
  return rows.map((r) => {
    if (r.ayah !== 1 || r.surah === 1) return r;
    const w = r.text.split(' ');
    return w.length > 4 && plainArabic(w.slice(0, 4).join(' ')) === bp ? { ...r, text: w.slice(4).join(' ') } : r;
  });
}

/** M29: the Quran import is exact (6,236 ayahs, every surah count, stable checksum) and hifz spacing behaves. */
import { strict as assert } from 'node:assert';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { gunzipSync } from 'node:zlib';
import { HIFZ_STEPS, QURAN_AYAHS, checksum, hifzNext, parseMorphology, parsePipe, plainArabic, stripBasmala, verifyCounts } from './quran-data';

const DIR = join(__dirname, '..', 'data', 'quran');
const gz = (f: string) => gunzipSync(readFileSync(join(DIR, f))).toString('utf8');
const have = existsSync(join(DIR, 'tanzil-uthmani.txt.gz'));

test('parsePipe skips comments and blank lines', () => {
  const rows = parsePipe('# header\n1|1|a b\n\n1|2|c\n');
  assert.deepEqual(rows, [{ surah: 1, ayah: 1, text: 'a b' }, { surah: 1, ayah: 2, text: 'c' }]);
});

test('verifyCounts reports a missing ayah', () => {
  const rows = [{ surah: 1, ayah: 1, text: 'x' }];
  assert.ok(verifyCounts(rows, new Map([[1, 7]])).length > 0);
});

test('checksum changes when one letter changes', () => {
  const a = [{ surah: 1, ayah: 1, text: 'بِسْمِ' }];
  assert.notEqual(checksum(a), checksum([{ ...a[0], text: 'بِسْمُ' }]));
});

test('plainArabic drops harakat so search works without them', () => {
  assert.equal(plainArabic('ٱلرَّحْمَـٰنِ'), plainArabic('الرحمن'));
});

test('hifz: remembered moves up a stage, again drops back and reviews tomorrow', () => {
  const up = hifzNext({ stage: 2, ease: 2.5 }, 'REMEMBERED');
  assert.equal(up.stage, 3); assert.equal(up.intervalDays, HIFZ_STEPS[3]);
  const back = hifzNext({ stage: 5, ease: 2.5 }, 'AGAIN');
  assert.equal(back.stage, 3); assert.equal(back.intervalDays, 1);
  assert.equal(hifzNext({ stage: 0, ease: 2.5 }, 'AGAIN').stage, 0);
});

test('Tanzil Uthmani file: 6,236 ayahs, basmala split off, words line up with word-by-word data', { skip: !have }, () => {
  const rows = stripBasmala(parsePipe(gz('tanzil-uthmani.txt.gz')));
  assert.equal(rows.length, QURAN_AYAHS);
  const per = new Map<number, number>();
  for (const r of rows) per.set(r.surah, (per.get(r.surah) ?? 0) + 1);
  assert.equal(per.size, 114); assert.equal(per.get(2), 286); assert.equal(per.get(108), 3);
  assert.deepEqual(verifyCounts(rows, per), []);
  assert.equal(rows.find((r) => r.surah === 2 && r.ayah === 1)!.text, 'الٓمٓ');
  assert.ok(plainArabic(rows.find((r) => r.surah === 9 && r.ayah === 1)!.text).startsWith(plainArabic('براءة')));
  const wbw = JSON.parse(gz('qurancom-wbw.json.gz'));
  assert.equal(Object.keys(wbw).length, QURAN_AYAHS);
  assert.equal(wbw['112:1'].w.length, 4);
  for (const t of ['tanzil-bn.bengali.txt.gz', 'tanzil-en.sahih.txt.gz']) assert.equal(parsePipe(gz(t)).length, QURAN_AYAHS);
  const m = parseMorphology(gz('quran-morphology.txt.gz'));
  assert.equal(m.get('1:2:1')?.root, 'حمد');
});

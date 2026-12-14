import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { join } from 'node:path';
import { adherence, baseGeneric, brandKey, cleanSchedule, distance, indexOf, match, parseGeneric, placeSlot } from './med-match';

const rows = gunzipSync(readFileSync(join(__dirname, '../data/drugs/dgda.tsv.gz'))).toString('utf8').split('\n').filter(Boolean).map((l, i) => { const [dar, brand, form, genericRaw, company] = l.split('\t'); return { id: `${dar}--${i}`, brand, form, genericRaw, company }; });
const index = indexOf(rows);

test('generic text of both registry styles is read', () => {
  assert.deepEqual(parseGeneric('Caffeine + Paracetamol  65 mg + 500 mg'), { generics: ['caffeine', 'paracetamol'], strength: '65 mg + 500 mg' });
  assert.deepEqual(parseGeneric('Paracetamol  500 mg').generics, ['paracetamol']);
  assert.deepEqual(parseGeneric('Paracetamol 500 mg + Caffeine 65 mg').generics, ['paracetamol', 'caffeine']);
  assert.equal(parseGeneric('Metformin Hydrochloride  500 mg/5 ml').strength, '500 mg/5 ml');
  assert.equal(baseGeneric('metformin hydrochloride'), 'metformin');
  assert.equal(baseGeneric('esomeprazole magnesium trihydrate'), 'esomeprazole');
});

test('brand keys drop strength and form, keep the variant apart', () => {
  assert.deepEqual(brandKey('Amphon -B 50 MG'), { key: 'amphonb', variant: '' });
  assert.deepEqual(brandKey('Napa Extra'), { key: 'napa', variant: 'extra' });
  assert.deepEqual(brandKey('Fexo 120'), { key: 'fexo', variant: '' });
  assert.deepEqual(brandKey('Comet XR 500'), { key: 'comet', variant: 'xr' });
});

test('letters a camera confuses cost less', () => {
  assert.ok(distance('sec1o', 'seclo', 1) <= 1);
  assert.ok(distance('napa', 'nexum', 1) > 1);
});

// F.6: text as read from 10 common strips (brand, generic line, maker, some with reading errors). Right product in the top 3 for at least 9.
const STRIPS: [string, string, RegExp, string][] = [
  ['Napa\nParacetamol BP 500 mg\nBeximco Pharmaceuticals Ltd', 'napa', /paracetamol/, '500'],
  ['Napa Extra\nParacetamol 500 mg + Caffeine 65 mg Tablet\nBEXIMCO', 'napa', /caffeine/, '500'],
  ['Sec1o 20\nOmeprazole BP 20 mg Capsule\nSquare', 'seclo', /omeprazole/, '20'],
  ['SERGEL 20\nEsomeprazole 20 mg\nHealthcare Pharmaceuticals', 'sergel', /esomeprazole/, '20'],
  ['Ace Plus\nParacetamol 500mg & Caffeine 65mg\nSquare', 'ace', /caffeine/, '500'],
  ['Monas 10\nMontelukast 10 mg Tablet\nThe ACME Laboratories', 'monas', /montelukast/, '10'],
  ['Fexo 120 Tablet\nFexofenadine Hydrochloride USP 120 mg', 'fexo', /fexofenadine/, '120'],
  ['Comet 500\nMetformin Hydrochloride BP 500 mg\nSQUARE', 'comet', /metformin/, '500'],
  ['Amdocal 5\nAmlodipine 5 mg Tablet\nBeximco', 'amdocal', /^amlodipine$/, '5'],
  ['Maxpr0 20\nEsomeprazo1e 20 mg\nRenata', 'maxpro', /esomeprazole/, '20'],
];

test('10 common strips: the right product is in the top three for at least 9', () => {
  let ok = 0; const miss: string[] = [];
  for (const [text, key, gen, num] of STRIPS) {
    const top = match(text, index, 3);
    const hit = top.some((m) => m.drug.key === key && gen.test(m.drug.generics.map(baseGeneric).join(' + ')) || (m.drug.key === key && m.drug.generics.some((g) => gen.test(baseGeneric(g))) && m.drug.nums.includes(num)));
    if (hit && top.some((m) => m.drug.key === key && m.drug.nums.includes(num))) ok++; else miss.push(`${key}: ${top.map((m) => `${m.drug.brand} ${m.drug.strength} ${m.score}`).join(' | ')}`);
  }
  assert.ok(ok >= 9, `only ${ok}/10\n${miss.join('\n')}`);
});

test('text with no medicine name finds nothing', () => {
  assert.equal(match('Keep out of reach of children\nStore below 30 C\nMfg date 2026', index).length, 0);
});

test('schedule keeps only what was picked and follows the meal', () => {
  const s = cleanSchedule({ slots: [{ key: 'MORNING', food: 'AFTER' }, { key: 'NIGHT', food: 'BEFORE' }, { time: '16:30' }, { key: 'X' }, { key: 'MORNING' }], days: 7, dose: '2 tablets' });
  assert.deepEqual(s.slots.map((x) => x.key), ['MORNING', 'NIGHT', 'T1630']);
  assert.equal(s.days, 7);
  assert.equal((s as any).dose, undefined);
  assert.deepEqual(placeSlot(s.slots[0]), { anchor: 'BREAKFAST', offsetMin: 30, time: null });
  assert.deepEqual(placeSlot(s.slots[1]), { anchor: 'DINNER', offsetMin: -30, time: null });
  assert.deepEqual(placeSlot(s.slots[2]), { anchor: 'CLOCK', offsetMin: 0, time: '16:30' });
});

test('adherence counts taken over planned', () => {
  assert.deepEqual(adherence([{ status: 'DONE' }, { status: 'DONE_LATE' }, { status: 'RESTED' }], 5), { taken: 2, skipped: 1, missed: 2, planned: 5, percent: 40 });
  assert.equal(adherence([], 0).percent, null);
});

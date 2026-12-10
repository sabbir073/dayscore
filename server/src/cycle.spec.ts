/** M30 acceptance (Part 4.6): logging and prediction with regular and irregular cycles, faith pause, qada and privacy. */
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { addDays } from './common';
import { CycleEntry, cleanPrefs, isPeriodDay, pausable, periodDaysBetween, periods, phaseOn, predict, qadaApply, redFlags, stats } from './cycle-engine';

const P = (o: any = {}) => cleanPrefs({ periodLength: 5, cycleLength: 28, ...o });
/** Starts every `len` days from `first`, each with an end after `bleed` days. */
const history = (first: string, len: number | number[], n: number, bleed = 5): CycleEntry[] => {
  const out: CycleEntry[] = [];
  let d = first;
  for (let i = 0; i < n; i++) {
    out.push({ date: d, start: true, flow: 'MEDIUM' });
    out.push({ date: addDays(d, bleed - 1), end: true });
    d = addDays(d, Array.isArray(len) ? len[i % len.length] : len);
  }
  return out;
};
const RED = new Set(['VERY_HEAVY', 'SEVERE_PAIN', 'BLEED_AFTER_MENOPAUSE']);

test('1. settings are clamped: cycle 21-45, period 2-10', () => {
  assert.deepEqual(cleanPrefs({ cycleLength: 60, periodLength: 1 }), { lastStart: null, periodLength: 2, cycleLength: 45, irregular: false });
  assert.equal(cleanPrefs({ cycleLength: 10 }).cycleLength, 21);
});

test('2. a start and an end make one period', () => {
  const ps = periods([{ date: '2026-11-01', start: true }, { date: '2026-11-05', end: true }], P(), '2026-11-20');
  assert.deepEqual(ps.map((p) => [p.start, p.end]), [['2026-11-01', '2026-11-05']]);
});

test('3. flow without a start counts as a start', () => {
  const ps = periods([{ date: '2026-11-03', flow: 'LIGHT' }, { date: '2026-11-04', flow: 'HEAVY' }], P(), '2026-11-20');
  assert.equal(ps[0].start, '2026-11-03');
});

test('4. the setup date seeds a period when nothing was logged', () => {
  const ps = periods([], P({ lastStart: '2026-11-10' }), '2026-11-20');
  assert.equal(ps.length, 1); assert.equal(ps[0].end, '2026-11-14');
});

test('5. regular 28-day cycle: average 28, window about +/- 2 days', () => {
  const ps = periods(history('2026-06-01', 28, 6), P(), '2026-11-20');
  const st = stats(ps, P());
  assert.equal(st.avg, 28); assert.equal(st.irregular, false);
  const pr = predict(ps, P(), '2026-11-20')!;
  const last = ps.at(-1)!.start;
  assert.equal(pr.expected, addDays(last, 28));
  assert.equal(pr.from, addDays(pr.expected, -2)); assert.equal(pr.to, addDays(pr.expected, 2));
  assert.equal(pr.reliable, true);
});

test('6. a 21-day cycle predicts 21 days ahead and has a mid-cycle around day 7', () => {
  const prefs = P({ cycleLength: 21, periodLength: 4 });
  const ps = periods(history('2026-08-01', 21, 5, 4), prefs, '2026-11-15');
  const last = ps.at(-1)!.start;
  assert.equal(predict(ps, prefs, addDays(last, 5))!.expected, addDays(last, 21));
  assert.equal(phaseOn(ps, prefs, addDays(last, 7)).phase, 'MID');
  assert.equal(phaseOn(ps, prefs, addDays(last, 15)).phase, 'LUTEAL');
});

test('7. a 45-day cycle predicts 45 days ahead and is follicular on day 20', () => {
  const prefs = P({ cycleLength: 45 });
  const ps = periods(history('2026-01-05', 45, 6), prefs, '2026-11-01');
  const last = ps.at(-1)!.start;
  assert.equal(stats(ps, prefs).avg, 45);
  assert.equal(predict(ps, prefs, addDays(last, 10))!.expected, addDays(last, 45));
  assert.equal(phaseOn(ps, prefs, addDays(last, 20)).phase, 'FOLLICULAR');
  assert.equal(phaseOn(ps, prefs, addDays(last, 31)).phase, 'MID');
});

test('8. with no history the setting is used (28 days)', () => {
  const prefs = P({ lastStart: '2026-11-01' });
  assert.equal(predict(periods([], prefs, '2026-11-10'), prefs, '2026-11-10')!.expected, '2026-11-29');
});

test('9. irregular and not enough logs: learning, no prediction', () => {
  const prefs = P({ irregular: true, lastStart: '2026-11-01' });
  const ps = periods([], prefs, '2026-11-10');
  assert.equal(predict(ps, prefs, '2026-11-10'), null);
  assert.equal(phaseOn(ps, prefs, '2026-11-10').phase, 'UNKNOWN');
  assert.equal(phaseOn(ps, prefs, '2026-11-02').phase, 'PERIOD');
});

test('10. irregular logs give a wider window and are not "reliable"', () => {
  const ps = periods(history('2026-03-01', [24, 38, 27, 41, 30], 7), P(), '2026-11-30');
  const st = stats(ps, P());
  assert.equal(st.irregular, true);
  const pr = predict(ps, P(), ps.at(-1)!.start)!;
  assert.ok(pr && pr.reliable === false);
  assert.ok((Date.parse(pr.to) - Date.parse(pr.from)) / 864e5 >= 8);
});

test('11. irregular setting learns once two cycles are logged', () => {
  const prefs = P({ irregular: true });
  const ps = periods(history('2026-08-01', [33, 26], 3), prefs, '2026-11-01');
  assert.ok(predict(ps, prefs, '2026-10-05'));
});

test('12. cycles far apart (a missed log) do not wreck the average', () => {
  const ps = periods([...history('2026-01-01', 28, 3), ...history('2026-07-01', 28, 3)], P(), '2026-10-01');
  assert.equal(stats(ps, P()).avg, 28);
});

test('13. a logged period day is a period day; the next week is not', () => {
  const ps = periods([{ date: '2026-12-01', start: true }], P(), '2026-12-02');
  assert.equal(isPeriodDay(ps, '2026-12-02'), true);
  assert.equal(phaseOn(ps, P(), '2026-12-02').phase, 'PERIOD');
  assert.equal(isPeriodDay(ps, '2026-12-08'), false);
});

test('14. an end logged early shortens the period', () => {
  const ps = periods([{ date: '2026-12-01', start: true }, { date: '2026-12-03', end: true }], P(), '2026-12-10');
  assert.equal(isPeriodDay(ps, '2026-12-04'), false);
});

test('15. red flags: bleeding over 7 days, 90 days without a period, red chips', () => {
  const long: CycleEntry[] = [{ date: '2026-12-01', start: true }, ...Array.from({ length: 8 }, (_, i) => ({ date: addDays('2026-12-02', i), flow: 'LIGHT' as const }))];
  assert.ok(redFlags(long, periods(long, P(), '2026-12-10'), '2026-12-10', { redCodes: RED }).includes('LONG_BLEED'));
  const old = periods([{ date: '2026-08-01', start: true }], P(), '2026-11-05');
  assert.ok(redFlags([], old, '2026-11-05', { redCodes: RED }).includes('NO_PERIOD_90'));
  assert.ok(!redFlags([], old, '2026-11-05', { redCodes: RED, pregnant: true }).includes('NO_PERIOD_90'));
  const chip: CycleEntry[] = [{ date: '2026-12-09', flow: 'HEAVY', symptoms: ['VERY_HEAVY', 'CRAMPS'] }];
  assert.deepEqual(redFlags(chip, periods(chip, P(), '2026-12-10'), '2026-12-10', { redCodes: RED }), ['VERY_HEAVY']);
});

test('16. late beyond the window: phase unknown, never a guess', () => {
  const ps = periods(history('2026-06-01', 28, 4), P(), '2026-11-30');
  const last = ps.at(-1)!.start;
  assert.equal(phaseOn(ps, P(), addDays(last, 33)).phase, 'UNKNOWN');
  assert.ok(predict(ps, P(), addDays(last, 33))!.late > 0);
});

test('17. faith pause: salah and fasting tasks only, other traditions only when asked', () => {
  const opt = { faith: true, other: false };
  assert.ok(pausable({ templateId: 'tpl_fajr', title: { en: 'Fajr prayer' }, category: 'FAITH' }, opt));
  assert.ok(pausable({ title: { bn: 'রোজা রাখা', en: 'Keep the fast' }, category: 'FAITH' }, opt));
  assert.ok(!pausable({ templateId: 'tpl_quran', title: { en: 'Read the Qur’an' }, category: 'FAITH' }, opt));
  assert.ok(!pausable({ title: { en: 'Morning prayer' }, category: 'FITNESS' }, opt));
  assert.ok(!pausable({ templateId: 'tpl_puja', title: { en: 'Puja' }, category: 'FAITH' }, { faith: false, other: false }));
  assert.ok(pausable({ templateId: 'tpl_puja', title: { en: 'Puja' }, category: 'FAITH' }, { faith: false, other: true }));
});

test('18. qada counter adds, clears one at a time and never goes negative', () => {
  let q = { owed: 0, made: 0 };
  q = qadaApply(q, 'ADD', 6); assert.deepEqual(q, { owed: 6, made: 0 });
  q = qadaApply(q, 'MADE'); q = qadaApply(q, 'MADE'); assert.deepEqual(q, { owed: 4, made: 2 });
  q = qadaApply(q, 'UNDO'); assert.deepEqual(q, { owed: 5, made: 1 });
  q = qadaApply(q, 'SET', 0); q = qadaApply(q, 'MADE'); assert.deepEqual(q, { owed: 0, made: 1 });
  assert.equal(qadaApply(q, 'SET', -3).owed, 0);
});

test('19. Ramadan qada counts the period days inside Ramadan', () => {
  const ps = periods([{ date: '2026-02-25', start: true }, { date: '2026-03-01', end: true }], P(), '2026-03-20');
  assert.equal(periodDaysBetween(ps, '2026-02-18', '2026-03-19'), 5);
});

test('20. privacy: cycle data is not in admin tables, user lists, circles or share cards', () => {
  const src = (f: string) => readFileSync(join(__dirname, '..', 'src', f), 'utf8');
  for (const f of ['admin.ts', 'api-social.ts', 'share.ts', 'review.ts']) {
    assert.ok(!/cycleSettings|cycleLog|qadaFast/.test(src(f)), `${f} must not read personal cycle tables`);
  }
  assert.ok(!/cycle/i.test(src('admin.ts').match(/users[\s\S]{0,3000}/)?.[0] ?? ''), 'admin user list has no cycle field');
});

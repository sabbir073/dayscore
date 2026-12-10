/** M32 acceptance (Part 6.5): WHO percentiles, EPI dates, the 4 alert cases and access to a child's record. */
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { test } from 'node:test';
import { DAYS_PER_MONTH, Tables, ageForChart, alerts, evaluate, lmsAt, linesCrossedDown, milestoneConcern, nextCheck, percentile, vaccineStatus, zScore } from './growth-engine';
import { canManageChild } from './family-perms';
import { childAccessFor } from './kids-access';

const dir = join(__dirname, '..', 'data', 'growth');
const raw = JSON.parse(gunzipSync(readFileSync(join(dir, 'who-growth.json.gz'))).toString());
const tables: Tables = { ...raw.standards };
for (const [k, v] of Object.entries(raw.reference)) tables[`ref_${k}`] = v as any;
const checks = JSON.parse(readFileSync(join(dir, 'who-check.json'), 'utf8'));

test(`WHO percentiles: ${checks.length} published values within 1 percentile point`, () => {
  assert.ok(checks.length >= 30);
  for (const c of checks) {
    const key = c.ind;
    const t = tables[key][c.sex];
    const x = c.unit === 'month' ? Math.round(c.x * DAYS_PER_MONTH) : c.x;
    const lms = lmsAt(t, x)!;
    // WHO prints these values rounded to 0.1, so the value stands for anything within +/-0.05 of it
    const lo = percentile(zScore(c.value - 0.05, lms, key)), hi = percentile(zScore(c.value + 0.05, lms, key));
    assert.ok(c.pct >= lo - 1 && c.pct <= hi + 1, `${key} ${c.sex} x=${c.x} value=${c.value} expected P${c.pct} got ${lo}-${hi}`);
  }
});

test('known WHO value: girl 279 days, 8.9 kg is about the 73rd percentile', () => {
  const p = evaluate(tables, 'female', 279, { date: '2026-01-01', weightKg: 8.9 }).find((x) => x.indicator === 'wfa')!;
  assert.ok(Math.abs(p.pct - 72.6) < 0.6, String(p.pct));
});

test('5-19 reference is used after 5 years', () => {
  const pts = evaluate(tables, 'male', Math.round(8 * 365.25), { date: '2026-01-01', weightKg: 25.4, heightCm: 127.3 });
  assert.ok(pts.find((p) => p.indicator === 'hfa'));
  assert.ok(pts.find((p) => p.indicator === 'bfa'));
  assert.ok(!pts.find((p) => p.indicator === 'hcfa'));
  const h = pts.find((p) => p.indicator === 'hfa')!;
  assert.ok(h.pct > 40 && h.pct < 60, `median-ish height gives ${h.pct}`);
});

test('restricted z beyond 3 SD for weight', () => {
  const lms = lmsAt(tables.wfa.male, 365)!;
  const z = zScore(20, lms, 'wfa');
  assert.ok(z > 3 && z < 12);
});

test('corrected age for a premature baby until 24 months', () => {
  assert.equal(ageForChart(120, 32), 64);
  assert.equal(ageForChart(800, 32), 800);
  assert.equal(ageForChart(120, 39), 120);
});

const rules = [
  { id: 'r1', code: 'BELOW_P3', indicators: ['wfa', 'hfa'], params: {}, message: {} },
  { id: 'r2', code: 'ABOVE_P97', indicators: ['wfa', 'bfa'], params: {}, message: {} },
  { id: 'r3', code: 'CROSS_DOWN', indicators: ['wfa'], params: { lines: 2 }, message: {} },
  { id: 'r4', code: 'NO_GAIN', indicators: ['wfa'], params: { maxAgeDays: 365 }, message: {} },
  { id: 'r5', code: 'HEAD_OUT', indicators: ['hcfa'], params: {}, message: {} },
];
const hist = (rs: [number, number, number?][]) => rs.map(([age, w, hc]) => ({ ageDays: age, weightKg: w, points: evaluate(tables, 'male', age, { date: '', weightKg: w, headCm: hc }) }));

test('alert: below 3rd percentile', () => assert.ok(alerts(rules, hist([[180, 5.6]])).some((a) => a.code === 'BELOW_P3')));
test('alert: above 97th percentile', () => assert.ok(alerts(rules, hist([[180, 10.4]])).some((a) => a.code === 'ABOVE_P97')));
test('alert: crossing two percentile lines down', () => {
  assert.ok(alerts(rules, hist([[120, 7.4], [240, 7.6]])).some((a) => a.code === 'CROSS_DOWN'));
  assert.ok(!alerts(rules, hist([[120, 6.4], [240, 8.0]])).some((a) => a.code === 'CROSS_DOWN'));
  assert.equal(linesCrossedDown(0.5, -1.2), 2);
});
test('alert: no weight gain over two readings for an infant', () => {
  assert.ok(alerts(rules, hist([[150, 6.8], [180, 6.8], [210, 6.7]])).some((a) => a.code === 'NO_GAIN'));
  assert.ok(!alerts(rules, hist([[150, 6.8], [180, 7.1], [210, 7.4]])).some((a) => a.code === 'NO_GAIN'));
});
test('alert: head circumference out of range', () => assert.ok(alerts(rules, hist([[180, 7.9, 38.5]])).some((a) => a.code === 'HEAD_OUT')));
test('a normal child raises no alert', () => assert.equal(alerts(rules, hist([[150, 6.9, 42.2], [180, 7.6, 43.2], [210, 8.1, 44.0]])).length, 0));

test('EPI list is generated from the birth date', () => {
  const birth = '2026-10-01';
  assert.deepEqual(vaccineStatus(birth, 42, 28, '2026-11-12'), { due: '2026-11-12', status: 'DUE' });
  assert.deepEqual(vaccineStatus(birth, 42, 28, '2026-12-20'), { due: '2026-11-12', status: 'OVERDUE' });
  assert.deepEqual(vaccineStatus(birth, 270, 28, '2026-12-20'), { due: '2027-06-28', status: 'UPCOMING' });
  assert.equal(vaccineStatus(birth, 0, 14, '2026-12-20', '2026-10-01').status, 'GIVEN');
});

test('growth check reminders: monthly, quarterly, half-yearly', () => {
  assert.equal(nextCheck(100, '2026-12-01', '2026-12-09'), '2026-12-31');
  assert.equal(nextCheck(800, '2026-12-01', '2026-12-09'), '2027-03-02');
  assert.equal(nextCheck(2500, '2026-12-01', '2026-12-09'), '2027-06-01');
});

test('milestones: suggest a talk only two months after the band with several open', () => {
  const items = [{ band: 12, done: false }, { band: 12, done: false }, { band: 12, done: true }, { band: 15, done: false }];
  assert.deepEqual(milestoneConcern(13, items), []);
  assert.deepEqual(milestoneConcern(14, items), [12]);
});

test('access: a family adult without permission cannot open the chart', () => {
  const child = { id: 'c1', parentUserId: 'dad' };
  assert.equal(childAccessFor('dad', child, null), true);
  const fam = (role: string, userId: string, permissions: any = {}) => ({ child: { role: 'CHILD', childId: 'c1' }, me: { id: 'm', role, userId, permissions } });
  assert.equal(childAccessFor('aunt', child, fam('ADULT', 'aunt')), false);
  assert.equal(childAccessFor('mum', child, fam('ADULT', 'mum', { children: true })), true);
  assert.equal(childAccessFor('owner', child, fam('OWNER', 'owner')), true);
  assert.equal(childAccessFor('teen', child, fam('TEEN', 'teen', { children: true })), false);
  assert.equal(childAccessFor('stranger', child, null), false);
  assert.equal(canManageChild({ id: 'x', role: 'ADULT', userId: 'aunt' }, child), false);
});

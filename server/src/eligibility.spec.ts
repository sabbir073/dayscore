import { test } from 'node:test';
import assert from 'node:assert/strict';
import { audienceOfText, eligible, fits, keepFitting, Who } from './eligibility';
import { resolveAll, FlagRow } from './features';
import { registry } from './seed/p3/registry';
import { routines, programs2 } from './seed/p2/routines';
import { activities } from './seed/p2/activities';

/** Part K.5 test personas (the facts eligibility reads). */
const P: Record<number, Who> = {
  1: { sex: 'MALE', ageBand: '18-29', religion: 'ISLAM' },
  2: { sex: 'FEMALE', ageBand: '18-29', religion: 'ISLAM' },
  3: { sex: 'MALE', ageBand: '30-44', religion: 'HINDUISM', conditions: ['HYPERTENSION'] },
  4: { sex: 'FEMALE', ageBand: '30-44', pregnant: true, hasChildren: true, religion: 'ISLAM' },
  5: { sex: 'MALE', ageBand: '65+', religion: 'ISLAM', conditions: ['DIABETES_T2'] },
  6: { sex: 'FEMALE', ageBand: '45-64', religion: null, conditions: ['HYPOTHYROID'] },
  7: { sex: 'MALE', ageBand: '18-29', religion: 'ISLAM' },
  8: { sex: 'FEMALE', ageBand: '18-29', religion: 'ISLAM' },
  9: { sex: 'MALE', ageBand: '13-17', religion: 'ISLAM' },
  10: { sex: 'FEMALE', ageBand: '65+', hasChildren: true, religion: 'ISLAM', conditions: ['ARTHRITIS'] },
  11: { sex: 'MALE', ageBand: '30-44', religion: 'BUDDHISM' },
  12: { sex: null, ageBand: '30-44', religion: 'CHRISTIANITY', conditions: ['FATTY_LIVER'] },
};
const men = [1, 3, 5, 7, 9, 11];
const rows = new Map(registry.map((r) => [r.key, { ...r, rolloutPercent: 100, targeting: null, schedule: null, killSwitch: false, testers: [], enabled: true, updatedAt: new Date(), updatedBy: null, reason: null, state: 'ON' } as unknown as FlagRow]));

test('eligibility:matrix no male persona gets cycle, pregnancy or women-only modules', () => {
  for (const i of men) {
    const m = resolveAll(rows, { id: `p${i}`, who: P[i] });
    for (const k of Object.keys(m)) if (/^health\.cycle|^pregnan|^postpartum|^fitness\.women/.test(k)) assert.equal(m[k], 'OFF', `persona ${i} ${k}`);
  }
  assert.equal(resolveAll(rows, { id: 'p2', who: P[2] })['health.cycle'], 'ON');
});

test('eligibility:matrix children modules only for parents; "prefer not to say" opts in by hand', () => {
  assert.equal(resolveAll(rows, { id: 'p1', who: P[1] })['kids.growth'], 'OFF');
  assert.equal(resolveAll(rows, { id: 'p4', who: P[4] })['kids.growth'], 'ON');
  assert.equal(eligible('health.cycle', P[12]), false);
  assert.equal(eligible('health.cycle', P[12], undefined, { 'health.cycle': true }), true);
});

test('eligibility:matrix content lists and search drop women-only rows for men', () => {
  const titles = [...routines.map((r: any) => `${r.slug} ${JSON.stringify(r.title)}`), ...programs2.map((p: any) => `${p.slug} ${JSON.stringify(p.title)}`), ...activities.map((a: any) => `${a.slug} ${JSON.stringify(a.name)}`)];
  const female = titles.filter((t) => audienceOfText(t)?.sex === 'FEMALE');
  assert.ok(female.length > 0, 'seed has women-only rows to test');
  for (const i of men) assert.equal(keepFitting(P[i], female, (t) => t).length, 0, `persona ${i}`);
  assert.equal(keepFitting(P[2], female, (t) => t).length, female.length);
  assert.equal(fits(P[9], { adultsOnly: true }), false);
});

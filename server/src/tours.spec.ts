import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildRoadmap, settle } from './api-tours';

test('tour split: fewest transfers settle every balance to zero', () => {
  const plan = settle([{ id: 'a', net: 4100 }, { id: 'b', net: 5900 }, { id: 'c', net: -700 }, { id: 'd', net: -3100 }, { id: 'e', net: -3100 }, { id: 'f', net: -3100 }]);
  const after = new Map([['a', 4100], ['b', 5900], ['c', -700], ['d', -3100], ['e', -3100], ['f', -3100]]);
  for (const p of plan) { after.set(p.from, after.get(p.from)! + p.amount); after.set(p.to, after.get(p.to)! - p.amount); }
  assert.ok([...after.values()].every((v) => v === 0));
  assert.ok(plan.length <= 5);
  assert.deepEqual(settle([{ id: 'a', net: 0 }]), []);
});

test('tour roadmap: fixed-day spots stay on their day, the rest spread, sorted by time, capped at the tour length', () => {
  const s = (t: string, day?: number) => ({ title: { en: t, bn: t }, kind: 'SEE', time: t, ...(day ? { day } : {}) });
  const r = buildRoadmap([s('09:00', 1), s('08:00', 1), s('10:00', 3), s('11:00'), s('12:00')], 2);
  assert.equal(r.length, 2);
  assert.deepEqual(r[0].items.map((i) => i.time), ['08:00', '09:00', '11:00']);
  assert.deepEqual(r[1].items.map((i) => i.time), ['10:00', '12:00']);
});

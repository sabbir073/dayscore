import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Person, cleanStep, fitsRules, funnel, isLive, mayShow, pickOne, variantFor } from './popup-rules';

const person = (over: Partial<Person> = {}): Person => ({ id: 'u1', who: { sex: 'FEMALE', religion: 'ISLAM', conditions: [] }, plan: 'FREE', platform: 'android', appVersion: '1.4.3', locale: 'bn', daysOld: 2, used: new Set(), ...over });

test('L.1 acceptance: new female users with the Islam theme see it, a male user never does', () => {
  const rules = { sex: 'FEMALE' as const, religions: ['ISLAM'], newDays: 7 };
  assert.equal(fitsRules(person(), rules), true);
  assert.equal(fitsRules(person({ who: { sex: 'MALE', religion: 'ISLAM' } }), rules), false);
  assert.equal(fitsRules(person({ who: { sex: 'FEMALE', religion: 'HINDUISM' } }), rules), false);
  assert.equal(fitsRules(person({ daysOld: 30 }), rules), false);
});

test('segments: plan, version, platform, language, used features, gym place', () => {
  assert.equal(fitsRules(person(), { plan: 'PREMIUM' }), false);
  assert.equal(fitsRules(person({ plan: 'PREMIUM' }), { plan: 'FREE' }), false);
  assert.equal(fitsRules(person(), { minVersion: '1.5.0' }), false);
  assert.equal(fitsRules(person({ platform: 'web', appVersion: null }), { minVersion: '1.5.0' }), true);
  assert.equal(fitsRules(person(), { platforms: ['ios'] }), false);
  assert.equal(fitsRules(person(), { languages: ['bn'] }), true);
  assert.equal(fitsRules(person({ used: new Set(['gym']) }), { notUsed: ['gym'] }), false);
  assert.equal(fitsRules(person(), { used: ['med'] }), false);
  assert.equal(fitsRules(person({ place: 'BOTH' }), { place: 'GYM' }), true);
  assert.equal(fitsRules(person(), { place: 'GYM' }), false);
});

test('status and dates', () => {
  const now = new Date('2026-12-15T10:00:00Z');
  assert.equal(isLive({ status: 'DRAFT' }, now), false);
  assert.equal(isLive({ status: 'LIVE' }, now), true);
  assert.equal(isLive({ status: 'LIVE', endAt: new Date('2026-12-14T00:00:00Z') }, now), false);
  assert.equal(isLive({ status: 'SCHEDULED', startAt: new Date('2026-12-16T00:00:00Z') }, now), false);
  assert.equal(isLive({ status: 'SCHEDULED', startAt: new Date('2026-12-15T09:00:00Z') }, now), true);
  assert.equal(isLive({ status: 'PAUSED' }, now), false);
});

test('how often', () => {
  assert.equal(mayShow({ kind: 'ONCE' }, null, '2026-12-15'), true);
  assert.equal(mayShow({ kind: 'ONCE' }, { count: 1, lastAt: '2026-12-01' }, '2026-12-15'), false);
  assert.equal(mayShow({ kind: 'DAILY' }, { count: 3, lastAt: '2026-12-15' }, '2026-12-15'), false);
  assert.equal(mayShow({ kind: 'DAILY' }, { count: 3, lastAt: '2026-12-14' }, '2026-12-15'), true);
  assert.equal(mayShow({ kind: 'EVERY_N_DAYS', n: 3 }, { count: 1, lastAt: '2026-12-13' }, '2026-12-15'), false);
  assert.equal(mayShow({ kind: 'EVERY_N_DAYS', n: 3 }, { count: 1, lastAt: '2026-12-12' }, '2026-12-15'), true);
  assert.equal(mayShow({ kind: 'MAX_TOTAL', n: 2 }, { count: 2, lastAt: '2026-12-10' }, '2026-12-15'), false);
});

test('one at a time, higher priority first, at most 2 a day', () => {
  const list = [{ id: 'a', priority: 3 }, { id: 'b', priority: 9 }, { id: 'c', priority: 5 }];
  assert.equal(pickOne(list, {}, '2026-12-15', 0)?.id, 'b');
  assert.equal(pickOne(list, { b: { count: 1, lastAt: '2026-12-15' } }, '2026-12-15', 1)?.id, 'c');
  assert.equal(pickOne(list, {}, '2026-12-15', 2), null);
});

test('A/B split is stable, close to the split, and a winner takes all', () => {
  const ab = { variants: [{ key: 'A', percent: 50 }, { key: 'B', percent: 50 }] };
  assert.equal(variantFor('u1', 'p1', ab), variantFor('u1', 'p1', ab));
  let b = 0;
  for (let i = 0; i < 2000; i++) if (variantFor(`user${i}`, 'p1', ab) === 'B') b++;
  assert.ok(b > 850 && b < 1150, String(b));
  assert.equal(variantFor('u1', 'p1', { ...ab, winner: 'B' }), 'B');
  assert.equal(variantFor('u1', 'p1', null), 'A');
});

test('steps are cleaned: two buttons, https links only, tip keeps its element', () => {
  const s = cleanStep({ kind: 'TIP', uiKey: 'home.done', content: { title: { bn: 'শিরোনাম', en: 'Title' } }, buttons: [{ label: { en: 'Go' }, action: 'LINK', value: 'http://x.test' }, { label: { en: 'Next' }, action: 'NEXT' }, { label: { en: 'Close' }, action: 'CLOSE' }, { label: { en: '4' } }] }, 1);
  assert.equal(s.uiKey, 'home.done');
  assert.deepEqual(s.buttons.map((b: any) => b.action), ['NEXT']);
  assert.equal(cleanStep({ kind: 'MODAL', uiKey: 'x' }, 0).uiKey, null);
});

test('funnel counts people, not taps', () => {
  const f = funnel([
    { userId: 'a', variant: 'A', step: 0, action: 'SHOWN' }, { userId: 'a', variant: 'A', step: 0, action: 'SHOWN' }, { userId: 'a', variant: 'A', step: 1, action: 'SHOWN' }, { userId: 'a', variant: 'A', step: 2, action: 'SHOWN' }, { userId: 'a', variant: 'A', step: 2, action: 'DONE' },
    { userId: 'b', variant: 'A', step: 0, action: 'SHOWN' }, { userId: 'b', variant: 'A', step: 0, action: 'CLOSED' }, { userId: 'b', variant: 'A', step: 0, action: 'BUTTON', meta: 'Later' },
  ], 3);
  assert.deepEqual(f.A, { shown: 2, steps: [2, 1, 1], buttons: { Later: 1 }, closedEarly: 1, done: 1 });
});

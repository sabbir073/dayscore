import { test } from 'node:test';
import assert from 'node:assert/strict';
import { minutesOf, situationOf, storiesFor, storyOfDay, wisdomOfDay } from './stories';

const S = [
  { id: 'a', religionCode: 'ALL', sortOrder: 1 }, { id: 'i1', religionCode: 'ISLAM', sortOrder: 2 }, { id: 'h1', religionCode: 'HINDUISM', sortOrder: 3 }, { id: 'i2', religionCode: 'ISLAM', sortOrder: 4 },
];

test('stories: a person sees general stories and those of their own faith only', () => {
  assert.deepEqual(storiesFor(S, 'ISLAM').map((s) => s.id), ['a', 'i1', 'i2']);
  assert.deepEqual(storiesFor(S, 'HINDUISM').map((s) => s.id), ['a', 'h1']);
  assert.deepEqual(storiesFor(S, null).map((s) => s.id), ['a']);
});

test('stories: today\'s story is stable for the day, unread first, and starts again when all are read', () => {
  const d = '2026-12-15';
  const first = storyOfDay(S, 'ISLAM', [], d)!;
  assert.equal(storyOfDay(S, 'ISLAM', [], d)!.id, first.id);
  const next = storyOfDay(S, 'ISLAM', [first.id], d)!;
  assert.notEqual(next.id, first.id);
  assert.ok(storyOfDay(S, 'ISLAM', ['a', 'i1', 'i2'], d));
  assert.equal(storyOfDay([], 'ISLAM', [], d), null);
  assert.ok(!['h1'].includes(storyOfDay(S, 'ISLAM', [], '2026-12-16')!.id));
});

test('wisdom: health comes first, then recovery, exams, then three missed items', () => {
  assert.equal(situationOf({ sick: true, pregnant: true, missedYesterday: 9 }), 'SICK');
  assert.equal(situationOf({ pregnant: true, recovery: true }), 'PREGNANT');
  assert.equal(situationOf({ recovery: true, examSoon: true }), 'RECOVERY');
  assert.equal(situationOf({ examSoon: true, missedYesterday: 5 }), 'EXAM');
  assert.equal(situationOf({ missedYesterday: 3 }), 'MISSED');
  assert.equal(situationOf({ missedYesterday: 2 }), 'ANY');
});

test('wisdom: a card matches the situation and the faith, and falls back to the general set', () => {
  const C = [
    { id: 'g-any', religionCode: null, situation: 'ANY', sortOrder: 1 }, { id: 'g-sick', religionCode: null, situation: 'SICK', sortOrder: 2 },
    { id: 'i-missed', religionCode: 'ISLAM', situation: 'MISSED', sortOrder: 3 }, { id: 'h-exam', religionCode: 'HINDUISM', situation: 'EXAM', sortOrder: 4 },
  ];
  assert.equal(wisdomOfDay(C, 'ISLAM', 'SICK', '2026-12-15')!.id, 'g-sick');
  assert.equal(wisdomOfDay(C, 'ISLAM', 'MISSED', '2026-12-15')!.id, 'i-missed');
  assert.equal(wisdomOfDay(C, 'HINDUISM', 'MISSED', '2026-12-15')!.id, 'g-any');
  assert.equal(wisdomOfDay(C, null, 'EXAM', '2026-12-15')!.id, 'g-any');
  assert.equal(wisdomOfDay([], null, 'ANY', '2026-12-15'), null);
});

test('stories: reading time comes from the words', () => {
  assert.equal(minutesOf('one two three'), 1);
  assert.equal(minutesOf(Array(400).fill('w').join(' ')), 2);
});

import { tripOn } from './travel';
test('travel mode: the trip day is counted from the start date, and only inside the trip', () => {
  const T = [{ id: 't1', title: 'Cox', destination: "Cox's Bazar", placeSlug: 'coxsbazar', startDate: '2026-12-20', endDate: '2026-12-23' }];
  assert.equal(tripOn(T, '2026-12-19'), null);
  assert.deepEqual([tripOn(T, '2026-12-20')!.day, tripOn(T, '2026-12-23')!.day, tripOn(T, '2026-12-20')!.days], [1, 4, 4]);
  assert.equal(tripOn(T, '2026-12-24'), null);
  assert.equal(tripOn([...T, { ...T[0], id: 't2', startDate: '2026-12-22', endDate: '2026-12-22' }], '2026-12-22')!.id, 't2');
});

import { quietRoutes } from './needs';
test('menus: a module with no use yet moves to More, and comes back when it is needed', () => {
  const base = { medicines: 0, trips: 0, children: false, hasFaith: false, female: false, age: 30, pregnancyOn: false, pregnancyMember: false, family: false };
  assert.deepEqual(quietRoutes(base).sort(), ['/health/medicines', '/kids', '/pregnancy', '/stories', '/trips'].sort());
  assert.deepEqual(quietRoutes({ ...base, medicines: 2, trips: 1, children: true, hasFaith: true, female: true }), []);
  assert.ok(!quietRoutes({ ...base, pregnancyMember: true }).includes('/pregnancy'));
  assert.ok(quietRoutes({ ...base, female: true, age: 62 }).includes('/pregnancy'));
  assert.ok(!quietRoutes({ ...base, female: true, age: 62, pregnancyOn: true }).includes('/pregnancy'));
});

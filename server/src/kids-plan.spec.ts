/** M38 rules: day types, task states, stars, PIN lock, teen privacy and the 18th-birthday end. */
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { adultDates, afterWrongPin, ageBand, canClaim, dayProgress, dayTypeFor, parentTeenView, parseSubject, pinGate, pinValid, starsOnDone, streak, suggest, taskState, weeklyReport, yearsOld } from './kids-plan';

test('subject keys parse and reject junk', () => {
  assert.deepEqual(parseSubject('child:cmxg9oubm000bmn7de5vj4p59'), { kind: 'child', id: 'cmxg9oubm000bmn7de5vj4p59' });
  assert.equal(parseSubject('family:abc'), null);
  assert.equal(parseSubject('child:../../x'), null);
});

test('age bands follow the PRD', () => {
  assert.equal(ageBand(2), null);
  assert.equal(ageBand(3), '3-5');
  assert.equal(ageBand(7), '6-9');
  assert.equal(ageBand(12), '10-12');
  assert.equal(ageBand(13), '13-15');
  assert.equal(ageBand(17), '16-17');
  assert.equal(ageBand(18), null);
  assert.equal(yearsOld('2019-06-10', '2026-06-09'), 6);
  assert.equal(yearsOld('2019-06-10', '2026-06-10'), 7);
});

test('day type: school days Sun-Thu, override wins inside its dates', () => {
  assert.equal(dayTypeFor('2026-12-06', {}), 'SCHOOL'); // Sunday
  assert.equal(dayTypeFor('2026-12-11', {}), 'HOLIDAY'); // Friday
  const o = { override: { from: '2026-12-06', to: '2026-12-10', dayType: 'EXAM' } };
  assert.equal(dayTypeFor('2026-12-08', o), 'EXAM');
  assert.equal(dayTypeFor('2026-12-13', o), 'SCHOOL');
});

test('task states: done, waiting, missed after grace, open', () => {
  const t = { id: 'a', time: '07:00', stars: 2, doneMode: 'TICK' };
  assert.equal(taskState(t, undefined, 7 * 60 + 30), 'OPEN');
  assert.equal(taskState(t, undefined, 9 * 60), 'MISSED');
  assert.equal(taskState(t, { taskId: 'a', date: 'x', status: 'DONE' }, 9 * 60), 'DONE');
  assert.equal(taskState(t, { taskId: 'a', date: 'x', status: 'WAITING' }, 9 * 60), 'WAITING');
  assert.equal(taskState(t, { taskId: 'a', date: 'x', status: 'REJECTED' }, 7 * 60), 'OPEN');
});

test('day progress orders by time and ignores proposed teen tasks', () => {
  const tasks = [{ id: 'b', time: '19:00', stars: 1, doneMode: 'TICK' }, { id: 'a', time: '07:00', stars: 1, doneMode: 'TICK' }, { id: 'p', time: '08:00', stars: 1, doneMode: 'TICK', status: 'PROPOSED' }];
  const p = dayProgress(tasks, [{ taskId: 'a', date: 'd', status: 'DONE' }], 8 * 60);
  assert.equal(p.total, 2);
  assert.equal(p.done, 1);
  assert.equal(p.next?.id, 'b');
  assert.equal(p.pct, 50);
});

test('stars: tick and photo pay now, confirm waits, routine pays only from the player', () => {
  assert.deepEqual(starsOnDone({ id: 'a', stars: 3, doneMode: 'TICK' }, false), { status: 'DONE', stars: 3 });
  assert.deepEqual(starsOnDone({ id: 'a', stars: 3, doneMode: 'PHOTO' }, false), { status: 'DONE', stars: 3 });
  assert.deepEqual(starsOnDone({ id: 'a', stars: 3, doneMode: 'CONFIRM' }, false), { status: 'WAITING', stars: 0 });
  assert.deepEqual(starsOnDone({ id: 'a', stars: 3, doneMode: 'ROUTINE' }, false), { status: 'WAITING', stars: 0 });
  assert.deepEqual(starsOnDone({ id: 'a', stars: 3, doneMode: 'ROUTINE' }, true), { status: 'DONE', stars: 3 });
});

test('claims need enough stars and at most 3 open asks', () => {
  assert.equal(canClaim(40, 50, 0).ok, false);
  assert.equal(canClaim(40, 50, 0).short, 10);
  assert.equal(canClaim(60, 50, 0).ok, true);
  assert.equal(canClaim(60, 50, 3).ok, false);
});

test('streak counts days at 70% or more', () => {
  const m = { '2026-12-06': 80, '2026-12-07': 100, '2026-12-08': 75, '2026-12-09': 40 };
  assert.equal(streak(m, '2026-12-09'), 3);
  assert.equal(streak({ ...m, '2026-12-09': 90 }, '2026-12-09'), 4);
  assert.equal(streak({ '2026-12-07': 100 }, '2026-12-09'), 0);
});

test('PIN: digits only, 5 wrong tries lock for 5 minutes', () => {
  assert.ok(pinValid('1234'));
  assert.ok(!pinValid('12a4'));
  assert.ok(!pinValid('123'));
  const now = new Date('2026-12-09T10:00:00Z');
  let s = { failedPins: 0, lockedUntil: null as Date | null };
  for (let i = 0; i < 4; i++) s = afterWrongPin(s.failedPins, now);
  assert.equal(s.lockedUntil, null);
  s = afterWrongPin(s.failedPins, now);
  assert.ok(s.lockedUntil);
  assert.equal(pinGate(s, now).ok, false);
  assert.equal(pinGate(s, new Date(now.getTime() + 6 * 60000)).ok, true);
});

test('teen link ends at 18 with a notice a month ahead', () => {
  const d = adultDates('2009-03-15')!;
  assert.equal(d.endsAt.toISOString().slice(0, 10), '2027-03-15');
  assert.equal(d.noticeAt.toISOString().slice(0, 10), '2027-02-13');
});

test('privacy: a parent never sees a teen private task or other data', () => {
  const v = parentTeenView({
    teenName: 'Mim', nowMin: 600, parentIds: ['dad'],
    tasks: [{ id: 'p1', title: 'Homework', stars: 1, doneMode: 'TICK', createdById: 'dad' }, { id: 's1', title: 'Secret diary', stars: 0, doneMode: 'TICK', createdById: 'mim' }],
    logs: [{ taskId: 'p1', date: 'd', status: 'DONE' }, { taskId: 's1', date: 'd', status: 'DONE' }],
    mood: 'sad', cycle: { day: 3 }, money: 500, journal: 'x',
  });
  const json = JSON.stringify(v);
  assert.ok(!json.includes('Secret'));
  assert.ok(!json.includes('s1'));
  for (const k of ['mood', 'cycle', 'money', 'journal']) assert.ok(!(k in v));
  assert.deepEqual(v.score, { done: 1, total: 1, pct: 100 });
});

test('weekly report and the move-time suggestion', () => {
  const days = ['2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06', '2026-12-07', '2026-12-08', '2026-12-09'];
  const tasks = [{ id: 'study', time: '17:00', stars: 2, doneMode: 'TICK', category: 'STUDY', title: 'Homework' }, { id: 'ex', time: '07:00', stars: 1, doneMode: 'ROUTINE', category: 'EXERCISE' }];
  // homework done on 3 of 7 days, always around 7 pm Dhaka (13:00 UTC); exercise every day
  const logs = [
    ...['2026-12-03', '2026-12-05', '2026-12-08'].map((d) => ({ taskId: 'study', date: d, status: 'DONE', doneAt: `${d}T13:05:00Z` })),
    ...days.map((d) => ({ taskId: 'ex', date: d, status: 'DONE', doneAt: `${d}T01:10:00Z` })),
  ];
  const r = weeklyReport(tasks, logs, days, [{ date: '2026-12-04', minutes: 20 }, { date: '2026-11-01', minutes: 99 }], () => tasks);
  assert.equal(r.readingMin, 20);
  assert.equal(r.exercise, 7);
  assert.equal(r.byCategory.find((c) => c.category === 'STUDY')!.pct, 43);
  assert.equal(r.best!.pct, 100);
  const s = suggest(tasks, logs);
  assert.equal(s?.kind, 'MOVE');
  assert.equal(s?.hour, 19);
});

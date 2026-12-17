import test from 'node:test';
import assert from 'node:assert/strict';
import { addDays } from './common';
import { PREG_RULES, antenatalPlan, bpLevel, contractionView, deliveryTasks, dueFromLmp, familyAlert, familyView, gainRange, kickView, lmpFromDue, mergeRules, moodWatch, nextVisit, postnatalPlan, stageOf, sugarLevel, tdPlan, weightView } from './pregnancy';

const LMP = '2026-03-01';
test('week, day, trimester and countdown follow the last period', () => {
  assert.equal(dueFromLmp(LMP), '2026-12-06');
  assert.equal(lmpFromDue('2026-12-06'), LMP);
  const s = stageOf(LMP, addDays(LMP, 8 * 7 + 3));
  assert.deepEqual([s.week, s.day, s.trimester, s.daysLeft], [8, 3, 1, 280 - 59]);
  assert.equal(stageOf(LMP, addDays(LMP, 14 * 7)).trimester, 2);
  assert.equal(stageOf(LMP, addDays(LMP, 28 * 7)).trimester, 3);
  assert.equal(stageOf(LMP, addDays(LMP, 290)).overdue, true);
});

test('kick counter: ten in two hours is fine, a slow session or a clear drop opens the red flag', () => {
  const now = new Date('2026-10-01T10:00:00Z'), today = '2026-10-01';
  const at = (min: number) => new Date(now.getTime() - min * 60_000).toISOString();
  assert.equal(kickView([], today, now).status, 'NONE');
  assert.equal(kickView([{ date: today, startedAt: at(30), count: 4 }], today, now).status, 'COUNTING');
  assert.equal(kickView([{ date: today, startedAt: at(50), endedAt: at(5), count: 10 }], today, now).status, 'OK');
  const slow = kickView([{ date: today, startedAt: at(130), count: 6 }], today, now);
  assert.deepEqual([slow.redFlag, slow.reason], [true, 'SLOW']);
  const past = [1, 2, 3, 4].map((d) => ({ date: addDays(today, -d), startedAt: at(d * 1440), endedAt: at(d * 1440 - 40), count: 20 }));
  const few = [...past, { date: today, startedAt: at(60), endedAt: at(30), count: 8 }];
  assert.equal(kickView(few, today, now, PREG_RULES, 12).redFlag, false, 'not judged before the evening');
  const drop = kickView(few, today, now, PREG_RULES, 21);
  assert.deepEqual([drop.redFlag, drop.reason, drop.usual], [true, 'DROP', 20]);
});

test('contractions: regular, close and long for an hour says go; a few pains do not', () => {
  const now = new Date('2026-12-01T12:00:00Z');
  const mk = (n: number, gapMin: number, sec: number) => Array.from({ length: n }, (_, i) => { const s = now.getTime() - (n - i) * gapMin * 60_000; return { start: new Date(s).toISOString(), end: new Date(s + sec * 1000).toISOString() }; });
  assert.equal(contractionView(mk(3, 4, 70), now).go, false);
  assert.equal(contractionView(mk(14, 4, 70), now).go, true);
  assert.equal(contractionView(mk(14, 4, 30), now).go, false, 'too short');
  assert.equal(contractionView(mk(6, 10, 70), now).go, false, 'too far apart');
  const v = contractionView(mk(14, 4, 70), now);
  assert.deepEqual([v.avgSec, v.avgGapMin], [70, 4]);
});

test('weight gain range depends on the starting BMI and grows with the weeks', () => {
  assert.deepEqual(gainRange('NORMAL', 40).total, [11.5, 16]);
  assert.ok(gainRange('NORMAL', 20).high < gainRange('NORMAL', 30).high);
  assert.ok(gainRange('OBESE', 40).high < gainRange('UNDER', 40).low + 6);
  assert.equal(weightView(55, 61, 'NORMAL', 24).state, 'IN');
  assert.equal(weightView(55, 75, 'NORMAL', 24).state, 'ABOVE');
  assert.equal(weightView(null, 60, 'NORMAL', 24).state, 'UNKNOWN');
});

test('blood pressure and sugar limits', () => {
  assert.equal(bpLevel(120, 80), 'OK');
  assert.equal(bpLevel(142, 85), 'HIGH');
  assert.equal(bpLevel(130, 112), 'SEVERE');
  assert.equal(sugarLevel(5.0, 'FASTING'), 'OK');
  assert.equal(sugarLevel(5.6, 'FASTING'), 'HIGH');
  assert.equal(sugarLevel(6.5, 'AFTER2H'), 'OK');
  assert.equal(sugarLevel(2.9, 'FASTING'), 'SEVERE');
});

test('care schedule: eight antenatal contacts, Td doses still due, four postnatal contacts', () => {
  const anc = antenatalPlan(LMP);
  assert.equal(anc.length, 8);
  assert.equal(anc[0].date, addDays(LMP, 84));
  assert.equal(tdPlan('2026-05-01', 2).length, 3);
  assert.equal(tdPlan('2026-05-01', 0)[1].date, '2026-05-29');
  assert.deepEqual(postnatalPlan('2026-12-06').map((v) => v.date), ['2026-12-07', '2026-12-09', '2026-12-16', '2027-01-17']);
  const nx = nextVisit([{ date: anc[0].date, doneAt: 'x' }, { date: anc[1].date }], addDays(anc[1].date, -2))!;
  assert.deepEqual([nx.inDays, nx.remind], [2, true]);
  assert.equal(nextVisit([{ date: anc[1].date }], addDays(anc[1].date, -10))!.remind, false);
});

test('delivery plan becomes tasks over the last eight weeks', () => {
  const at32 = deliveryTasks(32, []);
  assert.deepEqual(at32.filter((t) => t.due).map((t) => t.key), ['facility', 'budget']);
  assert.equal(deliveryTasks(38, ['bag']).find((t) => t.key === 'bag')!.done, true);
  assert.ok(deliveryTasks(40, [], 'FAMILY').every((t) => t.who === 'FAMILY' && t.due));
});

test('after birth: three low days in a row opens the safety card', () => {
  const t = '2026-12-20';
  assert.equal(moodWatch([{ date: t, mood: 2 }, { date: addDays(t, -1), mood: 1 }, { date: addDays(t, -2), mood: 2 }], t), true);
  assert.equal(moodWatch([{ date: t, mood: 2 }, { date: addDays(t, -1), mood: 4 }, { date: addDays(t, -2), mood: 2 }], t), false);
});

test('family sees the week, visits and tasks, never her logs unless she shares them', () => {
  const full = { stage: 1, visits: [], tasks: [], kicks: 1, symptoms: 1, weight: 1, plan: 'private' };
  assert.deepEqual(Object.keys(familyView(full, null)).sort(), ['stage', 'tasks', 'visits']);
  assert.ok('kicks' in familyView(full, { logs: true }));
  assert.equal('visits' in familyView(full, { visits: false }), false);
  assert.equal('plan' in familyView(full, { logs: true }), false);
});

test('reviewer overrides merge over the defaults', () => {
  const r = mergeRules({ kickFromWeek: 26, contraction: { everyMin: 4 } });
  assert.deepEqual([r.kickFromWeek, r.contraction.everyMin, r.contraction.lastSec, r.visits.length], [26, 4, 60, 8]);
});

test('family alerts: only what she shares, and never her logs in the words', () => {
  assert.equal(familyAlert('GO', { alerts: false }, { her: 'Nasrin' }), null);
  const go = familyAlert('GO', null, { her: 'Nasrin' })!;
  assert.match(go.title.en, /Nasrin/); assert.match(go.title.bn, /হাসপাতালে/);
  assert.doesNotMatch(go.body.en + go.body.bn, /\d/); // no counts or minutes from her timer
  assert.equal(familyAlert('VISIT', { visits: false }, { her: 'Nasrin', date: '20 December' }), null);
  assert.equal(familyAlert('VISIT', null, { her: 'Nasrin' }), null);
  const v = familyAlert('VISIT', null, { her: 'Nasrin', date: '20 December', bn: '২০ ডিসেম্বর' })!;
  assert.match(v.title.en, /20 December/); assert.match(v.title.bn, /২০ ডিসেম্বর/);
  assert.match(familyAlert('BORN', { logs: false }, { her: '' })!.body.en, /She recorded/);
});

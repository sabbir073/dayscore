import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Episode, dayOfIllness, highRisk, recovering, sickDays, sickPlan, sickState, sinceDate } from './sick';

const fever = { doctorAfterDays: 3, watchDays: 2 };
const well = { conditions: new Set<string>(), pregnant: false, age: 34 };
const ep = (more: Partial<Episode> = {}): Episode => ({ feel: 'fever', since: '2026-12-10', startedOn: '2026-12-10', endedOn: null, checkins: [], ...more });

test('F.7 since-when chips and the day count', () => {
  assert.equal(sinceDate('TODAY', '2026-12-10'), '2026-12-10');
  assert.equal(sinceDate('YESTERDAY', '2026-12-10'), '2026-12-09');
  assert.equal(sinceDate('DAYS_4_PLUS', '2026-12-10'), '2026-12-06');
  assert.equal(sinceDate('2027-01-01', '2026-12-10'), '2026-12-10', 'never in the future');
  assert.equal(dayOfIllness('2026-12-10', '2026-12-10'), 1);
  assert.equal(dayOfIllness('2026-12-10', '2026-12-13'), 4);
});

test('F.6 fever: no doctor card on days 1 to 3, the card on day 4', () => {
  for (const [day, want] of [['2026-12-10', false], ['2026-12-11', false], ['2026-12-12', false], ['2026-12-13', true]] as const) {
    const s = sickState(ep(), fever, day, 10, well);
    assert.equal(s.doctorCard, want, day);
    if (want) assert.equal(s.doctorReason, 'DAYS');
  }
});

test('F.7 point 7: diabetes, heart, kidney, liver, cancer treatment, pregnancy and over 65 get the doctor card on day 1', () => {
  for (const c of ['DIABETES_T2', 'HEART_DISEASE', 'CKD', 'FATTY_LIVER', 'CANCER_TREATMENT']) assert.equal(sickState(ep(), fever, '2026-12-10', 10, { ...well, conditions: new Set([c]) }).doctorReason, 'RISK', c);
  assert.equal(highRisk({ ...well, pregnant: true }), 'PREGNANCY');
  assert.equal(highRisk({ ...well, age: 70 }), 'AGE_65');
  assert.equal(highRisk({ ...well, age: 65 }), null);
  assert.equal(highRisk({ ...well, conditions: new Set(['GERD']) }), null);
});

test('F.7 point 5: check-ins morning and evening; "worse" opens the safety sheet and the doctor card', () => {
  assert.equal(sickState(ep(), fever, '2026-12-10', 9, well).ask, 'MORNING');
  assert.equal(sickState(ep(), fever, '2026-12-10', 19, well).ask, 'EVENING');
  assert.equal(sickState(ep(), fever, '2026-12-10', 5, well).ask, null, 'not before 7');
  const asked = ep({ checkins: [{ at: '', date: '2026-12-10', part: 'MORNING', state: 'SAME' }] });
  assert.equal(sickState(asked, fever, '2026-12-10', 9, well).ask, null);
  assert.equal(sickState(asked, fever, '2026-12-10', 19, well).ask, 'EVENING');
  const worse = sickState(ep({ checkins: [{ at: '', date: '2026-12-10', part: 'MORNING', state: 'WORSE' }] }), fever, '2026-12-10', 12, well);
  assert.ok(worse.safety && worse.doctorCard);
  assert.equal(sickState(ep({ checkins: [{ at: '', date: '2026-12-10', part: 'MORNING', state: 'SAME', temp: 40.2 }] }), fever, '2026-12-10', 12, well).doctorReason, 'HIGH_TEMP');
});

test('F.7 dengue watch: the app keeps asking for 2 days after the fever ends; the plan returns over 2 lighter days', () => {
  const ended = ep({ endedOn: '2026-12-12' });
  assert.ok(sickState(ended, fever, '2026-12-13', 9, well).watching);
  assert.equal(sickState(ended, fever, '2026-12-13', 9, well).ask, 'MORNING');
  assert.equal(sickState(ended, fever, '2026-12-14', 9, well).watching, false);
  assert.equal(sickState(ended, { doctorAfterDays: 10, watchDays: 0 }, '2026-12-12', 9, well).ask, null);
  assert.ok(recovering('2026-12-12', '2026-12-12') && recovering('2026-12-12', '2026-12-13'));
  assert.equal(recovering('2026-12-12', '2026-12-14'), false);
  assert.equal(recovering(null, '2026-12-14'), false);
});

test('F.7 point 3: the sick-day plan has a drink every waking hour, rest, two notes and soft meals', () => {
  const plan = sickPlan({ wake: '06:30', sleep: '22:30', breakfast: '08:00', lunch: '13:30', dinner: '20:30' }, 'fever');
  const fluids = plan.filter((p) => p.kind === 'FLUID');
  assert.equal(fluids.length, 15);
  assert.equal(fluids[0].at, '07:30');
  assert.equal(plan.filter((p) => p.kind === 'LOG').length, 2);
  assert.equal(plan.filter((p) => p.kind === 'MEAL').length, 3);
  assert.ok(plan.filter((p) => p.kind === 'REST').length >= 2);
  assert.ok(/স্যালাইন/.test(sickPlan({ wake: '06:30', sleep: '22:30', breakfast: '08:00', lunch: '13:30', dinner: '20:30' }, 'diarrhoea').find((p) => p.kind === 'FLUID')!.title.bn));
});

test('F.7 point 4: sick days never break a streak', () => {
  const d = sickDays([{ startedOn: '2026-12-08', endedOn: '2026-12-10' }, { startedOn: '2026-12-13', endedOn: null }], '2026-12-01', '2026-12-14');
  assert.deepEqual([...d].sort(), ['2026-12-08', '2026-12-09', '2026-12-10', '2026-12-13', '2026-12-14']);
});

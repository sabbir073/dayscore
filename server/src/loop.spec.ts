import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DayService } from './days';
import { changesFor, levelOffer, offerFor, LOOP_DEFAULTS as C, LoopItem, pointsFor, prayerEnd, remindersFor, restsFor, roomHint, stateOf, tierOf, windowOf } from './loop';

const pt = { fajr: '05:05', sunrise: '06:28', dhuhr: '11:54', asr: '15:38', maghrib: '17:14', isha: '18:34' };
const it = (id: string, time: string | null, more: Partial<LoopItem> = {}): LoopItem & { label: string } => ({ id, time, category: 'CUSTOM', status: 'PENDING', label: id, ...more });
const prayer = (k: keyof typeof pt) => it(k, pt[k], { category: 'FAITH', prayer: k });
const med = (id: string, time: string, food?: 'BEFORE' | 'AFTER') => it(id, time, { catalogId: `med:${id}`, food });

test('E.2d windows: prayer ends at the next prayer, Fajr at sunrise, Isha by the middle of the night', () => {
  assert.equal(windowOf(prayer('fajr'), C, pt)!.deadline, '06:28');
  assert.equal(windowOf(prayer('dhuhr'), C, pt)!.deadline, '15:38');
  assert.equal(windowOf(prayer('maghrib'), C, pt)!.deadline, '18:34');
  assert.equal(prayerEnd('isha', pt), '23:10');
});

test('E.2d windows: medicine, meal, water, exercise and other defaults', () => {
  assert.equal(windowOf(med('a', '07:00', 'BEFORE'), C, pt, { b: '07:30', l: '13:30' })!.deadline, '07:30');
  assert.equal(windowOf(med('b', '08:00', 'AFTER'), C, pt)!.deadline, '09:00');
  assert.equal(windowOf(it('m', '13:30', { category: 'FOOD', source: 'meal:LUNCH' }), C)!.deadline, '14:30');
  assert.equal(windowOf(it('w', '10:00', { catalogId: 'water-8' }), C)!.deadline, '11:00');
  assert.equal(windowOf(it('x', '18:00', { category: 'FITNESS' }), C)!.deadline, '19:30');
  assert.equal(windowOf(it('o', '09:00'), C)!.deadline, '09:30');
  assert.equal(windowOf(it('n', null), C), null);
  assert.equal(windowOf(it('late', '23:50'), C)!.deadline, '23:59');
});

test('E.2c tiers: medicines and prayers are care (1), timed plan items 2, the rest 3', () => {
  assert.equal(tierOf(med('a', '08:00')), 1);
  assert.equal(tierOf(prayer('asr')), 1);
  assert.equal(tierOf(it('walk', '18:00', { category: 'FITNESS' })), 2);
  assert.equal(tierOf(it('note', null)), 3);
});

test('E.2d states: coming, open, missed at the deadline; done stays done', () => {
  const w = { start: '05:05', deadline: '06:28' };
  assert.equal(stateOf('PENDING', w, 300), 'COMING');
  assert.equal(stateOf('PENDING', w, 305), 'OPEN');
  assert.equal(stateOf('PENDING', w, 388), 'MISSED');
  assert.equal(stateOf('DONE', w, 500), 'DONE');
  assert.equal(stateOf('PENDING', null, 500), 'ANYTIME');
  assert.equal(stateOf('PENDING', w, 0, true), 'MISSED');
});

test('E.2d: done late earns the admin share, in points and in the day score', () => {
  assert.equal(pointsFor('DONE', 10, 0.5), 10);
  assert.equal(pointsFor('DONE_LATE', 10, 0.5), 5);
  assert.equal(pointsFor('RESTED', 10, 0.5), 0);
  const s = DayService.score([{ status: 'DONE', weight: 10 }, { status: 'DONE_LATE', weight: 10 }, { status: 'PENDING', weight: 10 }, { status: 'RESTED', weight: 10 }]);
  assert.deepEqual(s, { score: 50, done: 2, total: 3 });
});

const day = () => [
  ...(['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'] as const).map(prayer),
  med('m1', '08:00'), med('m2', '14:00'), med('m3', '20:00'), med('m4', '22:00'),
  ...['06:30', '07:30', '09:00', '10:00', '11:00', '13:30', '16:00', '18:00', '19:30', '21:00'].map((t, i) => it(`p${i}`, t, i % 3 === 0 ? { category: 'FITNESS' } : {})),
];

test('E.7: 5 prayers + 4 medicines + 10 plan items: all 9 care reminders, the rest within the budget, none twice', () => {
  const r = remindersFor({ date: '2026-12-15', items: day(), now: null, pt, lang: 'bn' }, C);
  const care = r.filter((x) => x.critical && x.kind === 'MAIN');
  assert.equal(care.length, 9);
  assert.ok(r.filter((x) => !x.critical).length <= C.budget);
  assert.equal(new Set(r.map((x) => x.nid)).size, r.length);
  assert.ok(r.filter((x) => x.critical && x.kind === 'EARLY').length === 9);
});

test('E.2c: a smaller budget drops plan reminders but never a medicine or prayer', () => {
  const r = remindersFor({ date: '2026-12-15', items: day(), now: null, pt, lang: 'en' }, { ...C, budget: 3 });
  assert.equal(r.filter((x) => !x.critical).length, 3);
  assert.equal(r.filter((x) => x.critical && x.kind === 'MAIN').length, 9);
});

test('E.7: quiet hours stop plan reminders, not care items; nothing is scheduled in the past', () => {
  const items = [med('n', '23:30'), it('late-note', '23:20'), it('early', '05:30'), it('day', '12:00')];
  const r = remindersFor({ date: '2026-12-15', items, now: null, quiet: { from: '23:00', to: '06:00' }, lang: 'en' }, C);
  assert.ok(r.some((x) => x.items[0] === 'n' && x.kind === 'MAIN'));
  assert.ok(!r.some((x) => x.items.includes('late-note') || x.items.includes('early')));
  assert.ok(r.some((x) => x.items.includes('day')));
  const later = remindersFor({ date: '2026-12-15', items, now: 13 * 60, lang: 'en' }, C);
  assert.ok(later.every((x) => x.at > '13:00'));
});

test('E.2: items within 15 minutes share one notification; done items get none', () => {
  const r = remindersFor({ date: '2026-12-15', items: [it('a', '09:00'), it('b', '09:10'), it('c', '10:00'), it('d', '09:05', { status: 'DONE' })], now: null, lang: 'en' }, C);
  const mains = r.filter((x) => x.kind === 'MAIN');
  assert.deepEqual(mains.map((x) => x.items), [['a', 'b'], ['c']]);
  assert.ok(!r.some((x) => x.items.includes('d')));
});

test('E.2d: care items repeat every 10 minutes, at most the set number of times, and stop at the deadline', () => {
  const r = remindersFor({ date: '2026-12-15', items: [med('m', '08:00')], now: null, lang: 'en' }, { ...C, repeats: { ...C.repeats, critical: 5 } });
  assert.deepEqual(r.filter((x) => x.kind === 'REPEAT').map((x) => x.at), ['08:10', '08:20', '08:30', '08:40', '08:50']);
  const short = remindersFor({ date: '2026-12-15', items: [med('m', '07:00', 'BEFORE')], now: null, meals: { b: '07:25' }, lang: 'en' }, C);
  assert.deepEqual(short.filter((x) => x.kind === 'REPEAT').map((x) => x.at), ['07:10', '07:20']);
});

test('E.4: the room hint follows the reason pattern', () => {
  assert.equal(roomHint(['FORGOT', 'FORGOT', 'FORGOT'], 'en')!.code, 'EARLIER');
  assert.equal(roomHint(['NO_TIME', 'NO_TIME', 'NO_TIME', 'FORGOT'], 'bn')!.code, 'SMALLER');
  assert.equal(roomHint(['OTHER'], 'en'), null);
});

test('E.5: night chips become changes; travel never rests medicines or prayers', () => {
  const c = changesFor(['OFF', 'DOCTOR', 'OFF'], [{ title: 'Meeting', time: '08:00' }]);
  assert.deepEqual(c.map((x) => x.type), ['OFF_DAY', 'DOCTOR', 'ADD']);
  assert.equal(c[2].time, '08:00');
  const rest = restsFor(changesFor(['TRAVEL', 'FAST']));
  assert.ok(rest.has('WORK') && rest.has('FITNESS') && rest.has('MEAL:LUNCH'));
  assert.ok(!rest.has('CUSTOM') && !rest.has('FAITH'));
});

test('E.6: level up after 14 days at 80%, ease off under 50% for a week, otherwise nothing', () => {
  assert.equal(levelOffer(0.85, 14), 'UP');
  assert.equal(levelOffer(0.85, 10), null);
  assert.equal(levelOffer(0.4, 7), 'DOWN');
  assert.equal(levelOffer(0.6, 14), null);
});

test('loop: a level offer respects the top level and rests 14 days after an answer', () => {
  const base = { rate14: 0.9, days14: 14, rate7: 0.9, planned7: 20, level: 1, today: '2026-12-20' };
  assert.equal(offerFor(base), 'UP');
  assert.equal(offerFor({ ...base, level: 3 }), null, 'nothing above "advanced"');
  assert.equal(offerFor({ ...base, answered: '2026-12-10' }), null, 'answered 10 days ago: stay quiet');
  assert.equal(offerFor({ ...base, answered: '2026-12-06' }), 'UP', 'asked again after 14 days');
  assert.equal(offerFor({ ...base, rate14: 0.6, rate7: 0.3 }), 'DOWN');
  assert.equal(offerFor({ ...base, rate14: 0.6, rate7: 0.3, planned7: 0 }), null, 'nothing planned, nothing to ease');
  assert.equal(offerFor({ ...base, rate14: 0.6, rate7: 0.6 }), null);
});

test('loop: a refresh after the main time keeps the follow-up, and the deadline ends it', () => {
  const at = (now: number) => remindersFor({ date: '2026-12-15', items: [it('a', '20:45')], now, lang: 'en' }, C).map((r) => `${r.kind} ${r.at}`);
  assert.deepEqual(at(20 * 60), ['MAIN 20:45', 'REPEAT 21:00']);
  assert.deepEqual(at(20 * 60 + 50), ['REPEAT 21:00']);
  assert.deepEqual(at(21 * 60 + 15), []);
});

test('loop: a task just after one that already started still rings', () => {
  const items = [it('a', '20:45'), it('b', '21:00')];
  const at = (now: number) => remindersFor({ date: '2026-12-15', items, now, lang: 'en' }, C).filter((r) => r.kind === 'MAIN').map((r) => `${r.at} ${r.items.join('+')}`);
  assert.deepEqual(at(20 * 60), ['20:45 a+b'], 'together while both are ahead');
  assert.deepEqual(at(20 * 60 + 50), ['21:00 b'], 'on its own once the first has started');
  const all = remindersFor({ date: '2026-12-15', items, now: 21 * 60 + 5, lang: 'en' }, C).map((r) => `${r.kind} ${r.at} ${r.items}`);
  assert.deepEqual(all, ['REPEAT 21:15 b'], 'both started: each keeps its own follow-up');
});

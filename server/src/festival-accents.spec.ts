import test from 'node:test';
import assert from 'node:assert/strict';
import { FESTIVAL_ACCENTS, festivalToday, slugOf, type FestRow } from './festival-accents';

const d = (s: string) => new Date(s + 'T00:00:00Z');
const rows: FestRow[] = [
  { id: 'ramadan-2027', religionCode: 'ISLAM', title: { en: 'Ramadan', bn: 'রমজান' }, date: d('2027-02-08'), endDate: d('2027-03-09'), kind: 'SEASON' },
  { id: 'language-2027', religionCode: null, title: { en: 'Language Day', bn: 'শহীদ দিবস' }, date: d('2027-02-21'), endDate: null, kind: 'NATIONAL' },
  { id: 'qadr-2027', religionCode: 'ISLAM', title: { en: 'Laylatul Qadr', bn: 'শবে কদর' }, date: d('2027-03-05'), endDate: null, kind: 'NIGHT' },
  { id: 'eid-fitr-2027', religionCode: 'ISLAM', title: { en: 'Eid ul-Fitr', bn: 'ঈদুল ফিতর' }, date: d('2027-03-10'), endDate: d('2027-03-12'), kind: 'FESTIVAL' },
  { id: 'christmas-2026', religionCode: 'CHRISTIANITY', title: { en: 'Christmas', bn: 'বড়দিন' }, date: d('2026-12-25'), endDate: null, kind: 'FESTIVAL' },
  { id: 'unknown-2027', religionCode: null, title: { en: 'X', bn: 'X' }, date: d('2027-06-01'), endDate: null, kind: 'NATIONAL' },
];

test('festival of the day: own faith only, with day count over a range', () => {
  assert.equal(slugOf('eid-fitr-2027'), 'eid-fitr');
  const eid = festivalToday(rows, 'ISLAM', '2027-03-11');
  assert.equal(eid?.slug, 'eid-fitr');
  assert.equal(eid?.day, 2);
  assert.equal(eid?.days, 3);
  assert.equal(eid?.accent, '#D4A017');
  assert.equal(festivalToday(rows, 'HINDUISM', '2027-03-11'), null);
  assert.equal(festivalToday(rows, 'ISLAM', '2026-12-25'), null);
  assert.equal(festivalToday(rows, 'CHRISTIANITY', '2026-12-25')?.greeting.bn, 'শুভ বড়দিন');
  assert.equal(festivalToday(rows, 'ISLAM', '2027-03-13'), null);
});
test('a night or a national day wins over the long season; a solemn day has no colour', () => {
  assert.equal(festivalToday(rows, 'ISLAM', '2027-02-10')?.slug, 'ramadan');
  assert.equal(festivalToday(rows, 'ISLAM', '2027-03-05')?.slug, 'qadr');
  const lang = festivalToday(rows, 'ISLAM', '2027-02-21');
  assert.equal(lang?.slug, 'language');
  assert.equal(lang?.solemn, true);
  assert.equal(lang?.accent, null);
  assert.equal(festivalToday(rows, null, '2027-02-21')?.solemn, true);
});
test('a festival with no accent row, or a bad colour from admin, is handled', () => {
  assert.equal(festivalToday(rows, 'ISLAM', '2027-06-01'), null);
  const bad = { ...FESTIVAL_ACCENTS, 'eid-fitr': { accent: 'red', greeting: { en: 'Eid', bn: 'ঈদ' } } };
  assert.equal(festivalToday(rows, 'ISLAM', '2027-03-10', bad)?.accent, null);
});

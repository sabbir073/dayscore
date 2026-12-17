import test from 'node:test';
import assert from 'node:assert/strict';
import { ABROAD, matchAbroad, tourPlaceFor, validZone } from './travel-places';
import { tripClock } from './travel';

test('every place abroad has a real time zone and sane coordinates', () => {
  for (const p of ABROAD) { assert.ok(validZone(p.tz), p.tz); assert.ok(Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180); }
});
test('destinations: Bangla and English, whole words, first name wins', () => {
  assert.equal(matchAbroad('উমরাহ ২০২৭: মক্কা ও মদিনা')?.tz, 'Asia/Riyadh');
  assert.equal(matchAbroad('Madinah then Makkah')?.lat, 24.4672);
  assert.equal(matchAbroad('Kolkata treatment')?.tz, 'Asia/Kolkata');
  assert.equal(matchAbroad("Cox's Bazar"), null);
  assert.equal(matchAbroad('Malerkotla'), null);
  assert.deepEqual(tourPlaceFor('Kolkata', 'coxsbazar'), { timezone: null, lat: null, lng: null });
  assert.equal(tourPlaceFor('Somewhere', null, { timezone: 'Europe/Paris' }).timezone, 'Europe/Paris');
  assert.equal(tourPlaceFor('Somewhere', null, { timezone: 'Not/AZone1' }).timezone, null);
  assert.equal(validZone('../etc'), false);
});
test('trip clock: the day follows the place only while its own date is inside the trip', () => {
  const tour = { timezone: 'America/New_York', startDate: '2027-01-10', endDate: '2027-01-12' };
  // 03:00 UTC on the 13th is still 22:00 on the 12th in New York: the trip day goes on.
  assert.deepEqual(tripClock([tour], 'Asia/Dhaka', new Date('2027-01-13T03:00:00Z')), { tz: 'America/New_York', today: '2027-01-12' });
  // 06:00 UTC on the 13th is the 13th in New York too: home clock again.
  assert.deepEqual(tripClock([tour], 'Asia/Dhaka', new Date('2027-01-13T06:00:00Z')), { tz: 'Asia/Dhaka', today: '2027-01-13' });
  assert.deepEqual(tripClock([], 'Asia/Dhaka', new Date('2027-01-11T00:00:00Z')), { tz: 'Asia/Dhaka', today: '2027-01-11' });
  assert.equal(tripClock([{ ...tour, timezone: 'Bad/Zone9' }], 'Asia/Dhaka', new Date('2027-01-11T06:00:00Z')).tz, 'Asia/Dhaka');
});

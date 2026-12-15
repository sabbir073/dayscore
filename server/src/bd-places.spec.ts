import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BD_PLACES, bdPlace, coordsFor } from './bd-places';
import { readerDisplay } from './api-quran';

test('all 64 district towns are listed once, inside Bangladesh', () => {
  assert.equal(BD_PLACES.length, 64);
  assert.equal(new Set(BD_PLACES.map((p) => p.en)).size, 64);
  for (const p of BD_PLACES) assert.ok(p.lat > 20.5 && p.lat < 26.7 && p.lng > 88 && p.lng < 92.7, p.en);
});

test('city names match in English, Bangla, old spellings and with an area in front', () => {
  assert.equal(bdPlace('Chittagong')?.en, 'Chattogram');
  assert.equal(bdPlace('সিলেট')?.en, 'Sylhet');
  assert.equal(bdPlace("cox's bazar")?.en, "Cox's Bazar");
  assert.equal(bdPlace('Mirpur, Dhaka')?.en, 'Dhaka');
  assert.equal(bdPlace('Atlantis'), null);
});

test('saved coordinates win, then the city, then Dhaka', () => {
  assert.deepEqual(coordsFor({ lat: 1, lng: 2 }, 'Sylhet'), { lat: 1, lng: 2 });
  assert.deepEqual(coordsFor({}, 'Sylhet'), { lat: 24.8949, lng: 91.8687 });
  assert.deepEqual(coordsFor(null, 'Nowhere'), { lat: 23.8103, lng: 90.4125 });
});

test('Quran reader defaults: a true/false translation becomes a mode the app reads', () => {
  assert.equal(readerDisplay({ translation: true }).translation, 'auto');
  assert.equal(readerDisplay({ translation: false }).translation, 'none');
  assert.equal(readerDisplay({ translation: 'both' }).translation, 'both');
  assert.deepEqual(readerDisplay(null), {});
});

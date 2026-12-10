import { test } from 'node:test';
import assert from 'node:assert/strict';
import { qadaSuggestion } from './api-faith3';

test('qada suggestion: gentle line for what is still open today, done line when finished, nothing when nothing owed', () => {
  const rows = [{ prayer: 'FAJR', owed: 40, made: 12, perDay: 1 }, { prayer: 'ISHA', owed: 15, made: 15, perDay: 2 }];
  assert.match(qadaSuggestion(rows, {})!.en, /1 Fajr/);
  assert.doesNotMatch(qadaSuggestion(rows, {})!.en, /Isha/);
  assert.match(qadaSuggestion(rows, { FAJR: 1 })!.en, /done/);
  assert.equal(qadaSuggestion([{ prayer: 'FAJR', owed: 3, made: 3, perDay: 1 }], {}), null);
});

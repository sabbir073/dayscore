import { test } from 'node:test';
import assert from 'node:assert/strict';
import { followsFaith } from './faith-follow';

test('a saved choice wins', () => {
  assert.equal(followsFaith('ISLAM', { followFaith: false }), false);
  assert.equal(followsFaith(null, { followFaith: true }), true);
});

test('older accounts with a religion keep following', () => {
  assert.equal(followsFaith('ISLAM', {}), true);
  assert.equal(followsFaith('SANATAN', null), true);
});

test('no religion or general means not following', () => {
  assert.equal(followsFaith(null, {}), false);
  assert.equal(followsFaith('GENERAL', {}), false);
  assert.equal(followsFaith('general', undefined), false);
  assert.equal(followsFaith('NONE', {}), false);
});

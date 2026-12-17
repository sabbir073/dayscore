import { test } from 'node:test';
import assert from 'node:assert/strict';
import { faithAction, programFaith, taskFaith } from './faith-switch';
import { eligible } from './eligibility';

test('a task knows its faith from its source, its words or the old faith', () => {
  assert.equal(taskFaith({ category: 'FAITH', title: { en: 'Read the Gita' }, fromRow: 'HINDUISM' }, 'ISLAM'), 'HINDUISM');
  assert.equal(taskFaith({ category: 'FAITH', title: { en: 'Fajr prayer' } }, null), 'ISLAM');
  assert.equal(taskFaith({ category: 'FAITH', title: { en: 'x' }, source: 'prayer:isha' }, null), 'ISLAM');
  assert.equal(taskFaith({ category: 'FAITH', title: { en: 'x' }, catalogId: 'quran-page' }, null), 'ISLAM');
  assert.equal(taskFaith({ category: 'FAITH', title: { en: 'Evening puja', bn: 'সন্ধ্যা পূজা' } }, 'HINDUISM'), 'HINDUISM');
  assert.equal(taskFaith({ category: 'FITNESS', title: { en: 'Walk 20 minutes' } }, 'ISLAM'), null);
  assert.equal(taskFaith({ category: 'FAITH', title: { en: 'Quiet time' } }, 'NONE'), null);
});

test('switching faith hides the old faith and brings it back on return', () => {
  assert.equal(faithAction({ faith: 'ISLAM', active: true, faithOff: false }, 'HINDUISM'), 'HIDE');
  assert.equal(faithAction({ faith: 'ISLAM', active: false, faithOff: true }, 'ISLAM'), 'SHOW');
  assert.equal(faithAction({ faith: 'ISLAM', active: false, faithOff: false }, 'ISLAM'), null);
  assert.equal(faithAction({ faith: null, active: true, faithOff: false }, 'HINDUISM'), null);
  assert.equal(faithAction({ faith: 'HINDUISM', active: true, faithOff: false }, 'HINDUISM'), null);
});

test('programs and Islamic tools follow the faith', () => {
  assert.equal(programFaith({ slug: 'quran-daily', category: 'FAITH' }, 'HINDUISM'), 'ISLAM');
  assert.equal(programFaith({ slug: 'walk-30', category: 'FITNESS' }, 'ISLAM'), null);
  assert.equal(eligible('faith.quran.reader', { sex: null, religion: 'HINDUISM' }), false);
  assert.equal(eligible('faith.quran.reader', { sex: null, religion: 'ISLAM' }), true);
  assert.equal(eligible('faith.quran.reader', { sex: null, religion: null }), true);
  assert.equal(eligible('faith.quran.plans', { sex: null, religion: 'HINDUISM' }), true);
  assert.equal(eligible('money.zakat', { sex: null, religion: 'CHRISTIANITY' }), false);
});

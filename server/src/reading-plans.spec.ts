import test from 'node:test';
import assert from 'node:assert/strict';
import { PLAN_LISTS, planFinished, plansFor, portionFor } from './reading-plans';

test('each plan list has one entry per day', () => {
  assert.equal(PLAN_LISTS['gita-18']().length, 18);
  assert.equal(PLAN_LISTS['dhammapada-26']().length, 26);
  assert.equal(PLAN_LISTS['bible-gospels-90']().length, 89);
  assert.equal(PLAN_LISTS['bible-luke-30']().length, 30);
});
test('portions: names, splits and the end', () => {
  const gita = { list: PLAN_LISTS['gita-18']() };
  assert.equal(portionFor(gita, 2)?.bn, 'অধ্যায় ৩: কর্মযোগ');
  assert.equal(portionFor(gita, 18), null);
  const luke = PLAN_LISTS['bible-luke-30']();
  assert.equal(luke[0].en, 'Luke 1:1-38');
  assert.equal(luke[1].en, 'Luke 1:39-80');
  assert.equal(luke[29].en, 'Luke 24');
  assert.equal(PLAN_LISTS['bible-gospels-90']()[28].en, 'Mark 1');
  assert.equal(portionFor({ kind: 'PAGE' }, 0), null);
  assert.equal(planFinished(18, 18), true);
  assert.equal(planFinished(18, 17), false);
});
test('a person sees only their own faith, and what they already started', () => {
  const plans = [{ id: 'a', religionCode: 'ISLAM' }, { id: 'b', religionCode: 'HINDUISM' }, { id: 'c', religionCode: 'BUDDHISM' }];
  assert.deepEqual(plansFor(plans, 'HINDUISM', []).map((p) => p.id), ['b']);
  assert.deepEqual(plansFor(plans, 'HINDUISM', ['a']).map((p) => p.id), ['a', 'b']);
  assert.deepEqual(plansFor(plans, 'SECULAR', []), []);
});

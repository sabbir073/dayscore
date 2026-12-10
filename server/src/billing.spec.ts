/** M33 rules: entitlement order, promo checks, prices, store states, invoices, seats and the 10-person aggregate floor. */
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { appleState, applyPromo, csvCell, entitlement, extendPeriod, invoiceTotals, orgAggregates, playState, priceFor, promoProblem, seatProblem, subActive } from './billing-rules';

const now = new Date('2026-12-09T10:00:00Z');
const day = (n: number) => new Date(now.getTime() + n * 86_400_000);
const sub = (o: Partial<Parameters<typeof subActive>[0]>) => ({ planCode: 'PREMIUM_MONTHLY', provider: 'BKASH', status: 'ACTIVE', endsAt: day(10), ...o });

test('subscription states: grace and canceled keep premium to the end; hold, pause and expired do not', () => {
  assert.equal(subActive(sub({}), now), true);
  assert.equal(subActive(sub({ status: 'GRACE' }), now), true);
  assert.equal(subActive(sub({ status: 'CANCELED' }), now), true);
  assert.equal(subActive(sub({ status: 'CANCELED', endsAt: day(-1) }), now), false);
  assert.equal(subActive(sub({ status: 'ON_HOLD' }), now), false);
  assert.equal(subActive(sub({ status: 'PAUSED' }), now), false);
  assert.equal(subActive(sub({ status: 'ACTIVE', endsAt: day(-1) }), now), false);
  assert.equal(subActive(sub({ status: 'ACTIVE', endsAt: null, provider: 'MANUAL' }), now), true);
});

test('entitlement order: own, then family, then institution seat, then day grants', () => {
  const none = { now, own: [], family: [], orgActive: [], premiumUntil: null };
  assert.equal(entitlement(none).premium, false);
  assert.equal(entitlement({ ...none, premiumUntil: day(5) }).source, 'GRANT');
  assert.equal(entitlement({ ...none, premiumUntil: day(-5) }).premium, false);
  assert.equal(entitlement({ ...none, orgActive: [{ endsAt: day(30) }], premiumUntil: day(5) }).source, 'ORG');
  assert.equal(entitlement({ ...none, orgActive: [{ endsAt: day(-1) }] }).premium, false);
  assert.equal(entitlement({ ...none, family: [sub({ planCode: 'FAMILY_MONTHLY' })], orgActive: [{ endsAt: null }] }).source, 'FAMILY');
  const e = entitlement({ ...none, own: [sub({ endsAt: day(3) }), sub({ endsAt: day(40), planCode: 'PREMIUM_YEARLY' })], family: [sub({})] });
  assert.equal(e.source, 'PERSONAL');
  assert.equal(e.planCode, 'PREMIUM_YEARLY');
  assert.deepEqual(e.until, day(40));
  assert.equal(entitlement({ ...none, own: [sub({ status: 'ON_HOLD' })] }).premium, false);
});

test('prices: country price, else BDT in Bangladesh only', () => {
  const plan = { code: 'PREMIUM_MONTHLY', priceBdt: 299, period: 'MONTH', prices: { IN: { amount: 249, currency: 'INR' } } };
  assert.deepEqual(priceFor(plan, 'BD'), { amount: 299, currency: 'BDT' });
  assert.deepEqual(priceFor(plan, 'IN'), { amount: 249, currency: 'INR' });
  assert.equal(priceFor(plan, 'US'), null);
  assert.deepEqual(priceFor({ ...plan, prices: { BD: { amount: 199 } } }, 'BD'), { amount: 199, currency: 'BDT' });
});

test('promo codes: checks in order and the three kinds', () => {
  const p = { code: 'EID50', kind: 'PERCENT', value: 50, plans: [] as string[], maxUses: 2, perUser: 1, used: 0, startsAt: null, endsAt: day(3), active: true };
  assert.equal(promoProblem(null, 'X', 0, now), 'NOT_FOUND');
  assert.equal(promoProblem({ ...p, active: false }, 'X', 0, now), 'NOT_ACTIVE');
  assert.equal(promoProblem({ ...p, startsAt: day(1) }, 'X', 0, now), 'NOT_STARTED');
  assert.equal(promoProblem({ ...p, endsAt: day(-1) }, 'X', 0, now), 'ENDED');
  assert.equal(promoProblem({ ...p, used: 2 }, 'X', 0, now), 'USED_UP');
  assert.equal(promoProblem(p, 'X', 1, now), 'ALREADY_USED');
  assert.equal(promoProblem({ ...p, plans: ['PREMIUM_YEARLY'] }, 'PREMIUM_MONTHLY', 0, now), 'WRONG_PLAN');
  assert.equal(promoProblem(p, 'PREMIUM_MONTHLY', 0, now), null);
  assert.deepEqual(applyPromo(299, p), { amount: 149, discount: 150, freeDays: 0 });
  assert.deepEqual(applyPromo(299, { kind: 'AMOUNT', value: 500 }), { amount: 0, discount: 299, freeDays: 0 });
  assert.deepEqual(applyPromo(299, { kind: 'FREE_DAYS', value: 30 }), { amount: 299, discount: 0, freeDays: 30 });
});

test('paying early extends from the current end', () => {
  assert.deepEqual(extendPeriod(null, now, 'MONTH'), new Date('2027-01-09T10:00:00Z'));
  assert.deepEqual(extendPeriod(day(5), now, 'MONTH'), new Date('2027-01-14T10:00:00Z'));
  assert.deepEqual(extendPeriod(day(-5), now, 'YEAR', 7), new Date('2027-12-16T10:00:00Z'));
});

test('store states map to ours', () => {
  assert.equal(playState('SUBSCRIPTION_STATE_IN_GRACE_PERIOD'), 'GRACE');
  assert.equal(playState('SUBSCRIPTION_STATE_ON_HOLD'), 'ON_HOLD');
  assert.equal(playState('SUBSCRIPTION_STATE_CANCELED'), 'CANCELED');
  assert.equal(playState('nonsense'), 'EXPIRED');
  assert.equal(appleState(1, true), 'ACTIVE');
  assert.equal(appleState(1, false), 'CANCELED');
  assert.equal(appleState(4, true), 'GRACE');
  assert.equal(appleState(5, false), 'REVOKED');
});

test('invoices add VAT on top; seats need an active org with room', () => {
  assert.deepEqual(invoiceTotals(20, 100, 3, 15), { subtotal: 6000, vat: 900, total: 6900 });
  assert.equal(seatProblem({ status: 'ACTIVE', seats: 20, endsAt: day(30) }, 19, now), null);
  assert.equal(seatProblem({ status: 'ACTIVE', seats: 20, endsAt: day(30) }, 20, now), 'NO_SEATS');
  assert.equal(seatProblem({ status: 'ACTIVE', seats: 20, endsAt: day(-1) }, 1, now), 'ORG_ENDED');
  assert.equal(seatProblem({ status: 'PAUSED', seats: 20, endsAt: null }, 1, now), 'ORG_NOT_ACTIVE');
});

test('org admin sees only groups of 10 or more, never people', () => {
  const m = (group: string, active: boolean, done: number) => ({ group, activeDays7: active ? 3 : 0, doneDays30: done, trackedDays30: 20, programsFinished: done > 15 ? 1 : 0 });
  const members = [
    ...Array.from({ length: 12 }, (_, i) => m('Class 8', i < 9, 10 + i)),
    ...Array.from({ length: 8 }, (_, i) => m('Class 9', true, 20)),
  ];
  const r = orgAggregates(members);
  assert.equal(r.overall?.people, 20);
  assert.deepEqual(r.groups.map((g) => g.group), ['Class 8']);
  assert.equal(r.groups[0].activePct, 75);
  assert.equal(r.hiddenPeople, 8);
  assert.ok(!JSON.stringify(r).includes('doneDays30'));
  const tiny = orgAggregates(members.slice(0, 9));
  assert.equal(tiny.overall, null);
  assert.deepEqual(tiny.groups, []);
  assert.equal(tiny.hiddenPeople, 9);
});

test('CSV cells are quoted and formula-safe', () => {
  assert.equal(csvCell('a"b'), '"a""b"');
  assert.equal(csvCell('=HYPERLINK(1)'), `"'=HYPERLINK(1)"`);
  assert.equal(csvCell(null), '""');
});

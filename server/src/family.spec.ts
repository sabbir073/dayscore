/** M31 acceptance (Part 5.6): permission matrix (>= 25 cases), settle-up, budget alerts, allowance dates, chore rota, privacy. */
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import {
  FMember, FSettings, FWallet, budgetLevel, canAddTo, canAdminMembers, canApprove, canConfirmChore, canEditEntry, canLeave, canManage,
  canManageChild, canRequest, canSeePrivate, canSeeShared, canSeeWallet, nextAllowance, rotaFor, settleUp,
} from './family-perms';

const owner: FMember = { id: 'o', role: 'OWNER', userId: 'uo' };
const adult: FMember = { id: 'a', role: 'ADULT', userId: 'ua' };
const teen: FMember = { id: 't', role: 'TEEN', userId: 'ut' };
const child: FMember = { id: 'c', role: 'CHILD', childId: 'ch1' };
const left: FMember = { id: 'x', role: 'ADULT', userId: 'ux', leftAt: new Date() };
const none: FSettings = {};
const open: FSettings = { adultsEditOthers: true, adultsManage: true, adultsApprove: true };
const cash: FWallet = { id: 'w1', kind: 'CASH' };
const shared: FWallet = { id: 'w2', kind: 'SHARED', memberId: 'a' };
const teenPocket: FWallet = { id: 'w3', kind: 'POCKET', memberId: 't' };
const childPocket: FWallet = { id: 'w4', kind: 'POCKET', memberId: 'c' };

const cases: [string, unknown, unknown][] = [
  ['owner sees shared', canSeeShared(owner), true],
  ['adult sees shared', canSeeShared(adult), true],
  ['teen does not see shared', canSeeShared(teen), false],
  ['child profile sees nothing', canSeeShared(child), false],
  ['member who left sees nothing', canSeeShared(left), false],
  ['teen sees own pocket', canSeeWallet(teen, teenPocket), true],
  ['teen cannot see family cash', canSeeWallet(teen, cash), false],
  ['teen cannot see child pocket', canSeeWallet(teen, childPocket), false],
  ['owner adds to cash', canAddTo(owner, cash, none, 5000), true],
  ['adult adds to cash', canAddTo(adult, cash, none, 5000), true],
  ['adult over limit must ask', canAddTo(adult, cash, { adultRequestOver: 1000 }, 5000), 'ASK'],
  ['adult under limit adds', canAddTo(adult, cash, { adultRequestOver: 1000 }, 500), true],
  ['nobody adds to a shared personal account', canAddTo(owner, shared, none, 10), false],
  ['teen adds from own pocket', canAddTo(teen, teenPocket, none, 50), true],
  ['teen cannot add to cash', canAddTo(teen, cash, none, 50), false],
  ['adult cannot spend a child pocket', canAddTo(adult, childPocket, none, 50), false],
  ['owner can post from a child pocket', canAddTo(owner, childPocket, none, 50), true],
  ['child profile cannot add', canAddTo(child, childPocket, none, 5), false],
  ['adult edits own entry', canEditEntry(adult, 'a', none), true],
  ['adult cannot edit others by default', canEditEntry(adult, 'o', none), false],
  ['adult edits others when owner allows', canEditEntry(adult, 'o', open), true],
  ['owner edits anyone', canEditEntry(owner, 'a', none), true],
  ['teen cannot edit others', canEditEntry(teen, 'a', open), false],
  ['teen edits own entry', canEditEntry(teen, 't', none), true],
  ['owner manages budgets', canManage(owner, none), true],
  ['adult cannot manage by default', canManage(adult, none), false],
  ['adult manages when allowed', canManage(adult, open), true],
  ['per-member override beats family switch', canManage({ ...adult, permissions: { manage: false } }, open), false],
  ['per-member grant without family switch', canManage({ ...adult, permissions: { manage: true } }, none), true],
  ['teen never manages', canManage({ ...teen, permissions: { manage: true } }, open), false],
  ['owner approves', canApprove(owner, none, 't'), true],
  ['adult approves when allowed', canApprove(adult, open, 't'), true],
  ['adult cannot approve by default', canApprove(adult, none, 't'), false],
  ['no one approves own request', canApprove(adult, open, 'a'), false],
  ['teen cannot approve', canApprove(teen, open, 'a'), false],
  ['teen can request', canRequest(teen, none), true],
  ['adult requests only with a limit', canRequest(adult, none), false],
  ['adult requests with a limit', canRequest(adult, { adultRequestOver: 2000 }), true],
  ['owner never sees another adult private wallet', canSeePrivate(owner, 'ua'), false],
  ['member sees own private wallet', canSeePrivate(adult, 'ua'), true],
  ['owner manages a child', canManageChild(owner, { parentUserId: 'zz' }), true],
  ['parent adult manages own child', canManageChild(adult, { parentUserId: 'ua' }), true],
  ['other adult cannot manage the child', canManageChild(adult, { parentUserId: 'uo' }), false],
  ['teen cannot manage a child', canManageChild(teen, { parentUserId: 'ut' }), false],
  ['only owner changes roles', [canAdminMembers(owner), canAdminMembers(adult)], [true, false]],
  ['adult can always leave', canLeave(adult, 3), true],
  ['owner with others must hand over', canLeave(owner, 2), 'TRANSFER'],
  ['owner alone can leave', canLeave(owner, 0), true],
  ['child profile does not leave by itself', canLeave(child, 2), false],
  ['adult confirms a teen chore', canConfirmChore(adult, 't'), true],
  ['teen cannot confirm own chore', canConfirmChore(teen, 't'), false],
];

test(`permission matrix: ${cases.length} cases`, () => {
  assert.ok(cases.length >= 25);
  for (const [name, got, want] of cases) assert.deepEqual(got, want, name);
});

test('settle-up between two adults', () => {
  const r = settleUp([{ id: 'o', name: 'O' }, { id: 'a', name: 'A' }], [{ memberId: 'o', amount: 3000 }, { memberId: 'a', amount: 1000 }]);
  assert.equal(r.share, 2000);
  assert.deepEqual(r.transfers, [{ from: 'a', to: 'o', amount: 1000 }]);
});
test('settle-up among three, one paid nothing', () => {
  const r = settleUp([{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }, { id: 'c', name: 'C' }], [{ memberId: 'a', amount: 900 }]);
  assert.deepEqual(r.transfers, [{ from: 'b', to: 'a', amount: 300 }, { from: 'c', to: 'a', amount: 300 }]);
});
test('budget alert fires once at 80 and once at 100', () => {
  assert.equal(budgetLevel(700, 1000), null);
  assert.equal(budgetLevel(800, 1000), 80);
  assert.equal(budgetLevel(900, 1000, 80), null);
  assert.equal(budgetLevel(1000, 1000, 80), 100);
  assert.equal(budgetLevel(1500, 1000, 100), null);
});
test('allowance dates and chore rota', () => {
  assert.equal(nextAllowance('2026-12-09', 'WEEKLY'), '2026-12-16');
  assert.equal(nextAllowance('2026-12-31', 'MONTHLY'), '2027-01-31');
  assert.equal(rotaFor(['a', 'b', 'c'], '2026-12-09', '2026-12-09'), 'a');
  assert.equal(rotaFor(['a', 'b', 'c'], '2026-12-11', '2026-12-09'), 'c');
  assert.equal(rotaFor(['a', 'b', 'c'], '2026-12-12', '2026-12-09'), 'a');
});
test('privacy: family tables are not read by admin, AI, analytics or ads code', () => {
  for (const f of ['admin.ts', 'api-life.ts', 'ads.ts', 'review.ts', 'share.ts']) {
    let src = '';
    try { src = readFileSync(join(__dirname, f), 'utf8'); } catch { continue; }
    assert.ok(!/family(Transaction|Wallet|Budget|Deposit)|spendRequest|allowance\b/.test(src), `${f} must not read family money`);
  }
});

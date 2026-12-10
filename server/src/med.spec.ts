import { test } from 'node:test';
import assert from 'node:assert/strict';
import { daysLeft, maskParty, normalizeSms, parseSms, pillsNow, refillLine, shouldWarn } from './med-rules';
import { smsPatterns } from './seed/p3/sms';

const D = (s: string) => new Date(`${s}T08:00:00Z`);

test('pills left follow the daily use since the last count', () => {
  const s = { pillsLeft: 30, perDay: 2, countedAt: D('2026-12-01'), warnDays: 5 };
  assert.equal(pillsNow(s, D('2026-12-06')), 20);
  assert.equal(daysLeft(s, D('2026-12-06')), 10);
  assert.equal(pillsNow(s, D('2027-01-30')), 0);
  assert.equal(daysLeft({ ...s, perDay: 0 }, D('2026-12-06')), null);
});

test('refill warning fires once per count, inside the window', () => {
  const s = { pillsLeft: 14, perDay: 2, countedAt: D('2026-12-01'), warnDays: 5, lastWarnAt: null as Date | null };
  assert.equal(shouldWarn(s, D('2026-12-02')), false); // 6 days left
  assert.equal(shouldWarn(s, D('2026-12-03')), true); // 5 days left
  assert.equal(shouldWarn({ ...s, lastWarnAt: D('2026-12-03') }, D('2026-12-04')), false);
  assert.equal(shouldWarn({ ...s, lastWarnAt: D('2026-11-20') }, D('2026-12-04')), true); // warned before the recount
  assert.equal(shouldWarn({ ...s, active: false }, D('2026-12-04')), false);
  assert.equal(refillLine('Metformin', 5).bn, 'Metformin ৫ দিনে শেষ হবে');
  assert.equal(refillLine('X', 0).en, 'X runs out today');
});

test('every seeded SMS example parses with its own pattern', () => {
  for (const p of smsPatterns) {
    const r = parseSms(p.example, smsPatterns, p.senderIds[0]);
    assert.ok(r, `no match for ${p.id}`);
    assert.equal(r.patternId, p.id, `${p.id} matched ${r.patternId}`);
    assert.ok(r.amount > 0);
  }
});

test('parsed fields: amount, fee, balance, masked party, TrxID; no hint needed', () => {
  const r = parseSms('You have sent Tk 1,500.50 to 01912345678 successfully. Ref 1. Fee Tk 5.00. Balance Tk 1,018.45. TrxID BKX9 at 01/12/2026 10:25', smsPatterns);
  assert.deepEqual([r?.sender, r?.txType, r?.amount, r?.fee, r?.balance, r?.party, r?.trxId], ['bKash', 'EXPENSE', 1500.5, 5, 1018.45, '…678', 'BKX9']);
  const b = parseSms('Your A/C 12***89 has been debited by BDT 900.00 for POS. Available Balance BDT 4,100.00. EBL', smsPatterns);
  assert.equal(b?.sender, 'Eastern Bank');
  assert.equal(b?.amount, 900);
  assert.equal(parseSms('Your OTP is 123456', smsPatterns), null);
  assert.equal(normalizeSms('Tk ১,২০০'), 'Tk 1,200');
  assert.equal(maskParty('Shwapno-RM12345'), 'Shwapno-RM12345');
});

test('a broken admin regex is skipped, not thrown', () => {
  const r = parseSms('Payment Tk 10.00 to X successful. Balance Tk 1.00. TrxID A1', [{ id: 'bad', sender: 'x', senderIds: [], txType: 'EXPENSE', regex: '(?<amount', label: {} }, ...smsPatterns]);
  assert.equal(r?.sender, 'bKash');
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { parseIntent, readNumber } from './voice-intent';
import type { Cat } from './own-lists';

const cat = (id: string, en: string, bn: string, o: Partial<Cat> = {}): Cat => ({ id, name: { en, bn }, icon: 'x', type: 'EXPENSE', kind: 'MONEY', parentId: null, color: null, own: false, hidden: false, sortOrder: 0, ...o } as Cat);
const cats = [cat('food', 'Food', 'খাবার'), cat('bazar', 'Bazar', 'বাজার'), cat('tea', 'Tea and snacks', 'চা-নাস্তা', { own: true }), cat('salary', 'Salary', 'বেতন', { type: 'INCOME' })];

test('numbers: Bangla digits, commas and simple words', () => {
  assert.equal(readNumber('২০০ টাকা বাজার').value, 200);
  assert.equal(readNumber('1,500 taka rent').value, 1500);
  assert.equal(readNumber('পাঁচশ টাকা বাজার').value, 500);
  assert.equal(readNumber('দুই হাজার পাঁচশ টাকা').value, 2500);
  assert.equal(readNumber('দেড় হাজার টাকা ভাড়া').value, 1500);
  assert.equal(readNumber('২ হাজার টাকা').value, 2000);
  assert.equal(readNumber('আজ মন খারাপ').value, null);
  assert.equal(readNumber('পাঁচশ টাকা বাজার').rest, 'টাকা বাজার');
});
test('money: expense with the person\'s own category, and income', () => {
  assert.deepEqual(parseIntent('২০০ টাকা বাজার', cats), { kind: 'MONEY', type: 'EXPENSE', amount: 200, note: 'বাজার', categoryId: 'bazar' });
  assert.deepEqual(parseIntent('২০০ টাকা চা-নাস্তা', cats), { kind: 'MONEY', type: 'EXPENSE', amount: 200, note: 'চা-নাস্তা', categoryId: 'tea' });
  const inc = parseIntent('বেতন পেলাম ৩০০০০ টাকা', cats);
  assert.equal(inc?.kind === 'MONEY' && inc.type, 'INCOME');
  assert.equal(inc?.kind === 'MONEY' && inc.amount, 30000);
  assert.equal(inc?.kind === 'MONEY' && inc.categoryId, 'salary');
  const learned = parseIntent('৫০ টাকা রিকশা', cats, [{ note: 'রিকশা', categoryId: 'food', n: 3 }]);
  assert.equal(learned?.kind === 'MONEY' && learned.categoryId, 'food');
  assert.equal(parseIntent('spent 120 on lunch', cats)?.kind, 'MONEY');
});
test('water, mood, shopping, to-do and the note fallback', () => {
  assert.deepEqual(parseIntent('পানি খেলাম'), { kind: 'WATER', glasses: 1 });
  assert.deepEqual(parseIntent('দুই গ্লাস পানি খেয়েছি'), { kind: 'WATER', glasses: 2 });
  assert.deepEqual(parseIntent('আজ মন খারাপ'), { kind: 'MOOD', mood: 2 });
  assert.deepEqual(parseIntent('আজ খুব ভালো লাগছে'), { kind: 'MOOD', mood: 5 });
  assert.deepEqual(parseIntent('লবণ লাগবে'), { kind: 'SHOPPING', title: 'লবণ' });
  assert.deepEqual(parseIntent('buy eggs'), { kind: 'SHOPPING', title: 'eggs' });
  assert.equal(parseIntent('কাল সকালে ব্যাংকে যেতে হবে')?.kind, 'TODO');
  assert.deepEqual(parseIntent('remind me to call the doctor'), { kind: 'TODO', title: 'call the doctor' });
  assert.deepEqual(parseIntent('আজ সকালের রোদটা সুন্দর ছিল'), { kind: 'NOTE', text: 'আজ সকালের রোদটা সুন্দর ছিল' });
  assert.equal(parseIntent('   '), null);
  // "পানির বিল ৫০০ টাকা" is money, not a glass of water.
  assert.equal(parseIntent('পানির বিল ৫০০ টাকা', cats)?.kind, 'MONEY');
});

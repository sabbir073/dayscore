import test from 'node:test';
import assert from 'node:assert/strict';
import { dupName, familyCats, familyDup, guessCategory, mergeCats, moveBudgetLines, moveFamilyLines, norm, rootOf, type CatRow } from './own-lists';

const row = (id: string, en: string, bn: string, o: Partial<CatRow> = {}): CatRow => ({ id, userId: null, name: { en, bn }, icon: 'circle', share: 0, type: 'EXPENSE', sortOrder: 0, kind: 'MONEY', parentId: null, color: null, ...o });
const rows = [
  row('cat_food', 'Food', 'খাবার', { sortOrder: 1 }), row('cat_rent', 'Rent', 'বাসা ভাড়া', { sortOrder: 0 }), row('cat_other', 'Other', 'অন্যান্য', { sortOrder: 9 }),
  row('cat_food_out', 'Eating out', 'বাইরে খাওয়া', { parentId: 'cat_food', sortOrder: 2 }),
  row('u1', 'চা-নাস্তা', 'চা-নাস্তা', { userId: 'me', sortOrder: 3 }),
];

test('own lists: a person\'s changes sit on top of the admin defaults', () => {
  const list = mergeCats(rows, [{ categoryId: 'cat_rent', hidden: true, sortOrder: null, icon: null, color: null, name: null }, { categoryId: 'cat_food', hidden: false, sortOrder: -1, icon: 'apple', color: '#FF8A3D', name: 'খানাপিনা' }]);
  const food = list.find((c) => c.id === 'cat_food')!;
  assert.equal(food.name.bn, 'খানাপিনা'); assert.equal(food.icon, 'apple'); assert.equal(food.color, '#FF8A3D'); assert.equal(food.renamed, true);
  assert.equal(list.find((c) => c.id === 'cat_rent')!.hidden, true);
  assert.equal(list.find((c) => c.id === 'u1')!.own, true);
  assert.equal(list[0].id, 'cat_food', 'the person\'s order wins');
  // Admin row itself is untouched.
  assert.deepEqual(rows[0].name, { en: 'Food', bn: 'খাবার' });
});

test('own lists: hiding a category hides its sub-categories too', () => {
  const list = mergeCats(rows, [{ categoryId: 'cat_food', hidden: true, sortOrder: null, icon: null, color: null, name: null }]);
  assert.equal(list.find((c) => c.id === 'cat_food_out')!.hidden, true);
});

test('own lists: duplicate names are caught in either language and ignore case, spaces and hyphens', () => {
  const list = mergeCats(rows, []);
  assert.equal(norm(' Chā - Nāsta '), norm('chā nāsta'));
  assert.ok(dupName(list, 'food', { type: 'EXPENSE', kind: 'MONEY' }));
  assert.ok(dupName(list, 'খাবার', { type: 'EXPENSE', kind: 'MONEY' }));
  assert.ok(dupName(list, 'চা নাস্তা', { type: 'EXPENSE', kind: 'MONEY' }));
  assert.equal(dupName(list, 'Food', { type: 'INCOME', kind: 'MONEY' }), null, 'income side is a separate list');
  assert.equal(dupName(list, 'Food', { type: 'EXPENSE', kind: 'MONEY', parentId: 'cat_rent' }), null, 'a sub-category may reuse a top name');
  assert.equal(dupName(list, 'চা-নাস্তা', { type: 'EXPENSE', kind: 'MONEY', exceptId: 'u1' }), null, 'renaming to itself is fine');
});

test('own lists: a sub-category counts under its parent', () => {
  assert.equal(rootOf(rows, 'cat_food_out'), 'cat_food');
  assert.equal(rootOf(rows, 'cat_rent'), 'cat_rent');
  assert.equal(rootOf(rows, 'gone'), 'gone');
  assert.equal(rootOf(rows, null), null);
});

test('own lists: a typed line finds the person\'s own category and learns their words', () => {
  const list = mergeCats(rows, []);
  assert.equal(guessCategory('২০০ টাকা চা-নাস্তা', list), 'u1');
  assert.equal(guessCategory('lunch eating out 350', list), 'cat_food_out');
  assert.equal(guessCategory('৫০ টাকা রিকশা', list), null);
  assert.equal(guessCategory('৫০ টাকা রিকশা', list, [{ note: 'রিকশা', categoryId: 'cat_rent', n: 3 }]), 'cat_rent', 'a word used before is remembered');
  const hidden = mergeCats(rows, [{ categoryId: 'cat_rent', hidden: true, sortOrder: null, icon: null, color: null, name: null }]);
  assert.equal(guessCategory('রিকশা', hidden, [{ note: 'রিকশা', categoryId: 'cat_rent', n: 3 }]), null, 'never picks a hidden category');
});

test('own lists: removing a category moves its budget into the target line', () => {
  const out = moveBudgetLines([{ categoryId: 'u1', amount: '500.50' }, { categoryId: 'cat_other', amount: 1000 }, { categoryId: 'cat_food', amount: '3000' }], ['u1'], 'cat_other');
  assert.deepEqual(out, [{ categoryId: 'cat_other', amount: '1500.50' }, { categoryId: 'cat_food', amount: '3000.00' }]);
});

test('family list: defaults, then own, Other last; hidden rows drop out but fixed ones never do', () => {
  const d = [{ id: 'bazar', name: { en: 'Bazar', bn: 'বাজার' }, icon: 'x' }, { id: 'eid', name: { en: 'Eid', bn: 'ঈদ' } }, { id: 'other', name: { en: 'Other', bn: 'অন্যান্য' } }];
  const s = { own: [{ id: 'fc_1', name: { en: 'Cow feed', bn: 'গরুর খাবার' } }], hidden: ['eid', 'bazar'], renamed: { bazar: { en: 'Market', bn: 'হাট' } } };
  assert.deepEqual(familyCats(d, s).map((c) => c.id), ['bazar', 'fc_1', 'other']);
  assert.equal(familyCats(d, s)[0].name.bn, 'হাট');
  assert.equal(familyCats(d, s, true).find((c) => c.id === 'eid')?.hidden, true);
  assert.equal(familyDup(familyCats(d, s), ' গরুর  খাবার ')?.id, 'fc_1');
  assert.equal(familyDup(familyCats(d, s), 'গরুর খাবার', 'fc_1'), null);
  assert.deepEqual(moveFamilyLines([{ cat: 'fc_1', amount: 500 }, { cat: 'other', amount: 200 }], 'fc_1', 'other'), [{ cat: 'other', amount: 700 }]);
});

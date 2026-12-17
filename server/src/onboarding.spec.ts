import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evalRule, ruleError } from './onboarding-expr';
import { analyse, bmiOf, keepBacked, LifeInput, topThree } from './lifeplan';
import { ONBOARDING_QUESTIONS } from './seed/seed-onboarding';

const base: LifeInput = {
  age: 30, sex: 'MALE', heightCm: null, weightKg: null, waistCm: null, conditions: [], pregnancy: null, profession: null, religion: null,
  goals: [], glasses: false, screenWork: false, smoking: false, wakeTime: '06:00', sleepTime: '23:00', children: 0, parentsAway: false, medicines: [],
};

/** Which seeded questions a person sees, given their answers and computed values. */
const shown = (vars: Record<string, unknown>) => ONBOARDING_QUESTIONS.filter((q) => evalRule((q as any).showIf ?? null, vars)).map((q) => q.key);

test('showIf: comparisons, lists, has, unknown names', () => {
  assert.equal(evalRule("sex == 'FEMALE' && age >= 15 && age <= 50", { sex: 'FEMALE', age: 32 }), true);
  assert.equal(evalRule("sex == 'FEMALE' && age >= 15 && age <= 50", { sex: 'FEMALE', age: 55 }), false);
  assert.equal(evalRule("profession in ['HOMEMAKER', 'RETIRED']", { profession: 'RETIRED' }), true);
  assert.equal(evalRule("!(household has 'PARENTS')", { household: ['SPOUSE', 'PARENTS'] }), false);
  assert.equal(evalRule("!(household has 'PARENTS')", {}), true);
  assert.equal(evalRule('consentHealth == true', {}), false);
  assert.equal(evalRule('', {}), true);
  assert.equal(evalRule('false', {}), false);
});

test('showIf: admin rules are checked before saving', () => {
  assert.equal(ruleError("age >= 15 && sex == 'FEMALE'"), null);
  assert.notEqual(ruleError('age >= '), null);
  for (const q of ONBOARDING_QUESTIONS) assert.equal(ruleError((q as any).showIf ?? null), null, q.key);
});

test('B.5: an unmarried male student never sees children or pregnancy', () => {
  const keys = shown({ maritalStatus: 'SINGLE', sex: 'MALE', age: 20, profession: 'STUDENT', consentHealth: true });
  assert.ok(!keys.includes('children'));
  assert.ok(!keys.includes('pregnancy'));
  assert.ok(!keys.includes('pregnancyDate'));
  assert.ok(!keys.includes('shift'));
  assert.ok(keys.includes('body') && keys.includes('medicines'));
});

test('B.5: a married working mother sees children and pregnancy; no consent hides health', () => {
  const keys = shown({ maritalStatus: 'MARRIED', sex: 'FEMALE', age: 34, profession: 'OFFICE', consentHealth: true });
  assert.ok(keys.includes('children') && keys.includes('pregnancy') && keys.includes('workTimes'));
  const none = shown({ maritalStatus: 'MARRIED', sex: 'FEMALE', age: 34, consentHealth: false });
  for (const k of ['body', 'eyes', 'conditions', 'pregnancy', 'medicines']) assert.ok(!none.includes(k), k);
});

test('B.3: BMI uses the WHO Asian cut-offs', () => {
  assert.equal(bmiOf(170, 70), 24.2);
  const ids = (w: number) => analyse({ ...base, heightCm: 170, weightKg: w }).map((r) => r.id).filter((i) => i.startsWith('bmi.'));
  assert.deepEqual(ids(50), ['bmi.under']);
  assert.deepEqual(ids(60), ['bmi.normal']);
  assert.deepEqual(ids(70), ['bmi.over']);
  assert.deepEqual(ids(80), ['bmi.obese']);
});

test('B.3: no weight numbers for under-18s or an eating-disorder flag', () => {
  for (const x of [{ ...base, age: 16 }, { ...base, edFlag: true }]) {
    const r = analyse({ ...x, heightCm: 170, weightKg: 80 });
    assert.ok(r.every((y) => y.value === undefined || !y.id.startsWith('bmi.')));
    assert.ok(r.every((y) => !/\d+(\.\d)?\s*(kg|BMI)/i.test(y.text.en)));
  }
});

test('B.5 persona: working mother with diabetes, glasses and two medicines', () => {
  const r = analyse({
    ...base, age: 36, sex: 'FEMALE', heightCm: 155, weightKg: 62, conditions: ['DIABETES'], profession: 'OFFICE', religion: 'ISLAM',
    glasses: true, children: 2, medicines: [{ name: 'Metformin', times: ['08:00', '20:00'] }, { name: 'Vitamin D', times: ['14:00'] }],
  });
  const ids = r.map((x) => x.id);
  for (const id of ['cond.diabetes', 'med.0', 'med.1', 'eyes.rest', 'family.kids', 'faith.prayers', 'ex.moderate', 'base.water']) assert.ok(ids.includes(id), id);
  const plan = new Set(r.flatMap((x) => x.plan));
  for (const id of ['breakfast', 'sugar-check', 'walk-20', 'eye-rest', 'tpl:tpl_fajr']) assert.ok(plan.has(id), id);
  assert.ok(r.find((x) => x.id === 'cond.diabetes')!.doctor);
  assert.equal(topThree(r).length, 3);
});

test('B.5: the AI summary keeps only lines backed by a rule', () => {
  const rules = analyse({ ...base, conditions: ['HYPERTENSION'] });
  const kept = keepBacked([
    { rule: 'cond.bp', text: 'Less salt and a daily walk.' },
    { rule: 'cond.cure', text: 'This tea cures blood pressure.' },
    { rule: '', text: 'Made up.' },
  ], rules);
  assert.deepEqual(kept.map((k) => k.rule), ['cond.bp']);
});

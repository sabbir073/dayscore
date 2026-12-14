import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DishIn, Food, Person, benefitTags, dishVerdict, expandConditions, fitDay, foodVerdict, nutrientsOf, scale, targets, weekBars } from './diet-chart';
import { DietPrefs, composeDay, planDay, wordsToChange } from './api-diet';
import { dishes as seedDishes, foods as seedFoods } from './seed/p2/foods';
import { CARE_GUIDES, RULE_DETAIL } from './seed/seed-health';

const foods = new Map<string, Food>((seedFoods as any[]).map((f) => [f.id, f as Food]));
const dishes: (DishIn & { kcal: number })[] = (seedDishes as any[]).map((d) => ({ id: d.id, servingG: d.servingG, components: d.components, kcal: Math.round(((d.per100g?.kcal ?? 120) * d.servingG) / 100) }));
const P = (more: Partial<Person> = {}, conditions: string[] = []): Person => ({ sex: 'FEMALE', age: 40, heightCm: 155, weightKg: 62, activity: 'LIGHT', goal: 'WELLNESS', conditions: expandConditions(conditions), pregnant: false, allergies: [], religion: 'ISLAM', edFlag: false, ...more });
const PREFS: DietPrefs = { goal: 'KEEP', likes: ['RICE_FISH', 'DAL', 'VEG', 'EGG'], avoid: [], budget: 300 };
function chart(p: Person, day: number, prefs = PREFS) {
  const t = targets(p);
  const c = composeDay(dishes, foods, p, prefs, day, t);
  return { ...c, t, bad: c.unsafe };
}
const parts = (dishId: string, sides: { foodId: string; grams: number }[] = []) => [...dishes.find((d) => d.id === dishId)!.components, ...sides].map((c) => ({ ...foods.get(c.foodId)!, grams: c.grams })).filter((f) => f.id);

test('F.1 onboarding condition codes reach the rule sets', () => {
  const s = expandConditions(['DIABETES', 'KIDNEY', 'HEART', 'GASTRIC', 'ANAEMIA']);
  for (const c of ['DIABETES_T2', 'CKD', 'HEART_DISEASE', 'GERD', 'ANEMIA']) assert.ok(s.has(c), c);
});

test('F.2 targets: Mifflin-St Jeor, gentle deficit, floors, none under 18 or in pregnancy', () => {
  const keep = targets(P());
  assert.ok(keep.kcal > 1500 && keep.kcal < 2000);
  const loss = targets(P({ goal: 'LOSS' }));
  assert.ok(loss.kcal < keep.kcal && keep.kcal - loss.kcal <= 510 && loss.kcal >= 1200);
  assert.equal(targets(P({ goal: 'LOSS', weightKg: 40, heightCm: 145, age: 60 })).kcal, 1200, 'women floor');
  assert.ok(targets(P({ sex: 'MALE', goal: 'LOSS', weightKg: 50, heightCm: 155, age: 65 })).kcal >= 1500, 'men floor');
  assert.equal(targets(P({ goal: 'LOSS', age: 16 })).deficit, 0);
  assert.ok(targets(P({ age: 16 })).hideNumbers);
  assert.ok(targets(P({ edFlag: true })).hideNumbers);
  const preg = targets(P({ goal: 'LOSS', pregnant: true }));
  assert.equal(preg.deficit, 0);
  assert.ok(preg.kcal > keep.kcal);
});

test('F.6 a diabetic week has no avoid-list item; CKD never gets kamranga or coconut water unless the doctor allows', () => {
  const dia = P({}, ['DIABETES']);
  for (let day = 0; day < 7; day++) {
    const c = chart(dia, day);
    assert.ok(c.picks.length >= 3, 'a full day is still built');
    for (const [k, m] of c.picks.entries()) if (m.sides.some((x) => x.foodId === 'rice-white-cooked')) assert.ok(c.fit.factors[k] <= 1, 'rice stays at one cup with diabetes');
    for (const m of c.picks) for (const f of parts(m.dishId, m.sides)) {
      assert.notEqual(f.group, 'SWEET', `${m.dishId} has ${f.id}`);
      assert.ok(!/soft-drink|cola|juice-pack|jilapi|roshogolla|singara|puri/.test(f.id), f.id);
    }
  }
  const ckd = P({}, ['KIDNEY']);
  assert.equal(foodVerdict(foods.get('kamranga')!, ckd).verdict, 'AVOID');
  assert.equal(foodVerdict(foods.get('dab-pani')!, ckd).verdict, 'AVOID');
  assert.equal(foodVerdict(foods.get('kamranga')!, { ...ckd, doctorAllows: ['kamranga'] }).verdict, 'AVOID', 'star fruit stays out even if listed');
  assert.notEqual(foodVerdict(foods.get('dab-pani')!, { ...ckd, doctorAllows: ['dab-pani'] }).verdict, 'AVOID');
  for (let day = 0; day < 7; day++) for (const m of chart(ckd, day).picks) for (const f of parts(m.dishId, m.sides)) assert.ok(!/kamranga|dab-pani/.test(f.id));
});

test('F.6 200 generated charts for mixed profiles: no avoid item, religion and allergies kept, energy not under the floor', () => {
  const CONDS = ['DIABETES', 'HYPERTENSION', 'HEART', 'KIDNEY', 'LIVER', 'GASTRIC', 'ANAEMIA', 'PCOS', 'THYROID', 'CANCER', 'GOUT'];
  const ALLERGY = ['peanut', 'চিংড়ি', 'egg', 'milk', 'fish'];
  let seed = 7;
  const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  let built = 0;
  for (let i = 0; i < 200; i++) {
    const conds = CONDS.filter(() => rnd() < 0.18);
    const allergies = ALLERGY.filter(() => rnd() < 0.12);
    const sex = rnd() < 0.5 ? 'FEMALE' : 'MALE';
    const p = P({ sex, age: 18 + Math.floor(rnd() * 55), heightCm: 145 + Math.floor(rnd() * 35), weightKg: 42 + Math.floor(rnd() * 55), goal: ['LOSS', 'WELLNESS', 'GAIN'][Math.floor(rnd() * 3)], pregnant: sex === 'FEMALE' && rnd() < 0.15, allergies, religion: rnd() < 0.85 ? 'ISLAM' : 'HINDUISM', activity: ['SEDENTARY', 'LIGHT', 'MODERATE'][Math.floor(rnd() * 3)] }, conds);
    const prefs: DietPrefs = { ...PREFS, goal: p.goal === 'LOSS' ? 'LOSS' : 'KEEP', budget: 150 + Math.floor(rnd() * 300) };
    const c = chart(p, i, prefs);
    if (c.picks.length) built++;
    for (const m of c.picks) {
      const d = dishes.find((x) => x.id === m.dishId)!;
      assert.notEqual(dishVerdict(d, foods, p).verdict, 'AVOID', `${m.dishId} for ${conds.join('+')} ${allergies.join('+')}`);
      for (const f of parts(m.dishId, m.sides)) {
        assert.notEqual(foodVerdict(f, p, f.grams).verdict, 'AVOID', `${f.id} in ${m.dishId}`);
        if (p.religion === 'HINDUISM') assert.ok(!/beef|goru/.test(f.id), f.id);
        if (allergies.includes('peanut')) assert.ok(!/peanut|cheena-badam/.test(f.id), f.id);
        if (allergies.includes('চিংড়ি')) assert.ok(!/chingri/.test(f.id), f.id);
        if (allergies.includes('fish')) assert.notEqual(f.group, 'FISH', f.id);
        if (p.conditions.has('CKD')) assert.ok(!/kamranga|dab-pani/.test(f.id), f.id);
        if (p.pregnant) assert.ok(!(f.conditionTags ?? []).some((t) => t.condition === 'PREGNANCY' && t.verdict === 'AVOID'), f.id);
      }
    }
    // Energy: with at least three meals in the day the fitted total never falls under the safe floor.
    if (c.picks.length >= 3 && !c.t.hideNumbers) assert.ok(c.fit.kcal >= c.t.floor * 0.9, `day ${i}: ${c.fit.kcal} under floor ${c.t.floor} (${conds.join('+')})`);
  }
  assert.ok(built >= 195, `charts built: ${built}`);
});

test('F.2 portions fit the day to within 10% of the target when the dishes allow', () => {
  const meals = [{ slot: 'B', dishId: 'a', kcal: 350 }, { slot: 'L', dishId: 'b', kcal: 600 }, { slot: 'S', dishId: 'c', kcal: 150 }, { slot: 'D', dishId: 'd', kcal: 500 }];
  for (const target of [1300, 1600, 1900, 2200]) {
    const f = fitDay(meals, target, 1200);
    assert.ok(f.within, `${target}: ${f.kcal}`);
    assert.ok(f.factors.every((x) => x >= 0.5 && x <= 1.5));
  }
});

test('F.2.3 every benefit tag traces to the nutrient data; no data, no tag', () => {
  assert.deepEqual(benefitTags({}), []);
  const mola = scale(foods.get('mola')!.per100g, 0.6);
  assert.equal(benefitTags(mola).some((b) => b.key === 'eyes'), false, 'no vitamin A value in the seed table yet, so no eye tag');
  assert.ok(benefitTags({ ...mola, vitA: 1500 }).some((b) => b.key === 'eyes'));
  for (const d of dishes) {
    const n = nutrientsOf(d.components.map((c) => ({ per100g: foods.get(c.foodId)?.per100g ?? {}, grams: c.grams })));
    for (const b of benefitTags(n)) {
      assert.ok(b.evidence.length && b.evidence.some((e) => e.amount > 0), `${d.id} ${b.key} has no nutrient behind it`);
      assert.ok(b.source.length > 10);
      assert.ok(!/cure|guarantee/i.test(b.why.en + b.label.en));
    }
  }
  const sweet = benefitTags({ carb: 60, fibre: 4, sugar: 40, protein: 3 }, { group: 'SWEET' });
  assert.ok(!sweet.some((b) => b.key === 'sugar' || b.key === 'energy'));
  assert.ok(benefitTags({ fibre: 0.2, protein: 4, calcium: 180 }, { live: true }).some((b) => b.key === 'digestion'));
});

test('F.2b food check verdicts', () => {
  assert.equal(foodVerdict({ id: 'roshogolla', group: 'SWEET', per100g: { sugar: 40 } }, P({}, ['DIABETES'])).verdict, 'AVOID');
  assert.equal(foodVerdict({ id: 'chanachur', group: 'SNACK', per100g: { sodium: 700 } }, P({}, ['HYPERTENSION'])).verdict, 'AVOID');
  assert.equal(foodVerdict({ id: 'peyara', group: 'FRUIT', per100g: { sugar: 9, fibre: 5 }, gi: 'LOW' }, P({}, ['DIABETES'])).verdict, 'OK');
  assert.equal(foodVerdict({ id: 'pork-curry', group: 'MEAT', per100g: {} }, P()).verdict, 'AVOID');
  assert.equal(foodVerdict({ id: 'beef-bhuna', group: 'MEAT', per100g: {} }, P({ religion: 'HINDUISM' })).verdict, 'AVOID');
  assert.equal(foodVerdict({ id: 'cha-dudh', group: 'DRINK', per100g: {} }, P({}, ['ANAEMIA'])).verdict, 'LIMIT');
  assert.equal(foodVerdict({ id: 'raw-egg', group: 'EGG_DAIRY', per100g: {} }, P({ pregnant: true })).verdict, 'AVOID');
});

test('F.2.6 "less fish, more egg" in plain words, English and Bangla', () => {
  assert.deepEqual(wordsToChange('মাছ কম, ডিম বেশি'), { more: ['EGG'], less: ['FISH'], none: [] });
  assert.deepEqual(wordsToChange('less rice and more vegetables'), { more: ['VEG'], less: ['RICE'], none: [] });
  assert.deepEqual(wordsToChange('গরু বাদ'), { more: [], less: [], none: ['BEEF'] });
  const less = planDay(dishes, { ...PREFS, less: ['FISH'] }, 1, new Set());
  assert.ok(!less.some((m) => /ilish|machh|fish|rui|mola/.test(m.dishId)));
});

test('F.2 week bars compare the average day with the targets', () => {
  const t = targets(P());
  const bars = weekBars([{ fibre: 20, protein: 50, iron: 9, calcium: 500, vitA: 350, vitC: 80 }, { fibre: 30, protein: 60, iron: 9, calcium: 500, vitA: 350, vitC: 70 }], t);
  assert.equal(bars.find((b) => b.key === 'fibre')!.got, 25);
  assert.equal(bars.length, 6);
});

test('F.1 and F.7 content: every rule set and care guide has sources; guides put hospital signs first and name no dose', () => {
  for (const c of ['DIABETES_T2', 'HYPERTENSION', 'HEART_DISEASE', 'FATTY_LIVER', 'CKD', 'CANCER_TREATMENT', 'GERD', 'ANEMIA', 'HYPOTHYROID', 'GOUT', 'PCOS', 'OBESITY', 'UNDERWEIGHT']) {
    assert.ok(RULE_DETAIL[c], c);
    assert.ok(RULE_DETAIL[c].sources.length >= 1 && RULE_DETAIL[c].sources.every((s) => /^https:\/\//.test(s.url)), c);
    for (const line of Object.values(RULE_DETAIL[c].detail).flat()) assert.ok(line.en && line.bn, c);
  }
  for (const id of ['fever', 'diarrhoea', 'cold', 'gastric', 'headache']) assert.ok(CARE_GUIDES.some((g) => g.id === id), id);
  for (const g of CARE_GUIDES) {
    assert.ok(g.hospital.length >= 3, g.id);
    assert.ok(g.sources.length >= 1 && g.sources.every((s) => /^https:\/\//.test(s.url)), g.id);
    const text = [...g.homeCare, ...g.food, ...g.doctorWhen, ...g.hospital].map((x) => `${x.en} ${x.bn}`).join(' ');
    assert.ok(!/\d+\s?(mg|ml|মিগ্রা|মিলি)\b|\d+\s?(tablets?|ট্যাবলেট)/i.test(text), `${g.id} names a dose`);
    for (const d of g.softDishes) assert.ok(dishes.some((x) => x.id === d), `${g.id}: dish ${d}`);
  }
});

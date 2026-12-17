/**
 * M48 (Master Part F.1, F.2, F.2b): the pure rules behind the diet chart. No database and no AI here, so every rule
 * is testable: energy and nutrient targets, the blocking safety check, benefit tags computed from nutrient data,
 * portion fitting, the weekly "what your body gets" bars and the food check verdict.
 */
import { L } from './common';

export type Nut = { kcal?: number; protein?: number; carb?: number; fat?: number; fibre?: number; sugar?: number; sodium?: number; potassium?: number; iron?: number; calcium?: number; vitC?: number; vitA?: number; omega3?: number; zinc?: number };
export type Food = { id: string; group: string; per100g: Nut; gi?: string | null; conditionTags?: { condition: string; verdict: 'GOOD' | 'LIMIT' | 'AVOID'; reason: L }[]; name?: L };
export type DishIn = { id: string; components: { foodId: string; grams: number }[]; servingG: number; name?: L };
export type Person = {
  sex: 'MALE' | 'FEMALE' | null; age: number | null; heightCm: number | null; weightKg: number | null; activity: string; goal: string;
  conditions: Set<string>; pregnant: boolean; breastfeeding?: boolean; allergies: string[]; religion: string | null; edFlag: boolean;
  /** CKD only: foods the doctor allowed although they are high in potassium (entered by the user). */
  doctorAllows?: string[];
};

/** Onboarding codes and older codes mapped to the rule-set codes of Part F.1. */
export const CONDITION_ALIAS: Record<string, string[]> = {
  DIABETES: ['DIABETES_T2'], HEART: ['HEART_DISEASE'], KIDNEY: ['CKD'], LIVER: ['FATTY_LIVER'], THYROID: ['HYPOTHYROID'], CANCER: ['CANCER_TREATMENT'],
  GASTRIC: ['GERD'], ANAEMIA: ['ANEMIA'], HEART_FAILURE: ['HEART_DISEASE'], DIABETES_T1: ['DIABETES_T2'], HIGH_BP: ['HYPERTENSION'],
};
export function expandConditions(list: Iterable<string>) {
  const set = new Set<string>();
  for (const c of list) { set.add(c); for (const x of CONDITION_ALIAS[c] ?? []) set.add(x); }
  return set;
}

const BAND_AGE: Record<string, number> = { UNDER_18: 15, '13-17': 15, '18_29': 24, '18-29': 24, '30_44': 37, '30-44': 37, '45_59': 52, '45-64': 54, '60_PLUS': 67, '65+': 70 };
export const ageFromBand = (band: string | null | undefined) => (band ? BAND_AGE[band] ?? null : null);
const ACT: Record<string, number> = { SEDENTARY: 1.2, LOW: 1.2, LIGHT: 1.375, MODERATE: 1.55, ACTIVE: 1.725, HIGH: 1.725 };

export type Targets = { kcal: number; protein: number; carb: number; fat: number; fibre: number; water: number; iron: number; calcium: number; vitA: number; vitC: number; sodiumMax: number; hideNumbers: boolean; floor: number; deficit: number; known: boolean };
export type TargetCfg = { kcalFloorWomen?: number; kcalFloorMen?: number; maxDeficit?: number };

/** F.2 step 1. Mifflin-St Jeor x activity; a gentle deficit for weight loss, never under the floor, none under 18 or in pregnancy. */
export function targets(p: Person, cfg: TargetCfg = {}): Targets {
  const female = p.sex === 'FEMALE';
  const known = !!(p.weightKg && p.heightCm && p.age && p.sex);
  const w = p.weightKg ?? (female ? 55 : 65), h = p.heightCm ?? (female ? 155 : 167), a = p.age ?? 35;
  const bmr = 10 * w + 6.25 * h - 5 * a + (female ? -161 : 5);
  const tdee = bmr * (ACT[p.activity] ?? 1.375);
  const floor = female ? cfg.kcalFloorWomen ?? 1200 : cfg.kcalFloorMen ?? 1500;
  const minor = a < 18;
  let kcal = tdee, deficit = 0;
  const wantsLoss = p.goal === 'LOSS' || p.conditions.has('OBESITY') || p.conditions.has('FATTY_LIVER');
  if (wantsLoss && !minor && !p.pregnant && !p.breastfeeding && !p.edFlag && !p.conditions.has('UNDERWEIGHT')) {
    deficit = Math.min(cfg.maxDeficit ?? 500, tdee * 0.2);
    kcal = Math.max(floor, tdee - deficit);
    deficit = Math.round(tdee - kcal);
  } else if (p.goal === 'GAIN' || p.conditions.has('UNDERWEIGHT')) kcal = tdee + 300;
  if (p.pregnant) kcal = tdee + 300; // second and third trimester average (Part G refines by week)
  if (p.breastfeeding) kcal = tdee + 450;
  kcal = Math.max(floor, Math.round(kcal / 10) * 10);
  // Protein: 0.8 g/kg, 1.0 for loss, gain and older adults, 1.1 in pregnancy; CKD stays at 0.8 unless the doctor sets it.
  let perKg = 0.8;
  if (wantsLoss || p.goal === 'GAIN' || a >= 60) perKg = 1.0;
  if (p.pregnant || p.breastfeeding) perKg = 1.1;
  if (p.conditions.has('CKD')) perKg = 0.8;
  const protein = Math.round(w * perKg);
  const fat = Math.round((kcal * 0.27) / 9);
  const carb = Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4));
  return {
    kcal, protein, carb, fat, fibre: Math.round((kcal / 1000) * 14), water: Math.min(12, Math.max(6, Math.round((w * 30) / 250))),
    iron: female && a < 51 ? (p.pregnant ? 27 : 18) : 8, calcium: a >= 51 ? 1200 : 1000, vitA: female ? 700 : 900, vitC: female ? 75 : 90,
    sodiumMax: p.conditions.has('HYPERTENSION') || p.conditions.has('HEART_DISEASE') || p.conditions.has('CKD') ? 1500 : 2000,
    hideNumbers: minor || p.edFlag, floor, deficit, known,
  };
}

// ---- Safety check (F.2 step 4) --------------------------------------------------------------------------------------

export type Verdict = 'AVOID' | 'LIMIT' | 'OK' | 'GOOD';
export type Reason = { code: string; text: L };
const R = (code: string, en: string, bn: string): Reason => ({ code, text: { en, bn } });
const id = (re: RegExp) => (f: Food) => re.test(f.id);

/** Allergy words a person may type, mapped to the foods they rule out. */
const ALLERGY: { re: RegExp; hit: (f: Food) => boolean }[] = [
  { re: /peanut|চিনা ?বাদাম|chinabadam/i, hit: id(/peanut|cheena-badam|chanachur/) },
  { re: /nut|বাদাম/i, hit: (f) => f.group === 'NUT' || /badam|peanut|cashew|kaju|pesta|walnut|akhrot/.test(f.id) },
  { re: /shrimp|prawn|shellfish|চিংড়ি|chingri|crab|কাঁকড়া/i, hit: id(/chingri|shrimp|prawn|crab|kakra|lobster/) },
  { re: /fish|মাছ/i, hit: (f) => f.group === 'FISH' },
  { re: /egg|ডিম/i, hit: id(/(^|-)(dim|egg)(-|$)|omelet|custard|mayonnaise/) },
  { re: /milk|dairy|lactose|দুধ/i, hit: id(/milk|dudh|doi|cheese|ponir|paneer|ghee|butter|makhon|chhana|custard|payesh|shemai|lassi|borhani|kheer|ice-cream/) },
  { re: /gluten|wheat|গম|আটা/i, hit: id(/atta|ruti|paratha|bread|pauruti|noodle|pasta|suji|biscuit|cake|luchi|naan|singara|samosa|puri|moida|maida/) },
  { re: /beef|গরু/i, hit: id(/beef|goru|nihari|tehari|kala-bhuna|halim/) },
  { re: /brinjal|eggplant|বেগুন/i, hit: id(/begun/) },
  { re: /soy|সয়া/i, hit: id(/soy/) },
];

const SUGARY_DRINK = /soft-drink|cola|soda|juice-pack|packaged-juice|energy-drink|sherbet|shorbot|milk-shake|milk-chocolate-drink|chocolate-milk|milk-flavoured|cha-dudh-chini|lassi-sweet|frooto|squash|syrup|tang/;
const DEEP_FRIED = /singara|samosa|puri|piyaju|beguni|chop|jilapi|fuchka|french-fr|fried-chicken|paratha|luchi|chanachur|chips|nimki|mughlai|pakora/;
const TOBACCO = /jorda|zarda|tobacco|gul(-|$)/;
const ALCOHOL = /alcohol|beer|wine|whisky|vodka|(^|-)rum(-|$)/;
const PORK = /pork|bacon|(^|-)ham(-|$)|salami-pork/;
const BEEF = /beef|goru|nihari|tehari|kala-bhuna|shami-kebab|halim-beef/;
const RAW_RISK = /raw-egg|kacha-dim|unpasteur|raw-milk|sushi|street|fuchka|chotpoti|borhani-street|half-boil|poached-soft/;

/**
 * One food against one person. Reviewer tags on the food come first; the hard guard rails below hold even when a food
 * has no tag yet, so a new or untagged food can never slip an avoid item into a chart.
 */
export function foodVerdict(f: Food, p: Person, grams?: number): { verdict: Verdict; reasons: Reason[] } {
  const avoid: Reason[] = [], limit: Reason[] = [], good: Reason[] = [];
  // Salt, potassium and sugar are judged on the amount in the portion when it is known (5 g of garlic is not 100 g).
  const raw = f.per100g ?? {};
  const n: Nut = grams != null && grams < 100 ? { ...raw, sodium: ((raw.sodium ?? 0) * grams) / 100, potassium: ((raw.potassium ?? 0) * grams) / 100 } : raw;
  const has = (c: string) => p.conditions.has(c);
  for (const t of f.conditionTags ?? []) {
    if (!has(t.condition) && !(t.condition === 'PREGNANCY' && p.pregnant)) continue;
    (t.verdict === 'AVOID' ? avoid : t.verdict === 'LIMIT' ? limit : good).push({ code: t.condition, text: t.reason });
  }
  // Religion and personal choice
  if (ALCOHOL.test(f.id)) avoid.push(R('ALCOHOL', 'Alcohol is left out of every plan.', 'অ্যালকোহল কোনো প্ল্যানে রাখা হয় না।'));
  if (TOBACCO.test(f.id)) avoid.push(R('TOBACCO', 'Tobacco harms the heart and mouth.', 'তামাক হার্ট ও মুখের ক্ষতি করে।'));
  if (p.religion === 'ISLAM' && PORK.test(f.id)) avoid.push(R('RELIGION', 'Not halal.', 'হালাল নয়।'));
  if ((p.religion === 'HINDUISM' || p.religion === 'HINDU') && BEEF.test(f.id)) avoid.push(R('RELIGION', 'Left out for your faith.', 'আপনার ধর্মীয় কারণে বাদ।'));
  // Allergies
  for (const a of p.allergies) for (const rule of ALLERGY) if (rule.re.test(a) && rule.hit(f)) { avoid.push(R('ALLERGY', `You told me you are allergic to ${a}.`, `আপনি জানিয়েছেন ${a}-তে আপনার অ্যালার্জি।`)); break; }
  // Diabetes: sugar and sweets
  if (has('DIABETES_T2') || has('PREDIABETES')) {
    if (f.group === 'SWEET' || SUGARY_DRINK.test(f.id) || ((f.group === 'DRINK' || f.group === 'SNACK') && (n.sugar ?? 0) >= 8)) avoid.push(R('DIABETES_T2', 'Raises blood sugar fast.', 'রক্তে সুগার দ্রুত বাড়ায়।'));
    else if (DEEP_FRIED.test(f.id)) avoid.push(R('DIABETES_T2', 'Deep-fried snack: refined flour and oil.', 'ডুবো তেলে ভাজা: ময়দা আর তেল বেশি।'));
    else if (f.gi === 'HIGH' || (n.sugar ?? 0) >= 12) limit.push(R('DIABETES_T2', 'Keep the portion small; it raises sugar quickly.', 'অল্প খান; সুগার দ্রুত বাড়ায়।'));
  }
  if ((has('PCOS') || has('FATTY_LIVER') || has('OBESITY') || has('GOUT')) && (SUGARY_DRINK.test(f.id) || (f.group === 'DRINK' && (n.sugar ?? 0) >= 8))) avoid.push(R('SUGARY_DRINK', 'Sugary drinks work against your goal.', 'মিষ্টি পানীয় আপনার লক্ষ্যের বিপরীতে কাজ করে।'));
  if ((has('FATTY_LIVER') || has('OBESITY')) && DEEP_FRIED.test(f.id)) avoid.push(R('FRIED', 'Deep-fried food adds a lot of oil.', 'ডুবো তেলে ভাজা খাবারে তেল অনেক বেশি।'));
  if ((has('PCOS') || has('FATTY_LIVER') || has('OBESITY')) && f.group === 'SWEET') limit.push(R('SWEET', 'Sweets only now and then, a small piece.', 'মিষ্টি মাঝে মাঝে, ছোট এক টুকরো।'));
  // Blood pressure, heart, kidney: salt
  if (has('HYPERTENSION') || has('HEART_DISEASE') || has('CKD') || has('STROKE_HISTORY')) {
    if (/achar|shutki|chanachur|instant-noodle|sausage|salami|nugget|chips|salted/.test(f.id) || (n.sodium ?? 0) >= 800) avoid.push(R('SALT', 'Very salty; it pushes blood pressure up.', 'লবণ খুব বেশি; প্রেশার বাড়ায়।'));
    else if ((n.sodium ?? 0) >= 400) limit.push(R('SALT', 'Salty; keep it small.', 'লবণ বেশি; অল্প খান।'));
  }
  if (has('HEART_DISEASE') || has('STROKE_HISTORY')) {
    if (/dalda|vanaspati|margarine/.test(f.id) || DEEP_FRIED.test(f.id)) avoid.push(R('HEART_DISEASE', 'Trans fat and deep-fried food strain the heart.', 'ট্রান্স ফ্যাট আর ডুবো তেলে ভাজা হার্টের জন্য ক্ষতিকর।'));
    else if (/ghee|butter|makhon|mutton|beef|khasi/.test(f.id) && !/lean/.test(f.id)) limit.push(R('HEART_DISEASE', 'High in saturated fat; small and seldom.', 'স্যাচুরেটেড ফ্যাট বেশি; অল্প ও কম।'));
  }
  // Kidney disease: star fruit always; potassium unless the doctor allowed it
  if (has('CKD')) {
    if (/kamranga|star-fruit/.test(f.id)) avoid.push(R('CKD', 'Star fruit can be harmful with kidney disease.', 'কিডনি রোগে কামরাঙা ক্ষতিকর হতে পারে।'));
    else if (!(p.doctorAllows ?? []).includes(f.id)) {
      if (/dab-pani|coconut-water/.test(f.id) || (n.potassium ?? 0) >= 350) avoid.push(R('CKD', 'High in potassium. Only if your doctor allows it.', 'পটাশিয়াম বেশি। ডাক্তার অনুমতি দিলে তবেই।'));
      else if ((n.potassium ?? 0) >= 250) limit.push(R('CKD', 'Has a fair amount of potassium; follow your doctor\'s limit.', 'পটাশিয়াম আছে; ডাক্তারের সীমা মেনে খান।'));
    }
    if (/cola|processed-cheese/.test(f.id)) avoid.push(R('CKD', 'High in phosphorus.', 'ফসফরাস বেশি।'));
  }
  if (has('GOUT') && (/liver|kolija|mogoj|brain|bhuri|sardine|shutki/.test(f.id) || ALCOHOL.test(f.id))) avoid.push(R('GOUT', 'High in purines; can trigger a flare.', 'পিউরিন বেশি; ব্যথা বাড়াতে পারে।'));
  else if (has('GOUT') && (BEEF.test(f.id) || /mutton|khasi|chingri/.test(f.id))) limit.push(R('GOUT', 'Red meat and some seafood in small amounts only.', 'লাল মাংস ও কিছু সামুদ্রিক খাবার অল্প পরিমাণে।'));
  if (has('GERD') && (/(^|-)(cha|tea|coffee)(-|$)|morich|chili|jhal/.test(f.id) || DEEP_FRIED.test(f.id))) limit.push(R('GERD', 'Can bring on burning; keep it light.', 'বুক জ্বালা বাড়াতে পারে; কম খান।'));
  if (has('ANEMIA') && /(^|-)(cha|tea)(-|$)/.test(f.id)) limit.push(R('ANEMIA', 'Not with meals: tea blocks iron.', 'খাবারের সাথে নয়: চা আয়রন শোষণ কমায়।'));
  if ((p.pregnant || has('CANCER_TREATMENT')) && RAW_RISK.test(f.id)) avoid.push(R('FOOD_SAFETY', 'Raw, undercooked or street food is risky for you now.', 'কাঁচা, আধাসেদ্ধ বা রাস্তার খাবার এখন আপনার জন্য ঝুঁকির।'));
  const verdict: Verdict = avoid.length ? 'AVOID' : limit.length ? 'LIMIT' : good.length ? 'GOOD' : 'OK';
  return { verdict, reasons: avoid.length ? avoid : limit.length ? limit : good };
}

/** A dish is as safe as its least safe ingredient. LIMIT ingredients do not block a dish; the portion step handles them. */
export function dishVerdict(d: DishIn, foods: Map<string, Food>, p: Person): { verdict: Verdict; reasons: Reason[]; unknown: string[] } {
  const reasons: Reason[] = [], unknown: string[] = [];
  let worst: Verdict = 'OK', good = false;
  // The dish's own name is checked too (for example a "fried" dish made of safe ingredients).
  const self = foodVerdict({ id: d.id, group: 'DISH', per100g: {} }, p);
  if (self.verdict === 'AVOID') return { verdict: 'AVOID', reasons: self.reasons, unknown };
  for (const c of d.components ?? []) {
    const f = foods.get(c.foodId);
    if (!f) { unknown.push(c.foodId); continue; }
    const v = foodVerdict(f, p, c.grams);
    if (v.verdict === 'AVOID') { worst = 'AVOID'; reasons.push(...v.reasons); }
    else if (v.verdict === 'LIMIT' && worst !== 'AVOID') { worst = 'LIMIT'; reasons.push(...v.reasons); }
    else if (v.verdict === 'GOOD') good = true;
  }
  return { verdict: worst === 'OK' && good ? 'GOOD' : worst, reasons, unknown };
}

// ---- Nutrients and benefit tags (F.2 step 3) --------------------------------------------------------------------------

const KEYS: (keyof Nut)[] = ['kcal', 'protein', 'carb', 'fat', 'fibre', 'sugar', 'sodium', 'potassium', 'iron', 'calcium', 'vitC', 'vitA', 'omega3', 'zinc'];
export function nutrientsOf(parts: { per100g: Nut; grams: number }[]): Nut {
  const out: Nut = {};
  for (const k of KEYS) out[k] = Math.round(parts.reduce((s, x) => s + ((x.per100g?.[k] ?? 0) * x.grams) / 100, 0) * 10) / 10;
  return out;
}
export const scale = (n: Nut, f: number): Nut => Object.fromEntries(KEYS.map((k) => [k, Math.round((n[k] ?? 0) * f * 10) / 10])) as Nut;
export const sum = (list: Nut[]): Nut => Object.fromEntries(KEYS.map((k) => [k, Math.round(list.reduce((s, n) => s + (n[k] ?? 0), 0) * 10) / 10])) as Nut;

export type Benefit = { key: string; label: L; icon: string; why: L; evidence: { nutrient: keyof Nut; amount: number; unit: string }[]; source: string };
export type BenefitCfg = Partial<Record<'fibre' | 'protein' | 'iron' | 'calcium' | 'vitA' | 'vitC' | 'omega3' | 'satFatMaxPct', number>>;
export const BENEFIT_DEFAULTS: Required<BenefitCfg> = { fibre: 4, protein: 10, iron: 2.5, calcium: 150, vitA: 150, vitC: 20, omega3: 0.3, satFatMaxPct: 35 };
const FCT = 'Food Composition Table for Bangladesh (INFS, University of Dhaka, 2013); USDA FoodData Central';
const SRC: Record<string, string> = {
  full: `${FCT}; WHO Healthy diet fact sheet`, energy: `${FCT}; WHO Healthy diet fact sheet`, eyes: `${FCT}; WHO Vitamin A deficiency`, iron: `${FCT}; WHO Anaemia fact sheet`,
  bones: `${FCT}; WHO/FAO Vitamin and mineral requirements`, heart: `${FCT}; WHO Cardiovascular diseases fact sheet`, sugar: `${FCT}; WHO Diabetes fact sheet`,
  digestion: `${FCT}; WHO Healthy diet fact sheet`, skin: `${FCT}; WHO/FAO Vitamin and mineral requirements`, immunity: `${FCT}; WHO/FAO Vitamin and mineral requirements`,
};

/**
 * Tags are computed from the serving's nutrients only, so each one traces to data. `gi` and `group` refine two tags
 * (steady energy needs a non-sweet food, blood sugar needs a low or medium GI). No data, no tag.
 */
export function benefitTags(n: Nut, meta: { gi?: string | null; group?: string; live?: boolean } = {}, cfg: BenefitCfg = {}): Benefit[] {
  const c = { ...BENEFIT_DEFAULTS, ...cfg };
  const v = (k: keyof Nut) => n[k] ?? 0;
  const ev = (k: keyof Nut, unit: string) => ({ nutrient: k, amount: v(k), unit });
  const out: Benefit[] = [];
  const add = (key: string, en: string, bn: string, icon: string, whyEn: string, whyBn: string, evidence: Benefit['evidence']) => out.push({ key, label: { en, bn }, icon, why: { en: whyEn, bn: whyBn }, evidence, source: SRC[key] });
  const sweet = meta.group === 'SWEET' || v('sugar') > 15;
  if (v('fibre') >= c.fibre || v('protein') >= c.protein) add('full', 'Keeps you full', 'খিদে কমায়', 'utensils', 'Fibre and protein digest slowly, so hunger comes back later.', 'আঁশ আর প্রোটিন ধীরে হজম হয়, তাই খিদে দেরিতে লাগে।', [ev('fibre', 'g'), ev('protein', 'g')]);
  if (!sweet && v('carb') >= 20 && v('fibre') >= 3) add('energy', 'Steady energy', 'শক্তি দেয়', 'zap', 'Carbohydrate with fibre releases energy slowly through the day.', 'আঁশসহ শর্করা সারা দিন ধীরে ধীরে শক্তি দেয়।', [ev('carb', 'g'), ev('fibre', 'g')]);
  if (v('vitA') >= c.vitA) add('eyes', 'Good for the eyes', 'চোখের জন্য ভালো', 'eye', 'Vitamin A keeps the eyes working well in dim light.', 'ভিটামিন এ কম আলোয় দেখতে সাহায্য করে।', [ev('vitA', 'µg')]);
  if (v('iron') >= c.iron) add('iron', 'Builds blood', 'রক্ত বাড়ায়', 'droplets', 'Iron is needed to make haemoglobin.', 'হিমোগ্লোবিন তৈরিতে আয়রন লাগে।', [ev('iron', 'mg')]);
  if (v('calcium') >= c.calcium) add('bones', 'Strong bones', 'হাড় মজবুত', 'bone', 'Calcium keeps bones and teeth strong.', 'ক্যালসিয়াম হাড় ও দাঁত মজবুত রাখে।', [ev('calcium', 'mg')]);
  if (v('omega3') >= c.omega3 || (v('fibre') >= c.fibre + 2 && v('fat') <= 8 && v('sodium') < 300)) add('heart', 'Good for the heart', 'হার্টের জন্য ভালো', 'heart', 'Omega-3 fat and fibre help keep blood fats in a healthy range.', 'ওমেগা-৩ আর আঁশ রক্তের চর্বি ঠিক রাখতে সাহায্য করে।', [ev('omega3', 'g'), ev('fibre', 'g')]);
  if (!sweet && meta.gi !== 'HIGH' && v('fibre') >= 3 && v('sugar') <= 10) add('sugar', 'Steady blood sugar', 'সুগার নিয়ন্ত্রণে', 'activity', 'Fibre slows how fast sugar enters the blood.', 'আঁশ রক্তে সুগার ওঠার গতি কমায়।', [ev('fibre', 'g'), ev('sugar', 'g')]);
  if (v('fibre') >= c.fibre + 1 || meta.live) add('digestion', 'Helps digestion', 'হজমে সাহায্য', 'leaf', meta.live ? 'Live cultures support a healthy gut.' : 'Fibre keeps digestion regular.', meta.live ? 'জীবন্ত ব্যাকটেরিয়া পেট ভালো রাখে।' : 'আঁশ হজম নিয়মিত রাখে।', [ev('fibre', 'g')]);
  if (v('protein') >= c.protein && v('vitC') >= c.vitC) add('skin', 'Skin and hair', 'ত্বক ও চুল', 'sparkles', 'Protein and vitamin C are needed to build skin and hair.', 'ত্বক ও চুল গঠনে প্রোটিন আর ভিটামিন সি লাগে।', [ev('protein', 'g'), ev('vitC', 'mg')]);
  if (v('vitC') >= c.vitC * 1.5) add('immunity', 'Supports immunity', 'রোগ প্রতিরোধ', 'shield', 'Vitamin C supports the body\'s defences.', 'ভিটামিন সি শরীরের প্রতিরোধ ক্ষমতায় সাহায্য করে।', [ev('vitC', 'mg')]);
  return out;
}

// ---- Fitting a day to the target (F.2 step 3) -------------------------------------------------------------------------

export type DayMeal = { slot: string; dishId: string; kcal: number; /** the largest share of a serving this meal may grow to (1 for a limited food such as rice with diabetes) */ max?: number };
const STEPS = [0.5, 0.75, 1, 1.25, 1.5];
/**
 * Portions move in quarter steps between half and one and a half servings until the day is within 10% of the target.
 * The biggest meals move first. Returns one factor per meal; the day never goes under the floor when it can be avoided.
 */
export function fitDay(meals: DayMeal[], target: number, floor = 0): { factors: number[]; kcal: number; within: boolean } {
  const f = meals.map(() => 1);
  const total = () => meals.reduce((s, m, i) => s + m.kcal * f[i], 0);
  const order = meals.map((m, i) => i).sort((a, b) => meals[b].kcal - meals[a].kcal);
  for (let guard = 0; guard < 40; guard++) {
    const t = total();
    if (Math.abs(t - target) <= target * 0.1 && t >= floor) break;
    const up = t < target;
    const cap = (k: number) => meals[k].max ?? 1.5;
    const i = order.find((k) => (up ? f[k] < cap(k) : f[k] > 0.5));
    if (i == null) break;
    const next = STEPS[STEPS.indexOf(f[i]) + (up ? 1 : -1)];
    // Do not overshoot to the other side by more than we are off now.
    const after = t + meals[i].kcal * (next - f[i]);
    if (Math.abs(after - target) >= Math.abs(t - target) && t >= floor) {
      const j = order.slice().reverse().find((k) => (up ? f[k] < cap(k) : f[k] > 0.5) && Math.abs(t + meals[k].kcal * (STEPS[STEPS.indexOf(f[k]) + (up ? 1 : -1)] - f[k]) - target) < Math.abs(t - target));
      if (j == null) break;
      f[j] = STEPS[STEPS.indexOf(f[j]) + (up ? 1 : -1)];
    } else f[i] = next;
  }
  const kcal = Math.round(total());
  return { factors: f, kcal, within: Math.abs(kcal - target) <= target * 0.1 && kcal >= floor };
}

/** A portion in home measures: rice in cups, roti in pieces, the rest as a share of a plate or bowl. */
export function portionLabel(d: DishIn, factor: number, foods: Map<string, Food>): L {
  const bn = (x: number) => String(x).replace(/\d/g, (c) => '০১২৩৪৫৬৭৮৯'[Number(c)]).replace('.', '.');
  const frac = (x: number) => (x === 0.5 ? ['half', 'আধা'] : x === 0.75 ? ['three quarters of a', 'পৌনে এক'] : x === 1 ? ['1', '১'] : x === 1.25 ? ['1 and a quarter', 'সোয়া এক'] : ['1 and a half', 'দেড়']);
  const parts: { en: string; bn: string }[] = [];
  for (const c of d.components ?? []) {
    const g = c.grams * factor, f = foods.get(c.foodId);
    if (/rice|bhat|polao|khichuri/.test(c.foodId) && g >= 60) { const cups = Math.max(0.5, Math.round((g / 160) * 2) / 2); parts.push({ en: `${cups} cup rice`, bn: `ভাত ${bn(cups)} কাপ` }); }
    else if (/ruti|roti|paratha|bread/.test(c.foodId)) { const pcs = Math.max(1, Math.round(g / 40)); parts.push({ en: `${pcs} ${f?.name?.en ?? 'roti'}`, bn: `${f?.name?.bn ?? 'রুটি'} ${bn(pcs)}টি` }); }
    else if (/(^|-)(dim|egg)(-|$)/.test(c.foodId)) { const pcs = Math.max(1, Math.round(g / 50)); parts.push({ en: `${pcs} egg`, bn: `ডিম ${bn(pcs)}টি` }); }
  }
  if (parts.length) return { en: parts.map((x) => x.en).join(', '), bn: parts.map((x) => x.bn).join(', ') };
  const [en, b] = frac(factor);
  return { en: `${en} serving (${Math.round(d.servingG * factor)} g)`, bn: `${b} পরিবেশন (${bn(Math.round(d.servingG * factor))} গ্রাম)` };
}

// ---- The week: what the body gets (F.2 section 4) ---------------------------------------------------------------------

export type Bar = { key: string; label: L; got: number; target: number; unit: string; pct: number };
export function weekBars(days: Nut[], t: Targets): Bar[] {
  const n = Math.max(1, days.length);
  const avg = (k: keyof Nut) => Math.round((days.reduce((s, d) => s + (d[k] ?? 0), 0) / n) * 10) / 10;
  const bar = (key: keyof Nut, en: string, bn: string, target: number, unit: string): Bar => ({ key, label: { en, bn }, got: avg(key), target, unit, pct: Math.min(150, Math.round((avg(key) / Math.max(1, target)) * 100)) });
  return [bar('fibre', 'Fibre', 'ফাইবার', t.fibre, 'g'), bar('protein', 'Protein', 'প্রোটিন', t.protein, 'g'), bar('iron', 'Iron', 'আয়রন', t.iron, 'mg'), bar('calcium', 'Calcium', 'ক্যালসিয়াম', t.calcium, 'mg'), bar('vitA', 'Vitamin A', 'ভিটামিন এ', t.vitA, 'µg'), bar('vitC', 'Vitamin C', 'ভিটামিন সি', t.vitC, 'mg')];
}

/** Better swaps beside the "eat less / avoid" list. Each swap is itself checked against the person before it is shown. */
export const SWAPS: { code: string; avoid: L; why: L; swapId: string; swap: L }[] = [
  { code: 'DIABETES_T2', avoid: { en: 'Sweets', bn: 'মিষ্টি' }, why: { en: 'Raises sugar fast', bn: 'সুগার দ্রুত বাড়ায়' }, swapId: 'peyara', swap: { en: 'Guava', bn: 'পেয়ারা' } },
  { code: 'DIABETES_T2', avoid: { en: 'Soft drinks, packaged juice', bn: 'কোমল পানীয়, প্যাকেট জুস' }, why: { en: 'Liquid sugar', bn: 'তরল চিনি' }, swapId: 'lebu-pani', swap: { en: 'Lemon water without sugar', bn: 'চিনি ছাড়া লেবু পানি' } },
  { code: 'DIABETES_T2', avoid: { en: 'Singara, puri', bn: 'শিঙাড়া, পুরি' }, why: { en: 'Refined flour and oil', bn: 'ময়দা আর তেল' }, swapId: 'chola-bhaja', swap: { en: 'Roasted chickpeas', bn: 'ভাজা ছোলা' } },
  { code: 'SALT', avoid: { en: 'Extra salt, pickle, dried fish', bn: 'কাঁচা লবণ, আচার, শুঁটকি' }, why: { en: 'Pushes pressure up', bn: 'প্রেশার বাড়ায়' }, swapId: 'lebu', swap: { en: 'Lemon and fresh herbs for taste', bn: 'স্বাদের জন্য লেবু আর ধনেপাতা' } },
  { code: 'SALT', avoid: { en: 'Chanachur, chips', bn: 'চানাচুর, চিপস' }, why: { en: 'Salt and oil', bn: 'লবণ আর তেল' }, swapId: 'chola-bhaja', swap: { en: 'Roasted chickpeas', bn: 'ভাজা ছোলা' } },
  { code: 'HEART_DISEASE', avoid: { en: 'Dalda, deep-fried food', bn: 'ডালডা, ডুবো তেলে ভাজা' }, why: { en: 'Trans fat', bn: 'ট্রান্স ফ্যাট' }, swapId: 'mach-jhol', swap: { en: 'Fish curry with little oil', bn: 'কম তেলে মাছের ঝোল' } },
  { code: 'CKD', avoid: { en: 'Star fruit, coconut water', bn: 'কামরাঙা, ডাবের পানি' }, why: { en: 'Risky for kidneys', bn: 'কিডনির জন্য ঝুঁকি' }, swapId: 'apple', swap: { en: 'Apple or guava, as your doctor allows', bn: 'আপেল বা পেয়ারা, ডাক্তারের অনুমতিমতো' } },
  { code: 'SUGARY_DRINK', avoid: { en: 'Sugary drinks', bn: 'মিষ্টি পানীয়' }, why: { en: 'Empty calories', bn: 'শুধু ক্যালরি' }, swapId: 'pani', swap: { en: 'Water, or lemon water without sugar', bn: 'পানি বা চিনি ছাড়া লেবু পানি' } },
  { code: 'FRIED', avoid: { en: 'Deep-fried snacks', bn: 'ডুবো তেলে ভাজা নাস্তা' }, why: { en: 'A lot of oil', bn: 'তেল অনেক বেশি' }, swapId: 'chola-bhaja', swap: { en: 'Roasted chickpeas or fruit', bn: 'ভাজা ছোলা বা ফল' } },
  { code: 'GERD', avoid: { en: 'Late, oily, spicy meals', bn: 'রাতে দেরিতে তেল-ঝাল খাবার' }, why: { en: 'Brings on burning', bn: 'বুক জ্বালা বাড়ায়' }, swapId: 'doi', swap: { en: 'Early light dinner, curd', bn: 'আগে হালকা রাতের খাবার, দই' } },
  { code: 'ANEMIA', avoid: { en: 'Tea with meals', bn: 'খাবারের সাথে চা' }, why: { en: 'Blocks iron', bn: 'আয়রন শোষণ কমায়' }, swapId: 'lebu', swap: { en: 'Lemon with the meal, tea an hour later', bn: 'খাবারে লেবু, চা এক ঘণ্টা পরে' } },
  { code: 'GOUT', avoid: { en: 'Organ meat, dried fish', bn: 'কলিজা-মগজ, শুঁটকি' }, why: { en: 'High in purines', bn: 'পিউরিন বেশি' }, swapId: 'dim', swap: { en: 'Egg, low-fat milk', bn: 'ডিম, কম ফ্যাটের দুধ' } },
];
export function avoidList(p: Person): typeof SWAPS {
  const c = p.conditions, codes = new Set<string>();
  if (c.has('DIABETES_T2') || c.has('PREDIABETES')) codes.add('DIABETES_T2');
  if (c.has('HYPERTENSION') || c.has('HEART_DISEASE') || c.has('CKD') || c.has('STROKE_HISTORY')) codes.add('SALT');
  for (const k of ['HEART_DISEASE', 'CKD', 'GERD', 'ANEMIA', 'GOUT']) if (c.has(k)) codes.add(k);
  if (c.has('PCOS') || c.has('FATTY_LIVER') || c.has('OBESITY')) { codes.add('SUGARY_DRINK'); codes.add('FRIED'); }
  if (!codes.size) { codes.add('SUGARY_DRINK'); codes.add('FRIED'); }
  return SWAPS.filter((s) => codes.has(s.code));
}

/** The short plain reason a chart fits this person, used when AI is off (and as the fact base when it is on). */
export function whyLine(p: Person, t: Targets): L {
  const c = p.conditions;
  if (c.has('DIABETES_T2')) return { en: 'To keep your sugar steady: one cup of rice with dal and greens, no sweets or sugary drinks, and fruit in small portions.', bn: 'আপনার সুগার নিয়ন্ত্রণে রাখতে: ভাত এক কাপ, সাথে ডাল আর শাক; মিষ্টি ও মিষ্টি পানীয় বাদ, ফল অল্প করে।' };
  if (c.has('CKD')) return { en: 'Built around your kidney limits: low salt, no star fruit or coconut water. Your doctor\'s limits come first.', bn: 'কিডনির সীমা মেনে সাজানো: লবণ কম, কামরাঙা ও ডাবের পানি বাদ। ডাক্তারের দেওয়া সীমা সবার আগে।' };
  if (c.has('HYPERTENSION') || c.has('HEART_DISEASE')) return { en: 'Low in salt and fried food, with vegetables, dal and fish to look after your heart and pressure.', bn: 'লবণ আর ভাজা কম; সবজি, ডাল আর মাছ দিয়ে সাজানো, যাতে হার্ট ও প্রেশার ভালো থাকে।' };
  if (p.pregnant) return { en: 'Extra iron, calcium and protein for you and the baby, with only well-cooked, safe food.', bn: 'আপনার ও শিশুর জন্য বাড়তি আয়রন, ক্যালসিয়াম আর প্রোটিন; সব খাবার ভালোভাবে রান্না করা।' };
  if (t.deficit > 0) return { en: 'A gentle plan for slow, steady weight loss: filling food, less oil, no sugary drinks.', bn: 'ধীরে, স্থিরভাবে ওজন কমানোর প্ল্যান: পেট ভরে এমন খাবার, তেল কম, মিষ্টি পানীয় বাদ।' };
  if (c.has('ANEMIA')) return { en: 'Iron-rich greens, dal and fish with lemon or guava, so your body takes the iron in.', bn: 'আয়রনসমৃদ্ধ শাক, ডাল আর মাছ, সাথে লেবু বা পেয়ারা, যাতে শরীর আয়রন ভালো নেয়।' };
  return { en: 'A balanced plate of familiar food: half vegetables, a quarter fish, dal or egg, a quarter rice or roti.', bn: 'চেনা খাবারে সুষম প্লেট: অর্ধেক সবজি, সিকিভাগ মাছ-ডাল-ডিম, সিকিভাগ ভাত বা রুটি।' };
}

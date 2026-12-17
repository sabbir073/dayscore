/**
 * M46 B.3: the life analysis, rules first. Pure: takes what onboarding learned and returns rule outputs, each with
 * an id, plain words and the plan items it asks for. The AI only rewrites these in the companion's voice
 * (see LifePlanController.explain); a sentence that does not name one of these rule ids is dropped.
 */
import type { L } from './common';

export type LifeInput = {
  age: number | null; sex: 'MALE' | 'FEMALE' | null; heightCm: number | null; weightKg: number | null; waistCm: number | null;
  conditions: string[]; pregnancy: string | null; profession: string | null; religion: string | null; goals: string[];
  glasses: boolean; screenWork: boolean; smoking: boolean; wakeTime: string | null; sleepTime: string | null;
  children: number; parentsAway: boolean; medicines: { name: string; times: string[] }[]; edFlag?: boolean;
};

export type RuleOut = {
  id: string; kind: 'BODY' | 'FOCUS' | 'RISK' | 'FAITH' | 'FOOD' | 'EXERCISE'; text: L; doctor?: boolean; plan: string[];
  /** numbers shown on the summary card, hidden for under-18s and an eating-disorder flag */
  value?: number;
};

const l = (en: string, bn: string): L => ({ en, bn });
const mins = (t: string | null) => (t && /^\d\d:\d\d/.test(t) ? Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5)) : null);

/** WHO Asian BMI cut-offs (B.3), changeable in admin through AppConfig lifeplan.bmi. */
export const BMI_CUTS = { under: 18.5, normal: 23, over: 25 };

export function bmiOf(h: number | null, w: number | null) {
  return h && w ? Math.round((w / (h / 100) ** 2) * 10) / 10 : null;
}

export function analyse(x: LifeInput, cuts = BMI_CUTS): RuleOut[] {
  const out: RuleOut[] = [];
  const hideNumbers = (x.age != null && x.age < 18) || !!x.edFlag;
  const has = (re: RegExp) => x.conditions.some((c) => re.test(c));

  // Body
  const bmi = bmiOf(x.heightCm, x.weightKg);
  if (bmi != null && !hideNumbers) {
    if (bmi < cuts.under) out.push({ id: 'bmi.under', kind: 'BODY', value: bmi, plan: ['breakfast', 'lunch', 'dinner'], text: l(`Your BMI is ${bmi}, a little under the healthy range. Regular meals will help.`, `আপনার BMI ${bmi}, সুস্থ সীমার একটু নিচে। নিয়মিত খাবার কাজে দেবে।`) });
    else if (bmi < cuts.normal) out.push({ id: 'bmi.normal', kind: 'BODY', value: bmi, plan: [], text: l(`Your BMI is ${bmi}, in the healthy range. Well done.`, `আপনার BMI ${bmi}, সুস্থ সীমার মধ্যে। চমৎকার।`) });
    else if (bmi < cuts.over) out.push({ id: 'bmi.over', kind: 'BODY', value: bmi, plan: ['walk-20'], text: l(`Your BMI is ${bmi}, a little above the healthy range for South Asians. A daily walk helps.`, `আপনার BMI ${bmi}, দক্ষিণ এশীয়দের সুস্থ সীমার একটু ওপরে। প্রতিদিন হাঁটা কাজে দেবে।`) });
    else out.push({ id: 'bmi.obese', kind: 'RISK', value: bmi, plan: ['walk-20', 'water-8'], doctor: true, text: l(`Your BMI is ${bmi}. Losing a little weight slowly lowers the risk of diabetes and heart trouble.`, `আপনার BMI ${bmi}। ধীরে ধীরে একটু ওজন কমালে ডায়াবেটিস ও হৃদরোগের ঝুঁকি কমে।`) });
  }
  if (x.waistCm && x.heightCm && !hideNumbers) {
    const r = Math.round((x.waistCm / x.heightCm) * 100) / 100;
    if (r >= 0.5) out.push({ id: 'waist.high', kind: 'RISK', value: r, plan: ['walk-20'], text: l('Your waist is more than half your height. Belly fat raises the risk of diabetes; walking and less sugar help.', 'আপনার কোমরের মাপ উচ্চতার অর্ধেকের বেশি। পেটের মেদ ডায়াবেটিসের ঝুঁকি বাড়ায়; হাঁটা আর কম চিনি কাজে দেবে।') });
  }

  // Conditions (Part F.1 rule sets)
  if (has(/DIABET/)) out.push({ id: 'cond.diabetes', kind: 'FOOD', doctor: true, plan: ['sugar-check', 'walk-after-meal', 'breakfast'], text: l('Diabetes: a low-sugar breakfast, a short walk after lunch and a sugar check before breakfast.', 'ডায়াবেটিস: কম চিনির নাশতা, দুপুরের খাবারের পর একটু হাঁটা আর নাশতার আগে সুগার মাপা।') });
  if (has(/HYPERTENSION|BP/)) out.push({ id: 'cond.bp', kind: 'FOOD', doctor: true, plan: ['bp-check', 'walk-20'], text: l('High blood pressure: less salt, a daily walk and a daily blood pressure check.', 'উচ্চ রক্তচাপ: কম লবণ, প্রতিদিন হাঁটা আর প্রতিদিন রক্তচাপ মাপা।') });
  if (has(/HEART|KIDNEY|LIVER|CANCER/)) out.push({ id: 'cond.serious', kind: 'RISK', doctor: true, plan: [], text: l('For your heart, kidney, liver or cancer care, follow your doctor first; exercise stays gentle.', 'হৃদ্‌যন্ত্র, কিডনি, লিভার বা ক্যান্সারের ক্ষেত্রে আগে ডাক্তারের কথা মানুন; ব্যায়াম থাকবে হালকা।') });
  if (has(/THYROID/)) out.push({ id: 'cond.thyroid', kind: 'FOCUS', plan: [], text: l('Thyroid medicine works best on an empty stomach, 30 to 60 minutes before breakfast.', 'থাইরয়েডের ওষুধ খালি পেটে, নাশতার ৩০-৬০ মিনিট আগে খেলে ভালো কাজ করে।') });
  if (has(/ASTHMA|COPD/)) out.push({ id: 'cond.breath', kind: 'EXERCISE', plan: ['breathe'], text: l('Asthma or COPD: keep your inhaler close; gentle breathing practice helps.', 'হাঁপানি বা COPD: ইনহেলার কাছে রাখুন; হালকা শ্বাসের অনুশীলন কাজে দেয়।') });
  if (has(/DEPRESS|ANXIETY/)) out.push({ id: 'cond.mind', kind: 'FOCUS', plan: ['mood', 'breathe'], text: l('For your mind: a short check-in each evening and a breathing break. Talk to someone you trust.', 'মনের জন্য: প্রতি সন্ধ্যায় ছোট চেক-ইন আর শ্বাসের বিরতি। বিশ্বস্ত কারও সাথে কথা বলুন।') });
  if (has(/GASTRIC|ULCER/)) out.push({ id: 'cond.gastric', kind: 'FOOD', plan: ['breakfast', 'lunch', 'dinner'], text: l('Gastric trouble: eat on time and do not skip meals.', 'গ্যাস্ট্রিক: সময়মতো খান, খাবার বাদ দেবেন না।') });

  // Pregnancy
  if (x.sex === 'FEMALE' && x.pregnancy === 'PREGNANT') out.push({ id: 'preg.mode', kind: 'FOCUS', doctor: true, plan: ['water-8'], text: l('You are pregnant: pregnancy mode keeps exercise gentle and food safe. Keep every check-up.', 'আপনি গর্ভবতী: গর্ভকালীন মোডে ব্যায়াম হালকা আর খাবার নিরাপদ থাকবে। প্রতিটি চেকআপে যান।') });
  if (x.sex === 'FEMALE' && ['POSTPARTUM', 'BREASTFEEDING'].includes(x.pregnancy ?? '')) out.push({ id: 'preg.after', kind: 'FOCUS', plan: ['water-8'], text: l('After birth: rest, water and gentle movement come first.', 'সন্তান জন্মের পর: বিশ্রাম, পানি আর হালকা নড়াচড়া আগে।') });

  // Medicines (times never suggested by the app; the user's own times are used)
  for (const [i, m] of x.medicines.entries()) if (m.name) out.push({ id: `med.${i}`, kind: 'FOCUS', plan: [], text: l(`${m.name} at ${m.times.join(', ') || 'your times'}.`, `${m.name}, ${m.times.join(', ') || 'আপনার সময়ে'}।`) });

  // Sleep
  const w = mins(x.wakeTime), s = mins(x.sleepTime);
  if (w != null && s != null) {
    const hours = ((w - s + 1440) % 1440) / 60;
    if (hours < 7) out.push({ id: 'sleep.short', kind: 'FOCUS', plan: ['sleep', 'wind-down'], value: Math.round(hours * 10) / 10, text: l(`You sleep about ${Math.round(hours * 10) / 10} hours. Adults need 7 or more (CDC).`, `আপনি প্রায় ${Math.round(hours * 10) / 10} ঘণ্টা ঘুমান। বড়দের ৭ ঘণ্টা বা বেশি লাগে (CDC)।`) });
  }

  // Habits, eyes, work
  if (x.smoking) out.push({ id: 'habit.smoking', kind: 'RISK', doctor: true, plan: [], text: l('Smoking: every cigarette less helps. Ask your doctor about quitting help.', 'ধূমপান: প্রতিটি সিগারেট কমালেই লাভ। ছাড়ার সাহায্যের জন্য ডাক্তারের সাথে কথা বলুন।') });
  if (x.glasses || x.screenWork) out.push({ id: 'eyes.rest', kind: 'FOCUS', plan: ['eye-rest'], text: l('Your eyes: rest them 20-20-20 during screen work and test them once a year.', 'চোখ: স্ক্রিনে কাজের সময় ২০-২০-২০ বিশ্রাম, আর বছরে একবার চোখ পরীক্ষা।') });
  if (x.profession === 'STUDENT') out.push({ id: 'work.student', kind: 'FOCUS', plan: ['study-45'], text: l('Study blocks fit after class.', 'ক্লাসের পর পড়ার সময় রাখা হলো।') });
  else if (x.profession && !['HOMEMAKER', 'RETIRED'].includes(x.profession)) out.push({ id: 'work.day', kind: 'FOCUS', plan: ['top3'], text: l('Your work day starts with your top 3 tasks.', 'কাজের দিন শুরু হবে দিনের সেরা ৩টি কাজ দিয়ে।') });

  // Family
  if (x.children > 0) out.push({ id: 'family.kids', kind: 'FOCUS', plan: ['family-time'], text: l('Family time without the phone, every evening.', 'প্রতি সন্ধ্যায় ফোন ছাড়া পরিবারের সাথে সময়।') });
  if (x.parentsAway) out.push({ id: 'family.parents', kind: 'FOCUS', plan: ['call-parents'], text: l('Your parents live away: a call keeps you close.', 'বাবা-মা দূরে থাকেন: একটা ফোন কাছে রাখে।') });

  // Faith
  if (x.religion === 'ISLAM') out.push({ id: 'faith.prayers', kind: 'FAITH', plan: ['tpl:tpl_fajr', 'tpl:tpl_dhuhr', 'tpl:tpl_asr', 'tpl:tpl_maghrib', 'tpl:tpl_isha'], text: l('The five prayers at their real times for your area.', 'পাঁচ ওয়াক্ত নামাজ, আপনার এলাকার সঠিক সময়ে।') });
  else if (x.religion && !['NONE', 'OTHER'].includes(x.religion)) out.push({ id: 'faith.daily', kind: 'FAITH', plan: [], text: l('Your daily prayer is in the morning.', 'প্রতিদিনের প্রার্থনা সকালে।') });

  // Exercise level (WHO 2020): gentle when a serious condition or pregnancy, otherwise 150 min/week
  const gentle = has(/HEART|KIDNEY|LIVER|CANCER|ARTHRITIS|BACK/) || x.pregnancy === 'PREGNANT' || (x.age ?? 0) >= 65;
  out.push({ id: gentle ? 'ex.gentle' : 'ex.moderate', kind: 'EXERCISE', plan: ['walk-20'], text: gentle
    ? l('Exercise: gentle walking and stretching.', 'ব্যায়াম: হালকা হাঁটা আর স্ট্রেচিং।')
    : l('Exercise: 150 minutes a week; 20 minutes of walking a day is enough (WHO).', 'ব্যায়াম: সপ্তাহে ১৫০ মিনিট; দিনে ২০ মিনিট হাঁটলেই হয় (WHO)।') });

  // Always: water
  out.push({ id: 'base.water', kind: 'FOOD', plan: ['water-8'], text: l('Water through the day.', 'সারাদিন পানি।') });

  // Goals
  const g = (re: RegExp) => x.goals.some((v) => re.test(v));
  if (g(/money|save|টাকা/i)) out.push({ id: 'goal.money', kind: 'FOCUS', plan: ['log-spend'], text: l('To save money: note your spending each night.', 'টাকা জমাতে: প্রতি রাতে খরচ লিখে রাখা।') });
  if (g(/read|study|skill|পড়া|স্কিল/i)) out.push({ id: 'goal.learn', kind: 'FOCUS', plan: ['read-10'], text: l('To learn: 10 pages a day.', 'শিখতে: দিনে ১০ পৃষ্ঠা।') });
  if (g(/calm|mind|মন/i)) out.push({ id: 'goal.mind', kind: 'FOCUS', plan: ['gratitude'], text: l('For a calmer mind: three good things each night.', 'মন ভালো রাখতে: প্রতি রাতে তিনটি ভালো কথা।') });
  return out;
}

/** The three things to work on first: risks, then conditions, then the rest. */
export function topThree(rules: RuleOut[]) {
  const rank = (r: RuleOut) => (r.kind === 'RISK' ? 0 : r.id.startsWith('cond.') || r.id.startsWith('preg.') ? 1 : r.kind === 'FOCUS' ? 2 : 3);
  return [...rules].filter((r) => !r.id.startsWith('med.') && r.id !== 'base.water' && !r.id.startsWith('bmi.normal')).sort((a, b) => rank(a) - rank(b)).slice(0, 3);
}

/** B.5: only sentences that cite a rule id from this analysis survive. */
export function keepBacked(lines: { rule: string; text: string }[], rules: RuleOut[]) {
  const ids = new Set(rules.map((r) => r.id));
  return lines.filter((x) => x && typeof x.text === 'string' && x.text.trim() && ids.has(x.rule));
}

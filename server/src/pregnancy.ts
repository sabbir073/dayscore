/**
 * M50 (Master Part G): pregnancy, birth and the first weeks. Pure rules, no database.
 * Every number here is a default the medical reviewer can change in AppConfig `pregnancy.rules` (Admin -> App controls).
 * Sources: WHO 2016 antenatal care recommendations (eight contacts), WHO 2022 postnatal care, IOM 2009 weight gain ranges,
 * ACOG/ISSHP blood pressure limits (140/90, 160/110), ADA pregnancy glucose targets, Bangladesh EPI Td schedule.
 */
import { L, addDays, l } from './common';

export type PregRules = {
  kickFromWeek: number; labourFromWeek: number;
  /** Kick session: this many movements within this many minutes is fine; fewer opens the red-flag card. */
  kickTarget: number; kickWindowMin: number;
  /** Fewer than this share of her usual daily count (median of the last 7 logged days) also opens it. */
  kickDropShare: number;
  /** "Go to the facility": contractions at most `everyMin` apart, at least `lastSec` long, for `forMin` minutes. */
  contraction: { everyMin: number; lastSec: number; forMin: number };
  /** Total gain range in kg by starting BMI band (IOM 2009). */
  gain: Record<'UNDER' | 'NORMAL' | 'OVER' | 'OBESE', [number, number]>;
  bp: { high: [number, number]; severe: [number, number] };
  /** mmol/L */
  sugar: { fasting: number; after1h: number; after2h: number };
  /** Antenatal contacts by week (WHO 2016), each with what to ask about. */
  visits: { week: number; ask: L[] }[];
  /** Postnatal contacts in days after birth (WHO 2022). */
  postnatalDays: number[];
  /** Td doses: days after the first dose (Bangladesh EPI five-dose schedule). */
  tdDays: number[];
  /** Low mood on this many days in a row after birth opens the safety card. */
  lowMoodDays: number;
};

const ask = (...x: [string, string][]): L[] => x.map(([en, bn]) => l(en, bn));
export const PREG_RULES: PregRules = {
  kickFromWeek: 28, labourFromWeek: 37, kickTarget: 10, kickWindowMin: 120, kickDropShare: 0.5,
  contraction: { everyMin: 5, lastSec: 60, forMin: 60 },
  gain: { UNDER: [12.5, 18], NORMAL: [11.5, 16], OVER: [7, 11.5], OBESE: [5, 9] },
  bp: { high: [140, 90], severe: [160, 110] },
  sugar: { fasting: 5.3, after1h: 7.8, after2h: 6.7 },
  visits: [
    { week: 12, ask: ask(['Blood group, haemoglobin and sugar tests', 'রক্তের গ্রুপ, হিমোগ্লোবিন ও সুগার পরীক্ষা'], ['First ultrasound and due date', 'প্রথম আল্ট্রাসাউন্ড ও প্রসবের তারিখ'], ['Iron, folic acid and calcium tablets', 'আয়রন, ফলিক অ্যাসিড ও ক্যালসিয়াম ট্যাবলেট'], ['Td vaccine', 'টিডি টিকা']) },
    { week: 20, ask: ask(['Anomaly ultrasound', 'অ্যানোমালি আল্ট্রাসাউন্ড'], ['Blood pressure and weight', 'ব্লাড প্রেসার ও ওজন'], ['Baby movements: when to expect them', 'বাচ্চার নড়াচড়া কখন টের পাবেন']) },
    { week: 26, ask: ask(['Sugar test for pregnancy diabetes (OGTT)', 'গর্ভকালীন ডায়াবেটিসের সুগার পরীক্ষা (OGTT)'], ['Haemoglobin again', 'আবার হিমোগ্লোবিন'], ['Blood pressure and urine', 'ব্লাড প্রেসার ও প্রস্রাব পরীক্ষা']) },
    { week: 30, ask: ask(['Blood pressure, urine and weight', 'ব্লাড প্রেসার, প্রস্রাব ও ওজন'], ['How to count baby movements', 'বাচ্চার নড়াচড়া গোনার নিয়ম'], ['Where to give birth and the birth plan', 'কোথায় প্রসব হবে ও প্রসবের পরিকল্পনা']) },
    { week: 34, ask: ask(['Baby position and growth', 'বাচ্চার অবস্থান ও বৃদ্ধি'], ['Danger signs to watch', 'কোন বিপদ চিহ্ন খেয়াল রাখবেন'], ['Blood donor and transport ready', 'রক্তদাতা ও যানবাহন ঠিক রাখা']) },
    { week: 36, ask: ask(['Baby position (head down?)', 'বাচ্চার অবস্থান (মাথা নিচে?)'], ['Normal or caesarean: what the doctor expects', 'স্বাভাবিক না সিজার: ডাক্তার কী ভাবছেন'], ['Signs that labour has started', 'প্রসব শুরুর লক্ষণ']) },
    { week: 38, ask: ask(['Blood pressure and urine', 'ব্লাড প্রেসার ও প্রস্রাব পরীক্ষা'], ['When to come to the hospital', 'কখন হাসপাতালে আসবেন'], ['Breastfeeding in the first hour', 'প্রথম ঘণ্টায় বুকের দুধ']) },
    { week: 40, ask: ask(['Baby wellbeing check', 'বাচ্চার সুস্থতা পরীক্ষা'], ['What happens if labour does not start', 'প্রসব শুরু না হলে কী করা হবে']) },
  ],
  postnatalDays: [1, 3, 10, 42], tdDays: [0, 28, 210, 575, 940], lowMoodDays: 3,
};

export function mergeRules(over: unknown): PregRules {
  const o = (over && typeof over === 'object' ? over : {}) as Partial<PregRules>;
  return { ...PREG_RULES, ...o, contraction: { ...PREG_RULES.contraction, ...(o.contraction ?? {}) }, gain: { ...PREG_RULES.gain, ...(o.gain ?? {}) }, bp: { ...PREG_RULES.bp, ...(o.bp ?? {}) }, sugar: { ...PREG_RULES.sugar, ...(o.sugar ?? {}) }, visits: Array.isArray(o.visits) && o.visits.length ? o.visits : PREG_RULES.visits };
}

const days = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);

/** Due date from the last period (Naegele: 280 days), or the last period worked back from the doctor's due date. */
export const dueFromLmp = (lmp: string) => addDays(lmp, 280);
export const lmpFromDue = (due: string) => addDays(due, -280);

export type Stage = { week: number; day: number; daysPregnant: number; trimester: 1 | 2 | 3; daysLeft: number; overdue: boolean; percent: number };
/** Week 8 day 3 means 8 full weeks and 3 days since the first day of the last period. */
export function stageOf(lmp: string, today: string): Stage {
  const d = Math.max(0, days(lmp, today));
  const week = Math.floor(d / 7);
  return { week, day: d % 7, daysPregnant: d, trimester: week < 14 ? 1 : week < 28 ? 2 : 3, daysLeft: Math.max(0, 280 - d), overdue: d > 280, percent: Math.min(100, Math.round((d / 280) * 100)) };
}

// ---- Kick counter ----------------------------------------------------------------------------------------------------
export type KickSession = { date: string; startedAt: string; endedAt?: string | null; count: number };
export type KickView = { status: 'OK' | 'LOW' | 'COUNTING' | 'NONE'; today: number; usual: number | null; redFlag: boolean; reason: 'SLOW' | 'DROP' | null };
const median = (x: number[]) => { const s = [...x].sort((a, b) => a - b); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : 0; };

/**
 * Red flag when a finished session did not reach the target inside the window, or when today's total (after 8 pm, so the
 * day is nearly over) is under half her usual day. A session still running inside the window is never a flag.
 */
export function kickView(sessions: KickSession[], today: string, now: Date, r: PregRules = PREG_RULES, hour = 12): KickView {
  const mine = sessions.filter((s) => s.date === today);
  const total = mine.reduce((s, x) => s + x.count, 0);
  const byDay = new Map<string, number>();
  for (const s of sessions) if (s.date < today) byDay.set(s.date, (byDay.get(s.date) ?? 0) + s.count);
  const past = [...byDay.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1)).slice(0, 7).map((e) => e[1]);
  const usual = past.length >= 3 ? median(past) : null;
  if (!mine.length) return { status: 'NONE', today: 0, usual, redFlag: false, reason: null };
  const mins = (s: KickSession) => ((s.endedAt ? Date.parse(s.endedAt) : now.getTime()) - Date.parse(s.startedAt)) / 60_000;
  const reached = mine.some((s) => s.count >= r.kickTarget);
  const slow = !reached && mine.some((s) => mins(s) >= r.kickWindowMin && s.count < r.kickTarget);
  const drop = usual != null && hour >= 20 && total < usual * r.kickDropShare;
  if (slow || drop) return { status: 'LOW', today: total, usual, redFlag: true, reason: slow ? 'SLOW' : 'DROP' };
  return { status: reached ? 'OK' : 'COUNTING', today: total, usual, redFlag: false, reason: null };
}

// ---- Contraction timer -----------------------------------------------------------------------------------------------
export type Contraction = { start: string; end: string | null };
export type ContractionView = { count: number; lastSec: number | null; avgSec: number | null; avgGapMin: number | null; perHour: number; go: boolean };
/** Looks at the last `forMin` minutes: regular, close and long enough means "go to the facility now". */
export function contractionView(list: Contraction[], now: Date, r: PregRules = PREG_RULES): ContractionView {
  const done = list.filter((c) => c.end).sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
  const win = done.filter((c) => now.getTime() - Date.parse(c.start) <= r.contraction.forMin * 60_000);
  const dur = (c: Contraction) => (Date.parse(c.end!) - Date.parse(c.start)) / 1000;
  const gaps = win.slice(1).map((c, i) => (Date.parse(c.start) - Date.parse(win[i].start)) / 60_000);
  const avg = (x: number[]) => (x.length ? x.reduce((a, b) => a + b, 0) / x.length : null);
  const avgSec = avg(win.map(dur)), avgGap = avg(gaps);
  const span = win.length ? (Date.parse(win[win.length - 1].start) - Date.parse(win[0].start)) / 60_000 : 0;
  // Needs most of the window covered, so two close pains do not trigger it.
  const go = win.length >= 6 && span >= r.contraction.forMin * 0.75 && avgGap != null && avgGap <= r.contraction.everyMin && avgSec != null && avgSec >= r.contraction.lastSec && Math.max(...gaps) <= r.contraction.everyMin * 2;
  const last = done[done.length - 1];
  return { count: done.length, lastSec: last ? Math.round(dur(last)) : null, avgSec: avgSec == null ? null : Math.round(avgSec), avgGapMin: avgGap == null ? null : Math.round(avgGap * 10) / 10, perHour: win.length, go };
}

// ---- Weight, blood pressure, sugar --------------------------------------------------------------------------------------
export const bmiBand = (bmi: number | null): 'UNDER' | 'NORMAL' | 'OVER' | 'OBESE' => (bmi == null ? 'NORMAL' : bmi < 18.5 ? 'UNDER' : bmi < 25 ? 'NORMAL' : bmi < 30 ? 'OVER' : 'OBESE');
/** Expected gain so far: about 1-2 kg in the first 13 weeks, then steady to the full range at week 40. */
export function gainRange(band: keyof PregRules['gain'], week: number, r: PregRules = PREG_RULES): { low: number; high: number; total: [number, number] } {
  const [lo, hi] = r.gain[band];
  const w = Math.max(0, Math.min(40, week));
  const part = (total: number, first: number) => (w <= 13 ? (first * w) / 13 : first + ((total - first) * (w - 13)) / 27);
  return { low: Math.round(part(lo, 0.5) * 10) / 10, high: Math.round(part(hi, 2) * 10) / 10, total: [lo, hi] };
}
export function weightView(startKg: number | null, nowKg: number | null, band: keyof PregRules['gain'], week: number, r: PregRules = PREG_RULES) {
  const range = gainRange(band, week, r);
  if (startKg == null || nowKg == null) return { ...range, gain: null, state: 'UNKNOWN' as const };
  const gain = Math.round((nowKg - startKg) * 10) / 10;
  // A kind band around the range: only clearly outside is called out, and never as a failure.
  return { ...range, gain, state: gain < range.low - 1.5 ? ('BELOW' as const) : gain > range.high + 1.5 ? ('ABOVE' as const) : ('IN' as const) };
}
export type Level = 'OK' | 'HIGH' | 'SEVERE';
export const bpLevel = (sys: number, dia: number, r: PregRules = PREG_RULES): Level => (sys >= r.bp.severe[0] || dia >= r.bp.severe[1] ? 'SEVERE' : sys >= r.bp.high[0] || dia >= r.bp.high[1] ? 'HIGH' : 'OK');
export const sugarLevel = (mmol: number, when: 'FASTING' | 'AFTER1H' | 'AFTER2H', r: PregRules = PREG_RULES): Level =>
  mmol < 3.3 ? 'SEVERE' : mmol >= (when === 'FASTING' ? r.sugar.fasting : when === 'AFTER1H' ? r.sugar.after1h : r.sugar.after2h) ? (mmol >= 11.1 ? 'SEVERE' : 'HIGH') : 'OK';

// ---- Care schedule ---------------------------------------------------------------------------------------------------
export type Visit = { key: string; kind: 'ANC' | 'TD' | 'PNC'; n: number; week?: number; date: string; ask: L[] };
/** The seeded timeline; a date the woman entered herself replaces the suggested one (done in the service). */
export function antenatalPlan(lmp: string, r: PregRules = PREG_RULES): Visit[] {
  return r.visits.map((v, i) => ({ key: `anc-${i + 1}`, kind: 'ANC' as const, n: i + 1, week: v.week, date: addDays(lmp, v.week * 7), ask: v.ask }));
}
/** Td doses still to come, counted from the doses she already had (0-5). */
export function tdPlan(firstDose: string, had: number, r: PregRules = PREG_RULES): Visit[] {
  return r.tdDays.map((d, i) => ({ key: `td-${i + 1}`, kind: 'TD' as const, n: i + 1, date: addDays(firstDose, d), ask: [] as L[] })).slice(Math.max(0, Math.min(5, had)));
}
export function postnatalPlan(born: string, r: PregRules = PREG_RULES): Visit[] {
  return r.postnatalDays.map((d, i) => ({ key: `pnc-${i + 1}`, kind: 'PNC' as const, n: i + 1, date: addDays(born, d), ask: [] as L[] }));
}
/** The next visit not yet done, and whether its reminder is due (3 days before and on the day). */
export function nextVisit<T extends { date: string; doneAt?: unknown }>(visits: T[], today: string): (T & { inDays: number; remind: boolean }) | null {
  const open = visits.filter((v) => !v.doneAt).sort((a, b) => (a.date < b.date ? -1 : 1));
  const v = open.find((x) => x.date >= today) ?? open[open.length - 1];
  if (!v) return null;
  const inDays = days(today, v.date);
  return { ...v, inDays, remind: inDays <= 3 };
}

// ---- Delivery plan -> tasks over the last eight weeks ---------------------------------------------------------------------
export type PlanTask = { key: string; week: number; who: 'HER' | 'FAMILY'; title: L };
export const DELIVERY_TASKS: PlanTask[] = [
  { key: 'facility', week: 32, who: 'HER', title: l('Choose where the baby will be born', 'বাচ্চা কোথায় হবে ঠিক করুন') },
  { key: 'budget', week: 32, who: 'FAMILY', title: l('Estimate the delivery cost and start saving', 'প্রসবের খরচ হিসাব করে সঞ্চয় শুরু করুন') },
  { key: 'donor', week: 33, who: 'FAMILY', title: l('Find a blood donor with the same group', 'একই গ্রুপের রক্তদাতা ঠিক করুন') },
  { key: 'transport', week: 34, who: 'FAMILY', title: l('Arrange transport for any hour, with a phone number', 'যেকোনো সময়ের জন্য যানবাহন ও ফোন নম্বর ঠিক করুন') },
  { key: 'documents', week: 35, who: 'HER', title: l('Put the reports, prescriptions and ID together', 'রিপোর্ট, প্রেসক্রিপশন ও পরিচয়পত্র এক জায়গায় রাখুন') },
  { key: 'bag', week: 36, who: 'FAMILY', title: l('Pack the hospital bag', 'হাসপাতালের ব্যাগ গুছিয়ে রাখুন') },
  { key: 'calls', week: 36, who: 'HER', title: l('Save who to call first', 'আগে কাকে ফোন করবেন তা সেভ করুন') },
  { key: 'chores', week: 37, who: 'FAMILY', title: l('Take over the heavy housework', 'ভারী ঘরের কাজ নিজের দায়িত্বে নিন') },
  { key: 'accompany', week: 38, who: 'FAMILY', title: l('Decide who goes with her to the hospital', 'হাসপাতালে কে সাথে যাবেন ঠিক করুন') },
];
/** Tasks that are due by this week and not ticked; later ones show as "coming". */
export function deliveryTasks(week: number, done: string[], who?: 'HER' | 'FAMILY') {
  return DELIVERY_TASKS.filter((t) => !who || t.who === who).map((t) => ({ ...t, done: done.includes(t.key), due: week >= t.week }));
}

// ---- After birth -------------------------------------------------------------------------------------------------------
/** Low or very low mood on N days in a row in the first weeks: suggest a doctor and open the safety card. */
export function moodWatch(moods: { date: string; mood: number }[], today: string, r: PregRules = PREG_RULES): boolean {
  let run = 0;
  for (let i = 0; i < r.lowMoodDays; i++) { const m = moods.find((x) => x.date === addDays(today, -i)); if (m && m.mood <= 2) run++; else break; }
  return run >= r.lowMoodDays;
}

export type Share = { week: boolean; visits: boolean; tasks: boolean; logs: boolean; alerts: boolean };
export const SHARE_DEFAULT: Share = { week: true, visits: true, tasks: true, logs: false, alerts: true };

export type FamilyEvent = 'GO' | 'VISIT' | 'BORN';
/** Hours before the same kind of message may go to the family again. */
export const FAMILY_ALERT_GAP_H: Record<FamilyEvent, number> = { GO: 6, VISIT: 1, BORN: 24 * 365 };
/**
 * The message an invited husband or mother gets on their phone, or null when she does not share that.
 * Nothing from her logs or symptoms is ever in the words: "go" only says it may be time, a visit only its date.
 */
export function familyAlert(event: FamilyEvent, share: Partial<Share> | null | undefined, x: { her: string; date?: string; bn?: string }): { title: L; body: L; link: string } | null {
  const s = { ...SHARE_DEFAULT, ...(share ?? {}) };
  if (!s.alerts) return null;
  const her = x.her.trim() || 'She';
  if (event === 'GO') return { title: l(`${her} may need to go to the hospital`, `${her}-কে হাসপাতালে নিতে হতে পারে`), body: l('The contraction timer says it may be time. Call her now and get the transport ready.', 'ব্যথার টাইমার বলছে সময় হয়ে থাকতে পারে। এখনই ফোন করুন আর গাড়ি ঠিক করুন।'), link: '/pregnancy' };
  if (event === 'VISIT') {
    if (!s.visits || !x.date) return null;
    return { title: l(`${her}'s check-up: ${x.date}`, `${her}-এর চেকআপ: ${x.bn ?? x.date}`), body: l('Keep the day free so you can go with her.', 'সাথে যেতে দিনটা ফাঁকা রাখুন।'), link: '/pregnancy' };
  }
  return { title: l('The baby is here', 'বাবু এসে গেছে'), body: l(`${her} recorded the birth. Congratulations.`, `${her} জন্মের খবর লিখেছেন। অভিনন্দন।`), link: '/pregnancy' };
}
/** What an invited husband or mother may see: never symptoms or logs unless she shares them. */
export function familyView<T extends Record<string, unknown>>(full: T, share: Partial<Share> | null | undefined): Partial<T> {
  const s = { ...SHARE_DEFAULT, ...(share ?? {}) };
  const out: Record<string, unknown> = {};
  const allow: Record<string, keyof Share> = { stage: 'week', weekInfo: 'week', due: 'week', visits: 'visits', next: 'visits', tasks: 'tasks', kicks: 'logs', weight: 'logs', bp: 'logs', sugar: 'logs', symptoms: 'logs', mood: 'logs', contractions: 'logs' };
  for (const [k, v] of Object.entries(full)) { const need = allow[k]; if (need && s[need]) out[k] = v; }
  return out as Partial<T>;
}

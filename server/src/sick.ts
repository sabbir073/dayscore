/**
 * M48 (Master Part F.7): pure rules of sick-day mode. The app never names a disease or a dose; it shows the care guide
 * for what the person feels, rests the plan, checks in twice a day and raises the doctor-visit card by fixed limits.
 */
import { addDays } from './common';

export type Checkin = { at: string; date: string; part: 'MORNING' | 'EVENING'; state: 'BETTER' | 'SAME' | 'WORSE'; temp?: number | null };
export type Episode = { feel: string; since: string; startedOn: string; endedOn: string | null; checkins: Checkin[] };
export type GuideLimits = { doctorAfterDays: number; watchDays: number };
export type Risk = { conditions: Set<string>; pregnant: boolean; age: number | null; babyAtHome?: boolean };

/** "Since when" chips to a date. */
export function sinceDate(chip: string, today: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(chip)) return chip > today ? today : chip;
  return addDays(today, -({ TODAY: 0, YESTERDAY: 1, DAYS_2_3: 2, DAYS_4_PLUS: 4, WEEK: 7 }[chip] ?? 0));
}
const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
/** Day 1 is the day it began. */
export const dayOfIllness = (since: string, today: string) => Math.max(1, daysBetween(since, today) + 1);

/** F.7 point 7: illness is riskier for these people, so they get the doctor-visit card on day 1. */
const HIGH = ['DIABETES_T2', 'DIABETES_T1', 'HEART_DISEASE', 'HEART_FAILURE', 'CKD', 'FATTY_LIVER', 'LIVER', 'CANCER_TREATMENT'];
export function highRisk(r: Risk): string | null {
  const c = HIGH.find((x) => r.conditions.has(x));
  if (c) return c;
  if (r.pregnant) return 'PREGNANCY';
  if (r.age != null && r.age > 65) return 'AGE_65';
  return null;
}

export type SickState = {
  day: number; doctorCard: boolean; doctorReason: 'RISK' | 'DAYS' | 'WORSE' | 'HIGH_TEMP' | null; risk: string | null; safety: boolean;
  ask: 'MORNING' | 'EVENING' | null; watching: boolean; watchLeft: number;
};
/**
 * What the screen shows now. `hour` is the person's local hour. The doctor card appears on day 1 for high-risk people,
 * the day after the guide's limit for everyone else (fever: day 4), after a "worse" check-in, or at 40°C.
 */
export function sickState(e: Episode, g: GuideLimits, today: string, hour: number, r: Risk): SickState {
  const day = dayOfIllness(e.since, today);
  const risk = highRisk(r);
  const last = e.checkins[e.checkins.length - 1];
  const worse = last?.state === 'WORSE' && daysBetween(last.date, today) <= 1;
  const hot = e.checkins.some((c) => (c.temp ?? 0) >= 40 && daysBetween(c.date, today) <= 1);
  const reason = risk ? 'RISK' : worse ? 'WORSE' : hot ? 'HIGH_TEMP' : day > g.doctorAfterDays ? 'DAYS' : null;
  const part = hour < 14 ? 'MORNING' : 'EVENING';
  const asked = e.checkins.some((c) => c.date === today && c.part === part);
  const watchLeft = e.endedOn ? Math.max(0, g.watchDays - daysBetween(e.endedOn, today)) : 0;
  return { day, doctorCard: !!reason, doctorReason: reason, risk, safety: worse, ask: (!e.endedOn || watchLeft > 0) && !asked && hour >= 7 ? part : null, watching: !!e.endedOn && watchLeft > 0, watchLeft };
}

/** After "I am well" the normal plan returns over 2 days at a lighter level. */
export function recovering(endedOn: string | null, today: string) {
  if (!endedOn) return false;
  const d = daysBetween(endedOn, today);
  return d >= 0 && d < 2;
}

export type SickItem = { key: string; at: string; kind: 'FLUID' | 'REST' | 'LOG' | 'MEAL'; title: { en: string; bn: string } };
const hm = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5));
const clock = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
/** Today's sick-day plan: a drink every hour while awake, two rest blocks, a temperature or symptom note twice, soft meals at meal times. */
export function sickPlan(t: { wake: string; sleep: string; breakfast: string; lunch: string; dinner: string }, feel: string): SickItem[] {
  const out: SickItem[] = [];
  const wake = hm(t.wake), sleep = hm(t.sleep) <= hm(t.wake) ? hm(t.sleep) + 1440 : hm(t.sleep);
  for (let m = wake + 60; m < sleep; m += 60) out.push({ key: `fluid-${clock(m)}`, at: clock(m), kind: 'FLUID', title: feel === 'diarrhoea' ? { en: 'Sip ORS or water', bn: 'স্যালাইন বা পানি অল্প অল্প করে' } : { en: 'A glass of water or fluid', bn: 'এক গ্লাস পানি বা তরল' } });
  out.push({ key: 'rest-1', at: clock(wake + 240), kind: 'REST', title: { en: 'Lie down and rest', bn: 'শুয়ে বিশ্রাম নিন' } }, { key: 'rest-2', at: clock(hm(t.lunch) + 60), kind: 'REST', title: { en: 'Rest after lunch', bn: 'দুপুরের খাবারের পর বিশ্রাম' } });
  const log = feel === 'fever' ? { en: 'Note your temperature', bn: 'তাপমাত্রা লিখে রাখুন' } : { en: 'Note how you feel', bn: 'কেমন লাগছে লিখে রাখুন' };
  out.push({ key: 'log-am', at: clock(wake + 30), kind: 'LOG', title: log }, { key: 'log-pm', at: clock(hm(t.dinner) - 60), kind: 'LOG', title: log });
  for (const [k, at] of [['breakfast', t.breakfast], ['lunch', t.lunch], ['dinner', t.dinner]] as const) out.push({ key: `meal-${k}`, at, kind: 'MEAL', title: { en: 'A small, soft meal', bn: 'অল্প করে নরম খাবার' } });
  return out.sort((a, b) => hm(a.at) - hm(b.at));
}

/** Every calendar day covered by the person's sick episodes in a window: these days never break a streak. */
export function sickDays(episodes: { startedOn: string; endedOn: string | null }[], from: string, to: string): Set<string> {
  const out = new Set<string>();
  for (const e of episodes) for (let d = e.startedOn < from ? from : e.startedOn; d <= (e.endedOn && e.endedOn < to ? e.endedOn : to); d = addDays(d, 1)) out.add(d);
  return out;
}

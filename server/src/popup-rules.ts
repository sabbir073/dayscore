/**
 * M54 (Master L.1): who sees a popup, which variant, when it is live and how often. Pure rules, no database.
 * The app repeats `mayShow` on the phone (it must work offline); the server uses it for the test and the admin preview.
 */
import { Audience, Who, fits } from './eligibility';

export type Segments = {
  /** Only people whose account is at most this many days old. */
  newDays?: number | null;
  plan?: 'FREE' | 'PREMIUM' | null;
  minVersion?: string | null; maxVersion?: string | null;
  platforms?: string[]; languages?: string[]; ageBands?: string[];
  /** Feature areas the person did (or did not) use: a plan-item source or category, lower case ("gym", "med", "fitness"). */
  used?: string[]; notUsed?: string[];
  /** GYM or HOME (gym plan place). */
  place?: 'GYM' | 'HOME' | null;
  /** BMI band: UNDER, NORMAL, OVER, OBESE. */
  bmi?: string[];
  /** Hand-picked test users (ids). A draft popup is delivered to them only. */
  testers?: string[];
};
export type Rules = Audience & Segments;
export type Person = {
  id: string; who: Who; plan?: string | null; platform?: string | null; appVersion?: string | null; locale?: string | null; ageBand?: string | null;
  daysOld: number; used: Set<string>; place?: string | null; bmi?: string | null;
};
export type Frequency = { kind: 'ONCE' | 'DAILY' | 'EVERY_N_DAYS' | 'MAX_TOTAL'; n?: number };
export type Seen = { count: number; lastAt: string | null };

export const verNum = (v?: string | null) => (v ?? '0').split(/[.+]/).slice(0, 3).reduce((s, p, i) => s + (Number(p) || 0) * [1e6, 1e3, 1][i], 0);
const has = (list: string[] | undefined, v?: string | null) => !list?.length || (v != null && list.map((x) => x.toLowerCase()).includes(String(v).toLowerCase()));

export function fitsRules(p: Person, r: Rules | null | undefined): boolean {
  if (!r) return true;
  if (!fits(p.who, r)) return false;
  if (r.newDays != null && r.newDays > 0 && p.daysOld > r.newDays) return false;
  if (r.plan === 'PREMIUM' && p.plan !== 'PREMIUM') return false;
  if (r.plan === 'FREE' && p.plan === 'PREMIUM') return false;
  if (r.minVersion && p.platform !== 'web' && verNum(p.appVersion) < verNum(r.minVersion)) return false;
  if (r.maxVersion && p.platform !== 'web' && verNum(p.appVersion) > verNum(r.maxVersion)) return false;
  if (!has(r.platforms, p.platform) || !has(r.languages, p.locale) || !has(r.ageBands, p.ageBand) || !has(r.bmi, p.bmi)) return false;
  if (r.used?.length && !r.used.some((k) => p.used.has(k.toLowerCase()))) return false;
  if (r.notUsed?.length && r.notUsed.some((k) => p.used.has(k.toLowerCase()))) return false;
  if (r.place && (p.place ?? 'HOME') !== r.place && !(r.place === 'GYM' && p.place === 'BOTH')) return false;
  return true;
}

/** LIVE inside its dates; SCHEDULED turns live at startAt by itself; everything else is not delivered. */
export function isLive(p: { status: string; startAt?: Date | null; endAt?: Date | null }, now = new Date()): boolean {
  if (p.status !== 'LIVE' && p.status !== 'SCHEDULED') return false;
  if (p.status === 'SCHEDULED' && !p.startAt) return false;
  if (p.startAt && now < p.startAt) return false;
  if (p.endAt && now > p.endAt) return false;
  return true;
}

/** Stable split: the same person always gets the same variant of one popup. A chosen winner is the only version. */
export function variantFor(userId: string, popupId: string, ab?: { variants?: { key: string; percent: number }[]; winner?: string | null } | null): string {
  if (ab?.winner) return ab.winner;
  const vs = (ab?.variants ?? []).filter((v) => v.percent > 0).slice(0, 3);
  if (vs.length < 2) return vs[0]?.key ?? 'A';
  let h = 2166136261;
  for (const c of `${userId}|${popupId}`) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
  const roll = (h >>> 0) % 100, total = vs.reduce((s, v) => s + v.percent, 0) || 100;
  let acc = 0;
  for (const v of vs) { acc += (v.percent / total) * 100; if (roll < acc) return v.key; }
  return vs[vs.length - 1].key;
}

/** How often: once ever, once a day, every N days, at most N times in total. `today` and lastAt are local dates (YYYY-MM-DD). */
export function mayShow(f: Frequency | null | undefined, seen: Seen | null | undefined, today: string): boolean {
  const s = seen ?? { count: 0, lastAt: null };
  const kind = f?.kind ?? 'ONCE', n = Math.max(1, Math.round(f?.n ?? 1));
  if (!s.count) return true;
  const last = (s.lastAt ?? '').slice(0, 10);
  const gap = last ? Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${last}T00:00:00Z`)) / 86_400_000) : 9999;
  if (kind === 'ONCE') return false;
  if (kind === 'DAILY') return gap >= 1;
  if (kind === 'EVERY_N_DAYS') return gap >= n;
  return s.count < n && gap >= 1; // MAX_TOTAL: at most n times, never twice on one day
}

/** One popup at a time, the higher priority first; at most `maxPerDay` a day for one person. */
export function pickOne<T extends { id: string; priority: number; frequency?: Frequency | null }>(list: T[], seen: Record<string, Seen>, today: string, shownToday: number, maxPerDay = 2): T | null {
  if (shownToday >= maxPerDay) return null;
  return [...list].sort((a, b) => b.priority - a.priority).find((p) => mayShow(p.frequency, seen[p.id], today)) ?? null;
}

/** Cleans what admin typed for one step; at most two buttons, known actions only. */
const ACTIONS = ['CLOSE', 'NEXT', 'PAGE', 'FEATURE', 'LINK', 'DONE_ITEM', 'POPUP'];
const KINDS = ['MODAL', 'SHEET', 'BANNER', 'FULL', 'TIP'];
const txt = (v: any, n: number) => ({ bn: String(v?.bn ?? '').slice(0, n), en: String(v?.en ?? '').slice(0, n) });
export function cleanStep(s: any, order: number) {
  const kind = KINDS.includes(s?.kind) ? s.kind : 'MODAL';
  const buttons = (Array.isArray(s?.buttons) ? s.buttons : []).slice(0, 2).map((b: any) => ({ label: txt(b?.label, 40), action: ACTIONS.includes(b?.action) ? b.action : 'CLOSE', value: String(b?.value ?? '').slice(0, 300), primary: !!b?.primary }))
    .filter((b: any) => b.label.bn || b.label.en)
    .filter((b: any) => b.action !== 'LINK' || /^https:\/\//.test(b.value)); // web links must be https
  return {
    variant: /^[A-C]$/.test(String(s?.variant)) ? String(s.variant) : 'A', order, kind, uiKey: kind === 'TIP' ? String(s?.uiKey ?? '').slice(0, 60) || null : null,
    content: { title: txt(s?.content?.title, 120), body: txt(s?.content?.body, 1200) }, mediaAssetId: String(s?.mediaAssetId ?? '').slice(0, 300) || null, buttons,
    style: { size: ['S', 'M', 'L'].includes(s?.style?.size) ? s.style.size : 'M', position: ['TOP', 'CENTER', 'BOTTOM'].includes(s?.style?.position) ? s.style.position : null, theme: ['APP', 'FAITH'].includes(s?.style?.theme) ? s.style.theme : 'APP' },
  };
}

/** Funnel for the results page: people who saw each step, button taps, early closes. */
export function funnel(events: { userId: string; variant: string; step: number; action: string; meta?: string | null }[], steps: number) {
  const out: Record<string, { shown: number; steps: number[]; buttons: Record<string, number>; closedEarly: number; done: number }> = {};
  const seen = new Map<string, Set<string>>();
  const once = (k: string, u: string) => { const s = seen.get(k) ?? new Set(); const fresh = !s.has(u); s.add(u); seen.set(k, s); return fresh; };
  for (const e of events) {
    const v = (out[e.variant] ??= { shown: 0, steps: Array.from({ length: Math.max(1, steps) }, () => 0), buttons: {}, closedEarly: 0, done: 0 });
    if (e.action === 'SHOWN') { if (e.step === 0 && once(`${e.variant}|s`, e.userId)) v.shown++; if (e.step < v.steps.length && once(`${e.variant}|${e.step}`, e.userId)) v.steps[e.step]++; }
    if (e.action === 'BUTTON') v.buttons[e.meta || 'button'] = (v.buttons[e.meta || 'button'] ?? 0) + 1;
    if ((e.action === 'CLOSED' || e.action === 'SKIP') && e.step < steps - 1 && once(`${e.variant}|c`, e.userId)) v.closedEarly++;
    if (e.action === 'DONE' && once(`${e.variant}|d`, e.userId)) v.done++;
  }
  return out;
}

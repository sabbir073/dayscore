/**
 * Cycle engine (Phase 3 Part 4): pure functions, no I/O. Periods are rebuilt from the person's own logs; the next period
 * is always a range, never a single date; irregular cycles learn from logs before predicting. Wellness only: nothing
 * here is a medical, contraception or fertility prediction.
 */
import { addDays, toDate } from './common';

export type CyclePrefs = { lastStart?: string | null; periodLength: number; cycleLength: number; irregular: boolean };
export type CycleEntry = { date: string; start?: boolean; end?: boolean; flow?: 'LIGHT' | 'MEDIUM' | 'HEAVY' | null; symptoms?: string[]; energy?: number | null; note?: string | null };
export type Period = { start: string; end: string; bled: number; open: boolean };
export type Phase = 'PERIOD' | 'FOLLICULAR' | 'MID' | 'LUTEAL' | 'UNKNOWN';

export const DEFAULT_PREFS: CyclePrefs = { lastStart: null, periodLength: 5, cycleLength: 28, irregular: false };
const days = (a: string, b: string) => Math.round((toDate(b).getTime() - toDate(a).getTime()) / 86_400_000);
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export function cleanPrefs(p: Partial<CyclePrefs> | null | undefined): CyclePrefs {
  return {
    lastStart: p?.lastStart && /^\d{4}-\d{2}-\d{2}$/.test(p.lastStart) ? p.lastStart : null,
    periodLength: clamp(Math.round(Number(p?.periodLength ?? 5)) || 5, 2, 10),
    cycleLength: clamp(Math.round(Number(p?.cycleLength ?? 28)) || 28, 21, 45),
    irregular: !!p?.irregular,
  };
}

/** Periods from logs: a start, flow days and an end. Flow without a start counts as a start; the setup date seeds one. */
export function periods(entries: CycleEntry[], prefs: CyclePrefs, today: string): Period[] {
  const out: Period[] = [];
  let cur: { start: string; last: string; end?: string } | null = null;
  const close = () => {
    if (!cur) return;
    const predictedEnd = addDays(cur.start, prefs.periodLength - 1);
    const end = cur.end ?? maxD(cur.last, predictedEnd);
    out.push({ start: cur.start, end, bled: days(cur.start, cur.end ?? cur.last) + 1, open: !cur.end && days(cur.start, today) < prefs.periodLength + 3 });
    cur = null;
  };
  const sorted = [...entries].filter((e) => e.date <= today).sort((a, b) => a.date.localeCompare(b.date));
  for (const e of sorted) {
    const bleeding = !!e.start || !!e.flow;
    if (e.start || (bleeding && !cur)) {
      if (cur && days(cur.start, e.date) < 10) { cur.last = maxD(cur.last, e.date); }
      else { close(); cur = { start: e.date, last: e.date }; }
    } else if (bleeding && cur) {
      if (days(cur.start, e.date) <= 14) cur.last = maxD(cur.last, e.date);
      else { close(); cur = { start: e.date, last: e.date }; }
    }
    if (e.end && cur) { cur.end = maxD(cur.last, e.date); cur.last = cur.end; close(); }
  }
  close();
  for (const p of out) if (p.end < p.start) p.end = p.start;
  // The setup date is a period start unless a logged one is within 3 days of it.
  if (prefs.lastStart && prefs.lastStart <= today && !out.some((p) => Math.abs(days(p.start, prefs.lastStart!)) <= 3)) {
    const end = addDays(prefs.lastStart, prefs.periodLength - 1);
    out.push({ start: prefs.lastStart, end, bled: prefs.periodLength, open: false });
  }
  return out.sort((a, b) => a.start.localeCompare(b.start));
}
const maxD = (a: string, b: string) => (a > b ? a : b);

export type CycleStats = { lengths: number[]; avg: number; sd: number; avgPeriod: number; irregular: boolean; learning: boolean };

/** Average of the last six cycles (15-60 days apart); irregular when the person says so or the spread is wide. */
export function stats(ps: Period[], prefs: CyclePrefs): CycleStats {
  const starts = ps.map((p) => p.start);
  const lengths: number[] = [];
  for (let i = 1; i < starts.length; i++) { const d = days(starts[i - 1], starts[i]); if (d >= 15 && d <= 60) lengths.push(d); }
  const recent = lengths.slice(-6);
  const avg = recent.length ? Math.round(recent.reduce((s, x) => s + x, 0) / recent.length) : prefs.cycleLength;
  const sd = recent.length > 1 ? Math.sqrt(recent.reduce((s, x) => s + (x - avg) ** 2, 0) / recent.length) : 0;
  const closed = ps.filter((p) => !p.open).slice(-6);
  const avgPeriod = closed.length ? clamp(Math.round(closed.reduce((s, p) => s + days(p.start, p.end) + 1, 0) / closed.length), 2, 10) : prefs.periodLength;
  const spread = recent.length >= 3 && (sd > 7 || Math.max(...recent) - Math.min(...recent) > 14);
  const irregular = prefs.irregular || spread;
  return { lengths: recent, avg: clamp(avg, 15, 60), sd: Math.round(sd * 10) / 10, avgPeriod, irregular, learning: irregular && recent.length < 2 };
}

export type Prediction = { from: string; to: string; expected: string; late: number; reliable: boolean } | null;

/** The next period as a window. Regular: about +/- 2 days; irregular: wider. Learning (irregular, < 2 cycles): none. */
export function predict(ps: Period[], prefs: CyclePrefs, today: string): Prediction {
  const st = stats(ps, prefs);
  const last = ps.filter((p) => p.start <= today).at(-1);
  if (!last || st.learning) return null;
  const expected = addDays(last.start, st.avg);
  const w = st.irregular ? clamp(Math.ceil(st.sd * 1.5), 4, 10) : clamp(Math.ceil(st.sd), 2, 5);
  return { from: addDays(expected, -w), to: addDays(expected, w), expected, late: Math.max(0, days(addDays(expected, w), today)), reliable: !st.irregular && st.lengths.length >= 3 };
}

export function isPeriodDay(ps: Period[], date: string) {
  return ps.some((p) => p.start <= date && date <= p.end);
}

/** Phase of a date: period days from logs; after that, follicular, mid-cycle (around day L-14) and the last week before. */
export function phaseOn(ps: Period[], prefs: CyclePrefs, date: string): { phase: Phase; day: number | null } {
  const last = ps.filter((p) => p.start <= date).at(-1);
  if (!last) return { phase: 'UNKNOWN', day: null };
  const d = days(last.start, date);
  if (isPeriodDay(ps, date)) return { phase: 'PERIOD', day: d + 1 };
  const st = stats(ps, prefs);
  if (st.learning) return { phase: 'UNKNOWN', day: d + 1 };
  const L = st.avg;
  if (d >= L + (st.irregular ? 7 : 3)) return { phase: 'UNKNOWN', day: d + 1 }; // late: no guessing
  const ovu = Math.max(L - 14, st.avgPeriod + 1);
  if (d < ovu - 2) return { phase: 'FOLLICULAR', day: d + 1 };
  if (d <= ovu + 2) return { phase: 'MID', day: d + 1 };
  return { phase: 'LUTEAL', day: d + 1 };
}

export type RedFlag = 'LONG_BLEED' | 'NO_PERIOD_90' | string;

/** Red flags open the safety sheet: bleeding over 7 days, no period for 90 days (not pregnant), or a red-flag chip. */
export function redFlags(entries: CycleEntry[], ps: Period[], today: string, opt: { pregnant?: boolean; redCodes: Set<string> }): RedFlag[] {
  const out = new Set<RedFlag>();
  for (const p of ps.slice(-2)) if (p.bled > 7 && days(p.start, today) <= 45) out.add('LONG_BLEED');
  const lastP = ps.at(-1);
  if (lastP && days(lastP.start, today) >= 90 && !opt.pregnant) out.add('NO_PERIOD_90');
  for (const e of entries) if (days(e.date, today) <= 3 && days(e.date, today) >= 0) for (const s of e.symptoms ?? []) if (opt.redCodes.has(s)) out.add(s);
  return [...out];
}

// ---- Faith pause and qada ---------------------------------------------------------------------------------------------

const SALAH_TEMPLATES = new Set(['tpl_fajr', 'tpl_dhuhr', 'tpl_asr', 'tpl_maghrib', 'tpl_isha']);
const PRAYER_RE = /\b(fajr|dhuhr|zuhr|zuhur|asr|maghrib|isha|salah|salat|namaz|prayer|tahajjud|fast|fasting|roza|sawm|suhoor|sehri)\b|নামাজ|নামায|সালাত|ফজর|যোহর|জোহর|আসর|মাগরিব|এশা|ইশা|তাহাজ্জুদ|রোজা|রোযা|সিয়াম|সাহরি|সেহরি/i;
const OTHER_RE = /\b(puja|pooja|aarti|arati)\b|পূজা|পুজো|আরতি/i;

/** Prayer and fasting tasks (Islam), or worship tasks of other traditions when the person turned that on. */
export function pausable(task: { templateId?: string | null; title: unknown; category: string }, opt: { faith: boolean; other: boolean }) {
  if (task.category !== 'FAITH') return false;
  const text = typeof task.title === 'object' && task.title ? Object.values(task.title as Record<string, string>).join(' ') : String(task.title ?? '');
  if (opt.faith && ((task.templateId && SALAH_TEMPLATES.has(task.templateId)) || PRAYER_RE.test(text))) return true;
  return opt.other && (task.templateId === 'tpl_puja' || OTHER_RE.test(text));
}

export type Qada = { owed: number; made: number };
/** Missed-fast count: add days, mark one made up, or set the count by hand. Never negative. */
export function qadaApply(q: Qada, op: 'ADD' | 'MADE' | 'UNDO' | 'SET', n = 1): Qada {
  const k = Math.max(0, Math.floor(Number(n) || 0));
  switch (op) {
    case 'ADD': return { owed: Math.min(60, q.owed + k), made: q.made };
    case 'MADE': return q.owed > 0 ? { owed: q.owed - 1, made: q.made + 1 } : q;
    case 'UNDO': return q.made > 0 ? { owed: q.owed + 1, made: q.made - 1 } : q;
    case 'SET': return { owed: Math.min(60, k), made: q.made };
  }
}

/** Period days inside a date window (for Ramadan qada). */
export function periodDaysBetween(ps: Period[], from: string, to: string) {
  let n = 0;
  for (let d = from; d <= to; d = addDays(d, 1)) if (isPeriodDay(ps, d)) n++;
  return n;
}

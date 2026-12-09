/**
 * Child growth maths (Phase 3 Part 6.1): WHO LMS z-scores and percentiles, corrected age for premature babies,
 * chart curves and the "see a doctor" alert rules. Pure functions; tables are passed in.
 */
export type Table = { x: string; start: number; step: number; lms: number[][] };
export type Tables = Record<string, Record<string, Table>>; // indicator -> sex -> table
export type Sex = 'male' | 'female';

export const DAYS_PER_MONTH = 30.4375;
export const STANDARD_MAX_DAY = 1856;
/** Weight-based indicators use WHO's restricted method beyond +/-3 SD. */
const RESTRICTED = new Set(['wfa', 'wfl', 'wfh', 'bfa', 'ref_wfa', 'ref_bfa']);
export const MAJOR = [3, 15, 50, 85, 97];

export function lmsAt(t: Table, x: number): [number, number, number] | null {
  const i = (x - t.start) / t.step;
  if (t.x === 'day' || t.x === 'length' || t.x === 'height') {
    const k = Math.round(i * 1000) / 1000;
    const r = Math.round(k);
    if (r < 0 || r >= t.lms.length) return null;
    return t.lms[r] as [number, number, number];
  }
  // month tables: interpolate between whole months
  if (i < 0 || i > t.lms.length - 1) return null;
  const lo = Math.floor(i), hi = Math.min(t.lms.length - 1, lo + 1), f = i - lo;
  const a = t.lms[lo], b = t.lms[hi];
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
}

export const valueAt = (z: number, [L, M, S]: number[]) => (Math.abs(L) < 1e-9 ? M * Math.exp(S * z) : M * Math.pow(1 + L * S * z, 1 / L));

export function zScore(y: number, lms: number[], indicator: string) {
  const [L, M, S] = lms;
  let z = Math.abs(L) < 1e-9 ? Math.log(y / M) / S : (Math.pow(y / M, L) - 1) / (L * S);
  if (RESTRICTED.has(indicator) && Math.abs(z) > 3) {
    if (z > 3) { const sd3 = valueAt(3, lms), sd23 = sd3 - valueAt(2, lms); z = 3 + (y - sd3) / sd23; }
    else { const sd3 = valueAt(-3, lms), sd23 = valueAt(-2, lms) - sd3; z = -3 + (y - sd3) / sd23; }
  }
  return z;
}

/** Standard normal CDF (Abramowitz-Stegun 7.1.26 via erf, error < 1.5e-7). */
export function phi(z: number) {
  const x = Math.abs(z) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * x);
  const e = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
  return z >= 0 ? (1 + e) / 2 : (1 - e) / 2;
}
export const percentile = (z: number) => Math.round(phi(z) * 1000) / 10;
export const zForPct = (p: number) => {
  // inverse by bisection, plenty for 3..97
  let lo = -6, hi = 6;
  for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; if (phi(mid) * 100 < p) lo = mid; else hi = mid; }
  return (lo + hi) / 2;
};

/** Age used for the charts: corrected for babies born before 37 weeks until 24 months. */
export function ageForChart(ageDays: number, gestationWeeks?: number | null) {
  if (gestationWeeks && gestationWeeks < 37 && ageDays < 731) return Math.max(0, ageDays - (40 - gestationWeeks) * 7);
  return ageDays;
}

export type Reading = { date: string; weightKg?: number | null; heightCm?: number | null; headCm?: number | null; lying?: boolean | null };
export type Point = { indicator: string; value: number; z: number; pct: number };

/** Which table and x to use for an indicator at an age (days). Returns null when out of range. */
export function pick(tables: Tables, indicator: 'wfa' | 'hfa' | 'hcfa' | 'bfa' | 'wfh', sex: Sex, ageDays: number, heightCm?: number): { key: string; t: Table; x: number } | null {
  const under5 = ageDays <= STANDARD_MAX_DAY;
  const month = ageDays / DAYS_PER_MONTH;
  const T = (k: string) => tables[k]?.[sex];
  switch (indicator) {
    case 'wfa': return under5 ? T('wfa') && { key: 'wfa', t: T('wfa'), x: Math.round(ageDays) } : month <= 120 && T('ref_wfa') ? { key: 'ref_wfa', t: T('ref_wfa'), x: month } : null;
    case 'hfa': return under5 ? T('lhfa') && { key: 'lhfa', t: T('lhfa'), x: Math.round(ageDays) } : month <= 228 && T('ref_hfa') ? { key: 'ref_hfa', t: T('ref_hfa'), x: month } : null;
    case 'bfa': return under5 ? T('bfa') && { key: 'bfa', t: T('bfa'), x: Math.round(ageDays) } : month <= 228 && T('ref_bfa') ? { key: 'ref_bfa', t: T('ref_bfa'), x: month } : null;
    case 'hcfa': return under5 && T('hcfa') ? { key: 'hcfa', t: T('hcfa'), x: Math.round(ageDays) } : null;
    case 'wfh': {
      if (!under5 || !heightCm) return null;
      const k = ageDays < 731 ? 'wfl' : 'wfh';
      return T(k) ? { key: k, t: T(k), x: Math.round(heightCm * 10) / 10 } : null;
    }
  }
}

/** All indicator points for one reading. Height measured the "wrong" way for the age is adjusted by 0.7 cm, as WHO does. */
export function evaluate(tables: Tables, sex: Sex, ageDays: number, r: Reading): Point[] {
  const out: Point[] = [];
  let h = r.heightCm ?? null;
  if (h != null && r.lying != null) {
    if (ageDays < 731 && r.lying === false) h += 0.7;
    if (ageDays >= 731 && r.lying === true) h -= 0.7;
  }
  const add = (ind: 'wfa' | 'hfa' | 'hcfa' | 'bfa' | 'wfh', y: number | null | undefined, hh?: number) => {
    if (y == null || !(y > 0)) return;
    const p = pick(tables, ind, sex, ageDays, hh);
    if (!p) return;
    const lms = lmsAt(p.t, p.x);
    if (!lms) return;
    const z = zScore(y, lms, p.key);
    out.push({ indicator: ind, value: Math.round(y * 100) / 100, z: Math.round(z * 100) / 100, pct: percentile(z) });
  };
  add('wfa', r.weightKg);
  add('hfa', h);
  add('hcfa', r.headCm);
  if (r.weightKg && h) add('bfa', r.weightKg / Math.pow(h / 100, 2));
  if (r.weightKg && h) add('wfh', r.weightKg, h);
  return out;
}

/** Percentile curves (3, 15, 50, 85, 97) for drawing a chart from `fromDay` to `toDay`. */
export function curves(tables: Tables, indicator: 'wfa' | 'hfa' | 'hcfa' | 'bfa', sex: Sex, fromDay: number, toDay: number, points = 40) {
  const zs = MAJOR.map(zForPct);
  const out: { day: number; values: number[] }[] = [];
  for (let i = 0; i <= points; i++) {
    const d = Math.round(fromDay + ((toDay - fromDay) * i) / points);
    const p = pick(tables, indicator, sex, d);
    const lms = p && lmsAt(p.t, p.x);
    if (lms) out.push({ day: d, values: zs.map((z) => Math.round(valueAt(z, lms) * 100) / 100) });
  }
  return out;
}

export type Rule = { id: string; code: string; indicators: string[]; params: any; message: any };
export type Alert = { ruleId: string; code: string; indicator: string; message: any };

/** Count of major percentile lines crossed going down between two z-scores. */
export function linesCrossedDown(zPrev: number, zNow: number) {
  if (zNow >= zPrev) return 0;
  return MAJOR.map(zForPct).filter((l) => zPrev >= l && zNow < l).length;
}

/**
 * The four "show the doctor" cases: below P3 / above P97, crossing two major lines down between visits,
 * no weight gain over two readings for an infant, head size outside range.
 */
export function alerts(rules: Rule[], history: { ageDays: number; points: Point[]; weightKg?: number | null }[]): Alert[] {
  if (!history.length) return [];
  const last = history[history.length - 1];
  const prev = history.length > 1 ? history[history.length - 2] : null;
  const out: Alert[] = [];
  for (const r of rules) {
    const inds = r.indicators?.length ? r.indicators : ['wfa', 'hfa', 'bfa', 'wfh'];
    const hit = (indicator: string) => out.push({ ruleId: r.id, code: r.code, indicator, message: r.message });
    if (r.code === 'BELOW_P3') { for (const p of last.points) if (inds.includes(p.indicator) && p.pct < (r.params?.below ?? 3)) hit(p.indicator); }
    else if (r.code === 'ABOVE_P97') { for (const p of last.points) if (inds.includes(p.indicator) && p.pct > (r.params?.above ?? 97)) hit(p.indicator); }
    else if (r.code === 'HEAD_OUT') { const p = last.points.find((x) => x.indicator === 'hcfa'); if (p && (p.pct < 3 || p.pct > 97)) hit('hcfa'); }
    else if (r.code === 'CROSS_DOWN' && prev) {
      for (const p of last.points) {
        const q = prev.points.find((x) => x.indicator === p.indicator);
        if (q && inds.includes(p.indicator) && linesCrossedDown(q.z, p.z) >= (r.params?.lines ?? 2)) hit(p.indicator);
      }
    } else if (r.code === 'NO_GAIN' && last.ageDays < (r.params?.maxAgeDays ?? 365)) {
      const w = history.filter((h) => h.weightKg != null).slice(-3);
      if (w.length === 3 && w[1].weightKg! <= w[0].weightKg! && w[2].weightKg! <= w[1].weightKg!) hit('wfa');
    }
  }
  return out;
}

/** Next growth check reminder: monthly under 1 year, every 3 months to 5, then every 6 months. */
export function nextCheck(ageDays: number, lastReadingDate: string | null, today: string) {
  const gap = ageDays < 365 ? 30 : ageDays <= STANDARD_MAX_DAY ? 91 : 182;
  if (!lastReadingDate) return today;
  const d = new Date(lastReadingDate + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + gap);
  return d.toISOString().slice(0, 10);
}

/** Vaccine status for a schedule row: GIVEN | DUE (inside the window) | OVERDUE | UPCOMING. */
export function vaccineStatus(birth: string, ageDays: number, windowDays: number, today: string, given?: string | null) {
  const due = new Date(birth + 'T00:00:00Z'); due.setUTCDate(due.getUTCDate() + ageDays);
  const dueStr = due.toISOString().slice(0, 10);
  if (given) return { due: dueStr, status: 'GIVEN' as const };
  const end = new Date(due); end.setUTCDate(end.getUTCDate() + windowDays);
  const status = today < dueStr ? 'UPCOMING' : today <= end.toISOString().slice(0, 10) ? 'DUE' : 'OVERDUE';
  return { due: dueStr, status } as { due: string; status: 'DUE' | 'OVERDUE' | 'UPCOMING' };
}

/** Bands with several unticked milestones two months after the band end → gently suggest talking to a doctor. */
export function milestoneConcern(ageMonths: number, items: { band: number; done: boolean }[], minOpen = 2) {
  const bands = [...new Set(items.map((i) => i.band))].sort((a, b) => a - b);
  return bands.filter((b) => ageMonths >= b + 2 && items.filter((i) => i.band === b && !i.done).length >= minOpen);
}

/**
 * Phase 3 Part 10 — progression engine (pure functions, no database).
 * Start where the person is, grow a little at a time, stop at the level that is enough for their goal and health, then maintain.
 *
 * Rules: double progression (reps within a level's range, then a set, then the next variation at the bottom of its range);
 * weekly volume grows at most ~10% over the last normal week; every 4th week is a lighter week (-30%);
 * two hard / can't ratings in a row step back one notch; pain pauses the movement; a re-test every 4 weeks re-places;
 * missed weeks drop a level gently; at the goal ceiling the plan switches to maintain and never offers more.
 */

export type Level = { item: string; sets: number; maxSets: number; min: number; max: number; unit: 'reps' | 'sec' };
export type Chain = { id: string; levels: Level[]; tests?: number[] };
export type Ceiling = { step: number; sets: number; reps: number } | null; // null = this chain is not part of the plan
export type ChainState = {
  step: number; sets: number; reps: number; extra?: number; week: number; phase: 'GROW' | 'MAINTAIN' | 'PAUSED';
  hardStreak: number; lastNormalVolume: number; history: { week: number; volume: number; deload: boolean }[];
};
export type Rating = 'EASY' | 'OK' | 'HARD' | 'CANT' | 'PAIN';

export const SESSIONS_PER_WEEK = 3;
export const isDeload = (week: number) => week > 0 && week % 4 === 0;
export type Dose = { step: number; sets: number; reps: number; extra?: number };
/** Total reps (or seconds) of one session: `extra` sets do one more rep, so growth can be a single rep at a time. */
export const volumeOf = (s: { sets: number; reps: number; extra?: number }) => s.sets * s.reps + (s.extra ?? 0);
/** Rank of a dose on the chain, used to compare against the ceiling. */
export const rank = (chain: Chain, s: Dose) => s.step * 10_000 + s.sets * 1000 + s.reps * 10 + (s.extra ?? 0);
export function atCeiling(chain: Chain, s: Dose, c: Ceiling) {
  if (!c) return true;
  return rank(chain, s) >= rank(chain, c);
}
const clampToCeiling = (chain: Chain, s: ChainState, c: Ceiling): ChainState => (c && rank(chain, s) > rank(chain, c) ? { ...s, step: c.step, sets: c.sets, reps: c.reps, extra: 0 } : s);

/** Where a new person starts: from a start test (comfortable count) or a self-pick. */
export function place(chain: Chain, how: { test?: number; self?: 'NEW' | 'SOME' | 'REGULAR' }, ceiling: Ceiling): ChainState {
  let step = 0; let reps = chain.levels[0].min;
  if (how.test !== undefined && chain.tests?.length) {
    // tests[i] = comfortable count of the TEST movement needed to start at level i
    for (let i = 0; i < chain.tests.length; i++) if (how.test >= chain.tests[i]) step = i;
    const L = chain.levels[step];
    reps = Math.max(L.min, Math.min(L.max, Math.round(how.test * (step === chain.tests.length - 1 ? 0.6 : 0.5)) || L.min));
  } else if (how.self) {
    step = Math.min(chain.levels.length - 1, how.self === 'NEW' ? 0 : how.self === 'SOME' ? 1 : 2);
    reps = chain.levels[step].min;
  }
  const L = chain.levels[step];
  let s: ChainState = { step, sets: L.sets, reps, week: 1, phase: 'GROW', hardStreak: 0, lastNormalVolume: L.sets * reps, history: [] };
  s = clampToCeiling(chain, s, ceiling);
  if (atCeiling(chain, s, ceiling)) s.phase = 'MAINTAIN';
  return s;
}

/** The dose to do this week (lighter on every 4th week). */
export function dose(chain: Chain, s: ChainState) {
  const L = chain.levels[s.step];
  const factor = isDeload(s.week) ? 0.7 : 1;
  const reps = Math.max(1, Math.round(s.reps * factor));
  const perSet = Array.from({ length: s.sets }, (_, i) => (factor < 1 ? reps : s.reps + (i < (s.extra ?? 0) ? 1 : 0)));
  return { item: L.item, sets: s.sets, reps, perSet, unit: L.unit, deload: factor < 1, maintain: s.phase === 'MAINTAIN', paused: s.phase === 'PAUSED' };
}

/** One rep up the chain: +1 rep on one set inside the range, else +1 set at the bottom of the range, else the next variation at its bottom. */
function oneUp(chain: Chain, s: Dose): Dose {
  const L = chain.levels[s.step]; const extra = s.extra ?? 0;
  if (s.reps < L.max) return extra + 1 < s.sets ? { ...s, extra: extra + 1 } : { ...s, reps: s.reps + 1, extra: 0 };
  if (s.sets < L.maxSets) return { ...s, sets: s.sets + 1, reps: L.min, extra: 0 };
  if (s.step < chain.levels.length - 1) { const N = chain.levels[s.step + 1]; return { step: s.step + 1, sets: N.sets, reps: N.min, extra: 0 }; }
  return s;
}
export function notchUp(chain: Chain, s: Dose, add = 1): Dose {
  let d: Dose = { step: s.step, sets: s.sets, reps: s.reps, extra: s.extra ?? 0 };
  for (let i = 0; i < add; i++) { const n = oneUp(chain, d); if (n.step !== d.step || n.sets !== d.sets) return i === 0 ? n : d; d = n; }
  return d;
}
/** One notch down: two reps back inside the range, else a set fewer, else the previous variation at its top. */
export function notchDown(chain: Chain, s: Dose): Dose {
  const L = chain.levels[s.step];
  const total = volumeOf(s) - 2 * s.sets;
  if (total >= s.sets * L.min) return { step: s.step, sets: s.sets, reps: Math.floor(total / s.sets), extra: total % s.sets };
  if (volumeOf(s) > s.sets * L.min) return { step: s.step, sets: s.sets, reps: L.min, extra: 0 };
  if (s.sets > L.sets) {
    const sets = s.sets - 1; const t = Math.max(sets * L.min, Math.min(sets * L.max, total));
    return { step: s.step, sets, reps: Math.floor(t / sets), extra: t % sets };
  }
  if (s.step > 0) { const P = chain.levels[s.step - 1]; return { step: s.step - 1, sets: P.maxSets, reps: P.max, extra: 0 }; }
  return { step: s.step, sets: s.sets, reps: s.reps, extra: 0 };
}

/** After a session: only safety reacts at once (pain pauses, two hard ratings in a row step back). */
export function afterSession(chain: Chain, s: ChainState, r: Rating): ChainState {
  if (r === 'PAIN') return { ...s, phase: 'PAUSED', hardStreak: 0 };
  if (r === 'HARD' || r === 'CANT') {
    const streak = s.hardStreak + 1;
    if (streak >= 2) { const d = notchDown(chain, s); return { ...s, ...d, hardStreak: 0, phase: s.phase === 'PAUSED' ? 'PAUSED' : 'GROW', lastNormalVolume: Math.min(s.lastNormalVolume, volumeOf(d)) }; }
    return { ...s, hardStreak: streak };
  }
  return { ...s, hardStreak: 0 };
}

/**
 * End of a week: grow within the 10% brake if the week's sessions were OK or easy. A lighter (4th) week never grows.
 * Returns the next week's state. `ratings` are this week's ratings.
 */
export function endWeek(chain: Chain, s: ChainState, ratings: Rating[], ceiling: Ceiling): ChainState {
  const dz = isDeload(s.week);
  const d0 = dose(chain, s); const vol = d0.perSet.reduce((a, b) => a + b, 0);
  const history = [...s.history, { week: s.week, volume: vol * SESSIONS_PER_WEEK, deload: dz }].slice(-26);
  let next: ChainState = { ...s, week: s.week + 1, history, lastNormalVolume: dz ? s.lastNormalVolume : vol };
  if (s.phase === 'PAUSED' || dz || !ratings.length) return next;
  if (s.phase === 'MAINTAIN' || atCeiling(chain, s, ceiling)) return { ...next, phase: 'MAINTAIN', ...(ceiling ? clampToCeiling(chain, next, ceiling) : {}) };
  const good = ratings.filter((r) => r === 'OK' || r === 'EASY').length;
  if (good < Math.ceil(ratings.length / 2) || ratings.some((r) => r === 'HARD' || r === 'CANT')) return next;
  // Grow by single reps while the week stays within +10% of the last normal week; a set or variation change is taken
  // on its own (it never raises volume past the brake). OK and easy weeks may use the whole budget.
  const budget = Math.floor(next.lastNormalVolume * 1.1);
  const room = Math.max(1, budget - vol);
  const cand = notchUp(chain, s, room);
  const changed = cand.step !== s.step || cand.sets !== s.sets;
  if (!changed && volumeOf(cand) > budget) return next; // brake: hold this week
  next = { ...next, ...cand };
  next = clampToCeiling(chain, next, ceiling);
  if (atCeiling(chain, next, ceiling)) next.phase = 'MAINTAIN';
  return next;
}

/** Re-test every 4 weeks: re-place, but never more than one variation up at once, and never past the ceiling. */
export function retest(chain: Chain, s: ChainState, test: number, ceiling: Ceiling): ChainState {
  const p = place(chain, { test }, ceiling);
  let step = Math.min(p.step, s.step + 1);
  if (p.step < s.step) step = p.step;
  const L = chain.levels[step];
  let n: ChainState = { ...s, step, sets: step === s.step ? s.sets : L.sets, reps: step === p.step ? p.reps : L.min, hardStreak: 0, phase: s.phase === 'PAUSED' ? 'GROW' : s.phase };
  n = clampToCeiling(chain, n, ceiling);
  n.phase = atCeiling(chain, n, ceiling) ? 'MAINTAIN' : 'GROW';
  n.lastNormalVolume = Math.min(s.lastNormalVolume || volumeOf(n), Math.max(volumeOf(n), s.lastNormalVolume));
  return n;
}

/** Back after missed weeks: one notch down per 2 missed weeks (max 3), never a restart from zero. */
export function comeBack(chain: Chain, s: ChainState, missedWeeks: number): ChainState {
  let d: Dose = { step: s.step, sets: s.sets, reps: s.reps, extra: s.extra ?? 0 };
  for (let i = 0; i < Math.min(3, Math.floor(missedWeeks / 2)); i++) d = notchDown(chain, d);
  return { ...s, ...d, phase: s.phase === 'PAUSED' ? 'PAUSED' : 'GROW', hardStreak: 0, lastNormalVolume: volumeOf(d) };
}

/** Resume a paused movement (after pain) one notch lower. */
export function resume(chain: Chain, s: ChainState): ChainState {
  const d = notchDown(chain, s);
  return { ...s, ...d, phase: 'GROW', hardStreak: 0, lastNormalVolume: volumeOf(d) };
}

// ---- goal ceilings ----
export type CeilingRule = { goal: string; ageBands?: string[]; conditions?: string[]; ceilings: Record<string, Ceiling>; weeklyMinutes: number; strengthDays: number; noMaxTests?: boolean };
/** The person's ceiling per chain: the goal's, lowered by any matching health rule (health limits always sit above the goal). */
export function ceilingsFor(rules: CeilingRule[], goal: string, ageBand: string | null, conditions: string[]) {
  const base = rules.find((r) => r.goal === goal && !r.ageBands && !r.conditions) ?? rules.find((r) => r.goal === 'HEALTHY' && !r.ageBands && !r.conditions)!;
  const limits = rules.filter((r) => r.goal === 'LIMIT' && ((r.ageBands && ageBand && r.ageBands.includes(ageBand)) || (r.conditions && r.conditions.some((c) => conditions.includes(c)))));
  const out: Record<string, Ceiling> = { ...base.ceilings };
  let weeklyMinutes = base.weeklyMinutes; let noMaxTests = !!base.noMaxTests;
  for (const lim of limits) {
    noMaxTests ||= !!lim.noMaxTests; weeklyMinutes = Math.min(weeklyMinutes, lim.weeklyMinutes);
    for (const [k, c] of Object.entries(lim.ceilings)) {
      const cur = out[k];
      if (c === null || cur === null) { out[k] = null; continue; }
      if (cur === undefined || c.step * 10_000 + c.sets * 1000 + c.reps < cur.step * 10_000 + cur.sets * 1000 + cur.reps) out[k] = c;
    }
  }
  return { ceilings: out, weeklyMinutes, strengthDays: base.strengthDays, noMaxTests };
}

// ---- habit tracks (walking, Quran, study, water, saving, sleep, kids reading) ----
export type HabitTrack = { id: string; unit: string; grow: { kind: 'pct' | 'abs'; value: number; every: 'week' | 'month' }; ceiling: number; floor?: number; direction?: 1 | -1 };
export type HabitState = { start: number; target: number; periods: number; phase: 'GROW' | 'MAINTAIN'; ceiling: number };

export function habitStart(t: HabitTrack, start: number, ceiling = t.ceiling): HabitState {
  const dir = t.direction ?? 1;
  const at = dir > 0 ? start >= ceiling : start <= ceiling;
  return { start, target: at ? ceiling : start, periods: 0, phase: at ? 'MAINTAIN' : 'GROW', ceiling };
}
/** One period passed (a week, or a month for saving). `kept` = the person mostly met this period's target. */
export function habitNext(t: HabitTrack, s: HabitState, kept: boolean): HabitState {
  const dir = t.direction ?? 1;
  if (s.phase === 'MAINTAIN') return { ...s, periods: s.periods + 1 };
  if (!kept) {
    // a missed period steps back gently, never below the start
    const back = t.grow.kind === 'pct' ? s.target / (1 + t.grow.value) : s.target - dir * t.grow.value;
    const target = dir > 0 ? Math.max(s.start, back) : Math.min(s.start, back);
    return { ...s, target: Math.round(target * 100) / 100, periods: s.periods + 1 };
  }
  let target = t.grow.kind === 'pct' ? s.target * (1 + t.grow.value) : s.target + dir * t.grow.value;
  target = dir > 0 ? Math.min(target, s.ceiling) : Math.max(target, s.ceiling);
  target = Math.round(target * 100) / 100;
  const done = dir > 0 ? target >= s.ceiling : target <= s.ceiling;
  return { ...s, target, periods: s.periods + 1, phase: done ? 'MAINTAIN' : 'GROW' };
}

/** Split a total dose ("20 reps") into sets for the person's level: beginners get more, smaller sets. */
export function splitDose(total: number, level: 'BEGINNER' | 'MID' | 'ADVANCED') {
  if (total <= 8) return { sets: 1, reps: total };
  const per = level === 'BEGINNER' ? 10 : level === 'MID' ? 15 : 20;
  const sets = Math.max(1, Math.ceil(total / per));
  return { sets, reps: Math.ceil(total / sets) };
}

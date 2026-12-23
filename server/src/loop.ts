/**
 * Master Prompt Part E (M47), the pure half of the daily loop: each plan item's window (opens at its time, closes at its
 * deadline), its notification tier, its early-reminder lead, its live state, and the 48-hour reminder plan the phone
 * schedules locally (tiers, daily budget, 15-minute merge, repeats). No database, so every rule has a test.
 */

export type Tier = 0 | 1 | 2 | 3;
export type LoopCfg = {
  budget: number; mergeMin: number; lateShare: number;
  lead: { prayer: number; medBefore: number; med: number; meal: number; exercise: number; other: number };
  deadline: { med: number; meal: number; water: number; exercise: number; other: number };
  repeats: { critical: number; criticalEvery: number; other: number };
};

/** Part E.2c/E.2d defaults; admin overrides any of them in AppConfig 'loop.defaults'. */
export const LOOP_DEFAULTS: LoopCfg = {
  budget: 8, mergeMin: 15, lateShare: 0.5,
  lead: { prayer: 10, medBefore: 10, med: 5, meal: 15, exercise: 30, other: 10 },
  deadline: { med: 60, meal: 60, water: 60, exercise: 90, other: 30 },
  repeats: { critical: 3, criticalEvery: 10, other: 3 },
};

export function mergeCfg(over: unknown): LoopCfg {
  const o = (over && typeof over === 'object' ? over : {}) as Partial<LoopCfg>;
  return { ...LOOP_DEFAULTS, ...o, lead: { ...LOOP_DEFAULTS.lead, ...(o.lead ?? {}) }, deadline: { ...LOOP_DEFAULTS.deadline, ...(o.deadline ?? {}) }, repeats: { ...LOOP_DEFAULTS.repeats, ...(o.repeats ?? {}) } };
}

const BN = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
/** Bangla digits for reminder text. */
export const bnNum = (v: string | number) => String(v).replace(/\d/g, (d) => BN[Number(d)]);
export const hm = (x: string | null | undefined): number | null => (x && /^\d{1,2}:\d\d/.test(x) ? Number(x.split(':')[0]) * 60 + Number(x.split(':')[1].slice(0, 2)) : null);
export const clock = (m: number) => { const v = ((Math.round(m) % 1440) + 1440) % 1440; return `${String(Math.floor(v / 60)).padStart(2, '0')}:${String(v % 60).padStart(2, '0')}`; };

export type Kind = 'PRAYER' | 'MEDICINE' | 'MEAL' | 'WATER' | 'EXERCISE' | 'OTHER';
export type LoopItem = {
  id: string; time: string | null; category: string; catalogId?: string | null; source?: string | null; prayer?: string | null; title?: unknown;
  status: string; food?: 'BEFORE' | 'AFTER' | null; critical?: boolean;
};

export function kindOf(i: LoopItem): Kind {
  if (i.prayer) return 'PRAYER';
  if (i.catalogId?.startsWith('med:') || i.source?.startsWith('med:') || i.category === 'MEDICINE') return 'MEDICINE';
  if (i.catalogId === 'water-8' || /water/i.test(String((i.title as any)?.en ?? ''))) return 'WATER';
  if (i.source?.startsWith('meal:') || ['breakfast', 'lunch', 'dinner'].includes(i.catalogId ?? '')) return 'MEAL';
  if (i.category === 'FITNESS') return 'EXERCISE';
  return 'OTHER';
}

/** E.2c: 1 = care (medicines, prayers the person turned on), 2 = plan, 3 = nudges. Tier 0 safety alerts are not plan items. */
export function tierOf(i: LoopItem, k = kindOf(i)): Tier {
  if (k === 'MEDICINE' || k === 'PRAYER') return 1;
  if (k === 'MEAL' || k === 'WATER' || k === 'EXERCISE' || i.time) return 2;
  return 3;
}

/** Prayer windows end when the next prayer starts; Fajr at sunrise; Isha at the middle of the night (capped at 23:59). */
export function prayerEnd(key: string, pt: Record<string, string>): string | null {
  const next: Record<string, string> = { fajr: 'sunrise', dhuhr: 'asr', asr: 'maghrib', maghrib: 'isha' };
  if (next[key]) return pt[next[key]] ?? null;
  if (key === 'isha') {
    const m = hm(pt.maghrib), f = hm(pt.fajr);
    if (m == null || f == null) return '23:59';
    return clock(Math.min(1439, m + (f + 1440 - m) / 2));
  }
  return null;
}

/** E.2d table 6: when the window opens and closes (HH:MM). Items without a time have no window. */
export function windowOf(i: LoopItem, cfg: LoopCfg, pt: Record<string, string> = {}, mealTimes: Record<string, string | null> = {}) {
  const start = hm(i.time);
  if (start == null) return null;
  const k = kindOf(i);
  let end: number;
  if (k === 'PRAYER') end = hm(prayerEnd(i.prayer!, pt)) ?? start + cfg.deadline.other;
  else if (k === 'MEDICINE' && i.food === 'BEFORE') {
    const meal = Object.values(mealTimes).map(hm).filter((x): x is number => x != null && x > start).sort((a, b) => a - b)[0];
    end = meal ?? start + cfg.deadline.med;
  } else end = start + ({ MEDICINE: cfg.deadline.med, MEAL: cfg.deadline.meal, WATER: cfg.deadline.water, EXERCISE: cfg.deadline.exercise, OTHER: cfg.deadline.other } as const)[k];
  if (end <= start) end = start + cfg.deadline.other;
  return { start: clock(start), deadline: clock(Math.min(end, 1439)), kind: k, tier: tierOf(i, k) };
}

/** E.2d table: minutes before the main time for the quiet heads-up (0 = none). */
export function leadOf(k: Kind, cfg: LoopCfg, food?: string | null) {
  return k === 'PRAYER' ? cfg.lead.prayer : k === 'MEDICINE' ? (food === 'BEFORE' ? cfg.lead.medBefore : cfg.lead.med) : k === 'MEAL' ? cfg.lead.meal : k === 'EXERCISE' ? cfg.lead.exercise : k === 'WATER' ? 0 : cfg.lead.other;
}

export type State = 'DONE' | 'DONE_LATE' | 'RESTED' | 'MOVED' | 'PAUSED' | 'OPEN' | 'COMING' | 'MISSED' | 'ANYTIME';

/** Where an item stands at `now` (minutes since midnight) on its own day. Past days: any untouched timed item is MISSED. */
export function stateOf(status: string, w: { start: string; deadline: string } | null, now: number, past = false): State {
  if (['DONE', 'DONE_LATE', 'RESTED', 'MOVED', 'PAUSED'].includes(status)) return status as State;
  if (!w) return 'ANYTIME';
  if (past) return 'MISSED';
  if (now < hm(w.start)!) return 'COMING';
  if (now < hm(w.deadline)!) return 'OPEN';
  return 'MISSED';
}

/** Points for a status: DONE late earns the admin share (50% by default). */
export const pointsFor = (status: string, weight: number, share: number) => (status === 'DONE' ? weight : status === 'DONE_LATE' ? Math.round(weight * share) : 0);

export type Reminder = {
  key: string; nid: number; date: string; at: string; deadline: string | null; tier: Tier; kind: 'EARLY' | 'MAIN' | 'REPEAT' | 'SUMMARY';
  items: string[]; title: string; body: string; critical: boolean;
  /** true for a prayer's main reminder: the adhan alert already makes the sound, so the phone shows this one quietly */
  quiet?: boolean;
};

/** A stable 31-bit notification id from a key, so re-scheduling replaces instead of doubling (E.2b). */
export function nidOf(key: string) {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0) % 2_000_000_000 + 10_000;
}

export type DayInput = {
  date: string; items: (LoopItem & { label: string; why?: string | null })[]; now: number | null;
  pt?: Record<string, string>; meals?: Record<string, string | null>; quiet?: { from: string; to: string } | null; prayersOn?: boolean;
  lang: 'bn' | 'en'; name?: string;
};

const inQuiet = (m: number, q?: { from: string; to: string } | null) => {
  if (!q) return false;
  const a = hm(q.from), b = hm(q.to);
  if (a == null || b == null || a === b) return false;
  return a < b ? m >= a && m < b : m >= a || m < b;
};

/**
 * E.2b-E.2d: one day's notifications. Tier 1 always (and in quiet hours); tier 2-3 main reminders within the daily
 * budget, merged when they fall within `mergeMin` of each other; early heads-ups and repeats only for items that are
 * not done; nothing before `now` on today.
 */
export function remindersFor(d: DayInput, cfg: LoopCfg): Reminder[] {
  const out: Reminder[] = [];
  const bn = d.lang === 'bn';
  const live = d.items.filter((i) => i.status === 'PENDING' && hm(i.time) != null);
  const win = new Map(live.map((i) => [i.id, windowOf(i, cfg, d.pt, d.meals)!]));
  const crit = (i: LoopItem) => { const t = win.get(i.id)!.tier; return t <= 1 && (kindOf(i) !== 'PRAYER' || d.prayersOn !== false); };
  const now = d.now ?? -1;
  const push = (r: Omit<Reminder, 'nid' | 'date'>) => { if (hm(r.at)! > now) out.push({ ...r, date: d.date, nid: nidOf(`${d.date}|${r.key}`) }); };

  // Care items (tier 1): each on its own, with early reminder and repeats every few minutes until the deadline.
  for (const i of live.filter(crit)) {
    const w = win.get(i.id)!;
    const s = hm(w.start)!, e = hm(w.deadline)!;
    const lead = leadOf(w.kind, cfg, i.food);
    const why = i.why ? ` — ${i.why}` : '';
    if (lead > 0) push({ key: `${i.id}|early`, at: clock(s - lead), deadline: null, tier: 1, kind: 'EARLY', items: [i.id], critical: true, title: i.label,
      body: bn ? `${bnNum(lead)} মিনিট পর${w.kind === 'PRAYER' ? ' — অজু করে নিন' : ''}` : `In ${lead} minutes${w.kind === 'PRAYER' ? ' — time for wudu' : ''}` });
    push({ key: `${i.id}|main`, at: w.start, deadline: w.deadline, tier: 1, kind: 'MAIN', items: [i.id], critical: true, quiet: w.kind === 'PRAYER', title: i.label, body: (bn ? 'এখন সময়' : 'It is time') + why });
    for (let k = 1, at = s + cfg.repeats.criticalEvery; k <= cfg.repeats.critical && at < e; k++, at += cfg.repeats.criticalEvery)
      push({ key: `${i.id}|r${k}`, at: clock(at), deadline: w.deadline, tier: 1, kind: 'REPEAT', items: [i.id], critical: true, title: i.label, body: bn ? 'এখনো বাকি আছে' : 'Still to do' });
  }

  // Plan and nudges (tier 2-3): merge mains within the window, then spend the budget in time order; quiet hours skip.
  const rest = live.filter((i) => !crit(i)).sort((a, b) => hm(a.time)! - hm(b.time)!);
  const groups: (typeof rest)[] = [];
  for (const i of rest) {
    const g = groups[groups.length - 1];
    // Only what is still ahead is merged: one already started must not swallow the next, or lose its own follow-up.
    if (g && hm(g[0].time)! > now && hm(i.time)! - hm(g[0].time)! <= cfg.mergeMin) g.push(i); else groups.push([i]);
  }
  let budget = cfg.budget;
  for (const g of groups) {
    const at = hm(g[0].time)!;
    // Started but still open: its follow-up must survive a refresh, so only a passed deadline ends it.
    if (inQuiet(at, d.quiet) || hm(win.get(g[0].id)!.deadline)! <= now) continue;
    if (budget <= 0) break;
    if (at > now) budget--;
    const first = win.get(g[0].id)!;
    const ids = g.map((i) => i.id);
    const title = g.length === 1 ? g[0].label : bn ? `${bnNum(g.length)}টা কাজ এখন` : `${g.length} things now`;
    const body = g.length === 1 ? (g[0].why ?? (bn ? 'এখন সময়' : 'It is time')) : g.map((i) => i.label).join(' · ');
    push({ key: `${ids.join('+')}|main`, at: clock(at), deadline: first.deadline, tier: Math.min(...g.map((i) => win.get(i.id)!.tier)) as Tier, kind: 'MAIN', items: ids, critical: false, title, body });
    // One repeat at half-time for single plan items, if budget is left (E.2d point 4, at most `other`).
    const e = hm(first.deadline)!;
    if (g.length === 1 && budget > 0 && cfg.repeats.other > 1 && e - at >= 20 && !inQuiet(Math.round((at + e) / 2), d.quiet)) {
      budget--;
      push({ key: `${ids[0]}|half`, at: clock(Math.round((at + e) / 2)), deadline: first.deadline, tier: first.tier, kind: 'REPEAT', items: ids, critical: false, title: g[0].label, body: bn ? 'এখনো সময় আছে' : 'There is still time' });
    }
  }
  return out.sort((a, b) => a.at.localeCompare(b.at));
}

/** E.4: a line by the person's reason pattern over the last week. */
export function roomHint(reasons: string[], lang: 'bn' | 'en') {
  const c = (r: string) => reasons.filter((x) => x === r).length;
  const bn = lang === 'bn';
  if (c('FORGOT') >= 3) return { code: 'EARLIER', text: bn ? 'এ সপ্তাহে কয়েকবার ভুলে গেছেন। রিমাইন্ডার ১৫ মিনিট আগে দিই?' : 'You forgot a few times this week. Shall I remind you 15 minutes earlier?' };
  if (c('NO_TIME') >= 3) return { code: 'SMALLER', text: bn ? 'সময় কম পাচ্ছেন। ছোট করে করলে কেমন হয়, যেমন ৩০ মিনিটের বদলে ১০?' : 'Time is short. How about a smaller version, like 10 minutes instead of 30?' };
  if (c('SICK') >= 2) return { code: 'REST', text: bn ? 'শরীর ভালো না থাকলে বিশ্রামই আগে। সুস্থ হলে আবার শুরু করব।' : 'When you are unwell, rest comes first. We will start again when you are better.' };
  return null;
}

/** E.5: night check-in chips become tomorrow's changes. */
export type Change = { type: 'OFF_DAY' | 'TRAVEL' | 'GUESTS' | 'DOCTOR' | 'EXAM' | 'FAST' | 'SICK' | 'ADD'; title?: { en: string; bn: string }; time?: string | null; note?: string };
export function changesFor(chips: string[], extra: { time?: string | null; title?: string | null }[] = []): Change[] {
  const out: Change[] = [];
  const add = (c: Change) => { if (!out.some((x) => x.type === c.type && x.type !== 'ADD')) out.push(c); };
  for (const c of chips) {
    if (c === 'OFF') add({ type: 'OFF_DAY', note: 'Work items rest tomorrow' });
    if (c === 'TRAVEL') add({ type: 'TRAVEL', note: 'Work, study, exercise and money items rest; prayers, medicines and meals stay' });
    if (c === 'GUESTS') add({ type: 'GUESTS', title: { en: 'Guests are coming', bn: 'মেহমান আসবে' } });
    if (c === 'DOCTOR') add({ type: 'DOCTOR', title: { en: 'Doctor visit', bn: 'ডাক্তারের কাছে যাওয়া' }, time: null });
    if (c === 'EXAM') add({ type: 'EXAM', title: { en: 'Exam: revise and rest well', bn: 'পরীক্ষা: রিভিশন আর ভালো ঘুম' } });
    if (c === 'FAST') add({ type: 'FAST', title: { en: 'Suhoor before Fajr', bn: 'ফজরের আগে সেহরি' } });
    if (c === 'SICK') add({ type: 'SICK', note: 'Sick-day mode: exercise pauses' });
  }
  for (const e of extra) if (e?.title) out.push({ type: 'ADD', title: { en: e.title, bn: e.title }, time: e.time && hm(e.time) != null ? e.time : null });
  return out;
}

/** Which categories rest tomorrow for a change (MOVED-style rest, never counted as missed). */
export function restsFor(changes: Change[]): Set<string> {
  const s = new Set<string>();
  for (const c of changes) {
    if (c.type === 'OFF_DAY') ['WORK', 'STUDY'].forEach((x) => s.add(x));
    if (c.type === 'TRAVEL') ['WORK', 'STUDY', 'FITNESS', 'FINANCE'].forEach((x) => s.add(x)); // medicines and health checks are CUSTOM and always stay
    if (c.type === 'FAST') s.add('MEAL:BREAKFAST').add('MEAL:LUNCH');
    if (c.type === 'SICK') s.add('FITNESS');
  }
  return s;
}

/** E.6: the three levels of an area. */
export const LEVELS = [{ n: 1, en: 'Starting', bn: 'শুরু' }, { n: 2, en: 'Steady', bn: 'নিয়মিত' }, { n: 3, en: 'Advanced', bn: 'এগিয়ে' }];

/**
 * E.6: the offer an area may show today. Nothing at the top level for "up", and nothing for 14 days after the
 * person answered (accepted or said "keep it as it is"), so the same question does not come back every morning.
 */
export function offerFor(p: { rate14: number; days14: number; rate7: number; planned7: number; level: number; answered?: string | null; today: string }): 'UP' | 'DOWN' | null {
  if (p.answered) {
    const gap = Math.round((Date.parse(`${p.today}T00:00:00Z`) - Date.parse(`${p.answered}T00:00:00Z`)) / 86400000);
    if (gap < 14) return null;
  }
  if (levelOffer(p.rate14, p.days14) === 'UP') return p.level >= 3 ? null : 'UP';
  if (p.planned7 > 0 && levelOffer(p.rate7, 7) === 'DOWN') return 'DOWN';
  return null;
}

/** E.6: level offers per area from the last 14 days (rate 0-1 and days with the area planned). */
export function levelOffer(rate: number, days: number): 'UP' | 'DOWN' | null {
  if (days >= 14 && rate >= 0.8) return 'UP';
  if (days >= 7 && rate < 0.5) return 'DOWN';
  return null;
}

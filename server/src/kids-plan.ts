/**
 * Phase 3 Part 8 (M38): pure rules for parent controls and Kid Mode. No database here, so every rule is unit-tested.
 * A "subject" is a child profile ('child:<id>') or a linked teen account ('teen:<userId>').
 */

export type SubjectKind = 'child' | 'teen';
export type Subject = { kind: SubjectKind; id: string };
export const DAY_TYPES = ['SCHOOL', 'HOLIDAY', 'EXAM', 'RAMADAN'] as const;
export type DayType = (typeof DAY_TYPES)[number];
export const DONE_MODES = ['TICK', 'CONFIRM', 'PHOTO', 'ROUTINE'] as const;
export const AGE_BANDS = ['3-5', '6-9', '10-12', '13-15', '16-17'] as const;
/** A task with a time counts as missed this long after its time. */
export const MISS_GRACE_MIN = 90;
/** A day counts toward the streak from this share of tasks done. */
export const STREAK_PCT = 70;
/** Photo proof is kept this many days, then deleted. */
export const PROOF_DAYS = 7;
export const PIN_TRIES = 5;
export const PIN_LOCK_MIN = 5;

export function parseSubject(sk: string): Subject | null {
  const m = /^(child|teen):([A-Za-z0-9_-]{6,40})$/.exec(sk ?? '');
  return m ? { kind: m[1] as SubjectKind, id: m[2] } : null;
}
export const skOf = (kind: SubjectKind, id: string) => `${kind}:${id}`;

/** Age band for plan templates; under 3 has no plan, 18+ is no longer a child. */
export function ageBand(years: number): (typeof AGE_BANDS)[number] | null {
  if (years < 3 || years >= 18) return null;
  if (years <= 5) return '3-5';
  if (years <= 9) return '6-9';
  if (years <= 12) return '10-12';
  if (years <= 15) return '13-15';
  return '16-17';
}

export function yearsOld(birth: string, today: string) {
  const [by, bm, bd] = birth.split('-').map(Number);
  const [ty, tm, td] = today.split('-').map(Number);
  return ty - by - (tm < bm || (tm === bm && td < bd) ? 1 : 0);
}

const dow = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay();

/**
 * Which plan runs on a date. A parent override (exam week, Ramadan, a holiday) wins inside its dates;
 * otherwise school days (Bangladesh default Sunday to Thursday) are SCHOOL and the rest HOLIDAY.
 */
export function dayTypeFor(date: string, s: { schoolDays?: number[]; override?: { from?: string; to?: string; dayType?: string } | null }): DayType {
  const o = s.override;
  if (o?.dayType && DAY_TYPES.includes(o.dayType as DayType) && o.from && date >= o.from && date <= (o.to ?? o.from)) return o.dayType as DayType;
  return (s.schoolDays ?? [0, 1, 2, 3, 4]).includes(dow(date)) ? 'SCHOOL' : 'HOLIDAY';
}

const mins = (hhmm: string) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + (m || 0); };

export type TaskLite = { id: string; time?: string | null; stars: number; doneMode: string; key?: boolean; category?: string; title?: unknown; status?: string; sortOrder?: number };
export type LogLite = { taskId: string; date: string; status: string; doneAt?: Date | string; stars?: number };
export type TaskState = 'DONE' | 'WAITING' | 'MISSED' | 'OPEN';

/** A task's state for a day. A rejected check counts as open again ("try again"), never as a failure. */
export function taskState(t: TaskLite, log: LogLite | undefined, nowMin: number, isToday = true): TaskState {
  if (log?.status === 'DONE') return 'DONE';
  if (log?.status === 'WAITING') return 'WAITING';
  if (!isToday) return 'MISSED';
  if (t.time && nowMin > mins(t.time) + MISS_GRACE_MIN) return 'MISSED';
  return 'OPEN';
}

/** Teen tasks only count once the teen accepted them. */
export const counts = (t: TaskLite) => !t.status || t.status === 'ACCEPTED';

export function dayProgress(tasks: TaskLite[], logs: LogLite[], nowMin: number, isToday = true) {
  const list = tasks.filter(counts).slice().sort((a, b) => (a.time ?? '99').localeCompare(b.time ?? '99') || (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
  const states = list.map((t) => ({ task: t, state: taskState(t, logs.find((l) => l.taskId === t.id), nowMin, isToday) }));
  const done = states.filter((s) => s.state === 'DONE').length;
  const waiting = states.filter((s) => s.state === 'WAITING').length;
  const missed = states.filter((s) => s.state === 'MISSED').length;
  const remaining = states.filter((s) => s.state === 'OPEN').length;
  const total = list.length;
  const next = states.find((s) => s.state === 'OPEN')?.task ?? null;
  return { total, done, waiting, missed, remaining, pct: total ? Math.round((done / total) * 100) : 0, next, states, allDone: total > 0 && done === total };
}

/** Consecutive days at or above STREAK_PCT, counting today only once it qualifies. */
export function streak(pctByDate: Record<string, number>, today: string) {
  const step = (d: string) => new Date(new Date(`${d}T00:00:00Z`).getTime() - 86400000).toISOString().slice(0, 10);
  let d = (pctByDate[today] ?? 0) >= STREAK_PCT ? today : step(today);
  let n = 0;
  while ((pctByDate[d] ?? -1) >= STREAK_PCT) { n++; d = step(d); }
  return n;
}

/** Stars a log earns: plain ticks and photo proof pay at once; parent-confirm pays on confirm; routines pay when the player finishes. */
export function starsOnDone(t: TaskLite, viaRoutine: boolean): { status: 'DONE' | 'WAITING'; stars: number } {
  if (t.doneMode === 'CONFIRM') return { status: 'WAITING', stars: 0 };
  if (t.doneMode === 'ROUTINE' && !viaRoutine) return { status: 'WAITING', stars: 0 };
  return { status: 'DONE', stars: t.stars };
}

export const balance = (ledger: { delta: number }[]) => ledger.reduce((s, x) => s + x.delta, 0);
export function canClaim(bal: number, price: number, openClaims: number) {
  if (price <= 0) return { ok: false, reason: 'PRICE' };
  if (bal < price) return { ok: false, reason: 'STARS', short: price - bal };
  if (openClaims >= 3) return { ok: false, reason: 'OPEN' };
  return { ok: true };
}

/** PIN: 4 to 6 digits; after PIN_TRIES wrong tries the phone waits PIN_LOCK_MIN minutes. */
export const pinValid = (pin: string) => /^\d{4,6}$/.test(String(pin ?? ''));
export function pinGate(s: { failedPins: number; lockedUntil?: Date | null }, now: Date) {
  if (s.lockedUntil && s.lockedUntil > now) return { ok: false, waitSec: Math.ceil((s.lockedUntil.getTime() - now.getTime()) / 1000) };
  return { ok: true, waitSec: 0 };
}
export function afterWrongPin(failed: number, now: Date) {
  const n = failed + 1;
  return n >= PIN_TRIES ? { failedPins: 0, lockedUntil: new Date(now.getTime() + PIN_LOCK_MIN * 60000) } : { failedPins: n, lockedUntil: null };
}

/** A teen link ends on the 18th birthday; both sides are told 30 days before. */
export function adultDates(birth: string | null) {
  if (!birth) return null;
  const [y, m, d] = birth.split('-').map(Number);
  const ends = new Date(Date.UTC(y + 18, m - 1, d));
  return { endsAt: ends, noticeAt: new Date(ends.getTime() - 30 * 86400000) };
}

/**
 * What a parent may see of a linked teen: only parent-assigned tasks, their states and the score on those.
 * Anything else (mood, journal, cycle, health, private tasks, money, messages) is dropped here, whatever the caller passes in.
 */
export function parentTeenView(input: { teenName: string; tasks: (TaskLite & { createdById?: string })[]; logs: LogLite[]; nowMin: number; parentIds: string[]; [k: string]: unknown }) {
  const mine = input.tasks.filter((t) => t.createdById && input.parentIds.includes(t.createdById));
  const p = dayProgress(mine, input.logs.filter((l) => mine.some((t) => t.id === l.taskId)), input.nowMin);
  return {
    name: input.teenName,
    tasks: mine.map((t) => ({ id: t.id, title: t.title, time: t.time ?? null, status: t.status ?? 'ACCEPTED', state: p.states.find((s) => s.task.id === t.id)?.state ?? 'OPEN' })),
    score: { done: p.done, total: p.total, pct: p.pct },
  };
}

/** The exact list a teen sees on "what my parents can see". */
export const TEEN_SHARED = {
  yes: [
    { en: 'Tasks your parents gave you, and whether each is done', bn: 'আব্বু-আম্মুর দেওয়া কাজ, আর সেগুলো হলো কি না' },
    { en: "Today's score on those tasks only", bn: 'শুধু ওই কাজগুলোর আজকের স্কোর' },
    { en: 'Stars and rewards you ask them for', bn: 'যে তারা ও পুরস্কার আপনি চান' },
  ],
  no: [
    { en: 'Your own tasks', bn: 'আপনার নিজের কাজ' }, { en: 'Mood and journal', bn: 'মুড ও জার্নাল' }, { en: 'Cycle and health profile', bn: 'চক্র ও স্বাস্থ্য প্রোফাইল' },
    { en: 'Money and wallets', bn: 'টাকা ও ওয়ালেট' }, { en: 'Messages, friends and circles', bn: 'বার্তা, বন্ধু ও সার্কেল' }, { en: 'Location (never tracked)', bn: 'লোকেশন (কখনো ট্র্যাক হয় না)' },
  ],
};

/** Weekly report: completion by category, best day, reading minutes, exercise sessions and one suggestion. */
export function weeklyReport(tasks: (TaskLite & { category?: string })[], logs: LogLite[], days: string[], reading: { date: string; minutes: number }[], dayTasks: (date: string) => TaskLite[]) {
  const byCat: Record<string, { done: number; total: number }> = {};
  const byDay: { date: string; pct: number }[] = [];
  let exercise = 0;
  for (const d of days) {
    const list = dayTasks(d).filter(counts);
    let done = 0;
    for (const t of list) {
      const c = (byCat[t.category ?? 'HOME'] ??= { done: 0, total: 0 });
      c.total++;
      const l = logs.find((x) => x.taskId === t.id && x.date === d && x.status === 'DONE');
      if (l) { c.done++; done++; if (t.category === 'EXERCISE' || t.doneMode === 'ROUTINE') exercise++; }
    }
    byDay.push({ date: d, pct: list.length ? Math.round((done / list.length) * 100) : 0 });
  }
  const best = byDay.reduce<{ date: string; pct: number } | null>((b, x) => (!b || x.pct > b.pct ? x : b), null);
  const readingMin = reading.filter((r) => days.includes(r.date)).reduce((s, r) => s + r.minutes, 0);
  return { byCategory: Object.entries(byCat).map(([category, v]) => ({ category, ...v, pct: v.total ? Math.round((v.done / v.total) * 100) : 0 })), byDay, best, readingMin, exercise, suggestion: suggest(tasks, logs) };
}

/**
 * One practical tip. If a timed task is done less than 60% of the time but mostly later than planned, suggest the hour
 * it actually gets done ("moving study to 7 pm works better"). Otherwise point at the weakest task, gently.
 */
export function suggest(tasks: TaskLite[], logs: LogLite[], tzHours = 6) {
  let pick: { task: TaskLite; hour: number; rate: number } | null = null;
  for (const t of tasks.filter((x) => x.time && counts(x))) {
    const mine = logs.filter((l) => l.taskId === t.id);
    const done = mine.filter((l) => l.status === 'DONE' && l.doneAt);
    const dayCount = new Set(logs.map((l) => l.date)).size || 1;
    const rate = done.length / Math.max(dayCount, 1);
    if (rate >= 0.6 || done.length < 2) continue;
    const hours = done.map((l) => new Date(l.doneAt as string | Date).getUTCHours() + tzHours).map((h) => (h + 24) % 24).sort((a, b) => a - b);
    const median = hours[Math.floor(hours.length / 2)];
    if (Math.abs(median - Math.floor(mins(t.time!) / 60)) >= 1 && (!pick || rate < pick.rate)) pick = { task: t, hour: median, rate };
  }
  if (pick) return { kind: 'MOVE', taskId: pick.task.id, title: pick.task.title, hour: pick.hour };
  return null;
}

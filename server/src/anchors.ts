/**
 * Master Prompt Part K.2: the plan obeys the person's own times. Every plan item hangs on an anchor (wake, sleep, work,
 * meals) with an offset in minutes, or on a clock time the person picked (CLOCK), or on a prayer (PRAYER, real time worked
 * out from the location on the phone). Pure functions, so `plan:anchors` can test them without a database.
 */

export const ANCHORS = ['WAKE', 'BREAKFAST', 'WORK_START', 'LUNCH', 'WORK_END', 'DINNER', 'SLEEP'] as const;
export type Anchor = (typeof ANCHORS)[number];
export type AnchorKind = Anchor | 'CLOCK' | 'PRAYER';

export type AnchorTimes = Record<Anchor, number>; // minutes after midnight

export const mins = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return (((h || 0) * 60 + (m || 0)) % 1440 + 1440) % 1440;
};
export const hhmm = (m: number) => {
  const x = ((Math.round(m) % 1440) + 1440) % 1440;
  return `${String(Math.floor(x / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`;
};
/** Minutes from a to b going forward round the clock (0..1439). */
const fwd = (a: number, b: number) => (((b - a) % 1440) + 1440) % 1440;

type ProfileTimes = { wakeTime?: string | null; sleepTime?: string | null; workStart?: string | null; workEnd?: string | null; breakfastTime?: string | null; lunchTime?: string | null; dinnerTime?: string | null };

/** The person's anchors; meals the person has not set follow the wake and sleep times. */
export function anchorsOf(p: ProfileTimes): AnchorTimes {
  const wake = mins(p.wakeTime || '06:00');
  const sleep = mins(p.sleepTime || '23:00');
  return {
    WAKE: wake,
    BREAKFAST: p.breakfastTime ? mins(p.breakfastTime) : (wake + 90) % 1440,
    WORK_START: mins(p.workStart || '09:00'),
    LUNCH: p.lunchTime ? mins(p.lunchTime) : (wake + 450) % 1440,
    WORK_END: mins(p.workEnd || '17:00'),
    DINNER: p.dinnerTime ? mins(p.dinnerTime) : (sleep - 150 + 1440) % 1440,
    SLEEP: sleep,
  };
}

/** The anchors the old fixed template times were written for (wake 06:00, sleep 23:00, work 09:00-17:00). */
export const LEGACY = anchorsOf({});

/** Turns an old fixed clock time into the nearest anchor and an offset, as if it was written for [base]. */
export function inferAnchor(time: string, base: AnchorTimes = LEGACY): { anchor: Anchor; offset: number } {
  const t = mins(time);
  let best: { anchor: Anchor; offset: number } = { anchor: 'WAKE', offset: 0 };
  let bestAbs = Infinity;
  // Work anchors only win when they are a clearly closer fit, so a day off still follows wake and meals.
  for (const a of ANCHORS) {
    let off = t - base[a];
    if (off > 720) off -= 1440;
    if (off < -720) off += 1440;
    const cost = Math.abs(off) + (a === 'WORK_START' || a === 'WORK_END' ? 20 : 0);
    if (cost < bestAbs) { bestAbs = cost; best = { anchor: a, offset: off }; }
  }
  return best;
}

/**
 * The clock time of an anchored item for this person. Items stay inside the waking day: anything that would land
 * before wake or after sleep is pulled to the nearest edge (wake, or sleep - 15 min).
 */
export function place(anchor: string | null | undefined, offset: number, a: AnchorTimes, fallback?: string | null): string | null {
  if (!anchor || anchor === 'CLOCK' || anchor === 'PRAYER') return fallback ?? null;
  if (!(ANCHORS as readonly string[]).includes(anchor)) return fallback ?? null;
  const raw = (a[anchor as Anchor] + offset + 1440) % 1440;
  const day = fwd(a.WAKE, a.SLEEP) || 1440; // waking minutes
  const pos = fwd(a.WAKE, raw);
  if (pos <= day - 15 || anchor === 'SLEEP') return hhmm(anchor === 'SLEEP' && pos > day ? a.SLEEP : raw);
  // Outside the waking day: snap to whichever edge is closer.
  const afterSleep = pos - day, beforeWake = 1440 - pos;
  return hhmm(afterSleep < beforeWake ? a.SLEEP - 15 : a.WAKE);
}

export const timeOfDay = (time: string | null) => {
  if (!time) return 'ANY';
  const h = Number(time.slice(0, 2));
  return h < 5 ? 'NIGHT' : h < 12 ? 'MORNING' : h < 15 ? 'MIDDAY' : h < 18 ? 'AFTERNOON' : h < 21 ? 'EVENING' : 'NIGHT';
};

/** Fields that move the plan when they change. */
export const ANCHOR_FIELDS = ['wakeTime', 'sleepTime', 'workStart', 'workEnd', 'breakfastTime', 'lunchTime', 'dinnerTime'] as const;

/** Titles the old templates had with a clock time in them; replaced on the next rebuild. */
/** Seeded circle and persona titles that named a clock time (owner test, Part K.1 #1). */
const CLOCK_TITLES: Record<string, [{ en: string; bn: string }, string, number]> = {
  'Wake up by 6': [{ en: 'Wake up on time', bn: 'সময়মতো ঘুম থেকে ওঠা' }, 'WAKE', 0], 'Sleep by 11': [{ en: 'Sleep on time', bn: 'সময়মতো ঘুম' }, 'SLEEP', 0],
  'Phone away after 10': [{ en: 'Phone away before bed', bn: 'ঘুমের আগে ফোন দূরে' }, 'SLEEP', -60],
};
const OLD_TITLES: Record<string, string> = { tpl_breakfast: 'Eat breakfast before 9', tpl_sleep: 'In bed by 11' };

/**
 * K.2 "save means run": puts every anchored task of this person at the time their anchors give. Old tasks without an
 * anchor get one from the template, or from the nearest anchor of the default day they were written for; tasks the
 * person timed by hand (CLOCK) and prayers keep their time. Returns how many tasks moved.
 */
export async function rebuildPlan(db: any, userId: string): Promise<number> {
  const profile = await db.profile.findUnique({ where: { userId } });
  if (!profile) return 0;
  const a = anchorsOf(profile);
  const [tasks, templates] = await Promise.all([
    db.userTask.findMany({ where: { userId } }),
    db.taskTemplate.findMany({ select: { id: true, anchor: true, offsetMin: true, title: true, time: true } }),
  ]);
  const tpl = new Map<string, any>(templates.map((t: any) => [t.id, t]));
  let moved = 0;
  for (const t of tasks) {
    const data: Record<string, unknown> = {};
    let anchor: string | null = t.anchor, offset: number = t.offsetMin ?? 0;
    const fixed = CLOCK_TITLES[(t.title as any)?.en];
    if (fixed) { [data.title, anchor, offset] = fixed; Object.assign(data, { anchor, offsetMin: offset }); }
    if (!anchor) {
      const tp = t.templateId ? tpl.get(t.templateId) : null;
      if (tp?.anchor) { anchor = tp.anchor; offset = tp.offsetMin; }
      else if (!t.time || t.category === 'CUSTOM' || t.hifzId) anchor = 'CLOCK';
      else if (t.category === 'FAITH' && /prayer|namaz|নামাজ/i.test(JSON.stringify(t.title))) anchor = 'PRAYER';
      else ({ anchor, offset } = inferAnchor(t.time));
      Object.assign(data, { anchor, offsetMin: offset });
    }
    if (t.templateId && OLD_TITLES[t.templateId] && (t.title as any)?.en === OLD_TITLES[t.templateId]) data.title = tpl.get(t.templateId)?.title;

    const time = place(anchor, offset, a, t.time);
    if (time && time !== t.time) { data.time = time; data.timeOfDay = timeOfDay(time); moved++; }
    if (Object.keys(data).length) await db.userTask.update({ where: { id: t.id }, data });
  }
  return moved;
}

/** The anchor, offset and time for a new task made from a template. */
export function fromTemplate(t: { anchor?: string | null; offsetMin?: number | null; time?: string | null }, profile: ProfileTimes) {
  const anchor = t.anchor ?? (t.time ? inferAnchor(t.time).anchor : null);
  const offsetMin = t.anchor ? t.offsetMin ?? 0 : t.time ? inferAnchor(t.time).offset : 0;
  const time = place(anchor, offsetMin, anchorsOf(profile), t.time ?? null);
  return { anchor, offsetMin, time, timeOfDay: timeOfDay(time) as any };
}

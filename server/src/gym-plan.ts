/**
 * M48 (Master Part F.3b): pure rules of the gym program. The split comes from the days per week, the exercises from
 * the catalog and the equipment the gym has, sets and reps from the goal and experience, and the next session's
 * numbers from the last one. Condition limits of Part F.3 remove moves that are unsafe for the person.
 */
export type GymEx = { slug: string; name: { en: string; bn: string }; muscleGroup: string; equipment: string };
export type GymSetup = { days: number; experience: 'NEW' | 'MID' | 'EXPERT'; goal: 'LOSS' | 'MUSCLE' | 'STRENGTH' | 'FITNESS'; equipment: string[]; conditions?: Set<string>; sex?: string | null; age?: number | null };
export type PlanItem = { slug: string; sets: number; reps: number; restSec: number; unit: 'REPS' | 'MIN' | 'SEC' };
export type PlanDay = { key: string; title: { en: string; bn: string }; minutes: number; items: PlanItem[] };

/** The checklist shown in setup, mapped to the catalog's equipment kinds. Body weight is always there. */
export const EQUIPMENT: { key: string; label: { en: string; bn: string }; kinds: string[]; slugs?: RegExp }[] = [
  { key: 'TREADMILL', label: { en: 'Treadmill', bn: 'ট্রেডমিল' }, kinds: [], slugs: /^treadmill/ },
  { key: 'CYCLE', label: { en: 'Cycle', bn: 'সাইকেল' }, kinds: [], slugs: /cycle-bike|assault-bike|elliptical|stairmaster|rowing-machine|ski-erg/ },
  { key: 'DUMBBELL', label: { en: 'Dumbbells', bn: 'ডাম্বেল' }, kinds: ['DUMBBELL'] },
  { key: 'BARBELL', label: { en: 'Barbell', bn: 'বারবেল' }, kinds: ['BARBELL', 'PLATE'] },
  { key: 'BENCH', label: { en: 'Bench', bn: 'বেঞ্চ' }, kinds: [] },
  { key: 'CABLE', label: { en: 'Cable machine', bn: 'কেবল মেশিন' }, kinds: ['CABLE'] },
  { key: 'LAT_PULLDOWN', label: { en: 'Lat pulldown', bn: 'ল্যাট পুলডাউন' }, kinds: [], slugs: /pulldown|machine-row/ },
  { key: 'LEG_PRESS', label: { en: 'Leg press and leg machines', bn: 'লেগ প্রেস ও পায়ের মেশিন' }, kinds: [], slugs: /^leg-|hack-squat|calf|hip-a/ },
  { key: 'SMITH', label: { en: 'Smith machine', bn: 'স্মিথ মেশিন' }, kinds: [], slugs: /smith/ },
  { key: 'CHEST_MACHINE', label: { en: 'Chest and shoulder machines', bn: 'চেস্ট ও শোল্ডার মেশিন' }, kinds: [], slugs: /pec-deck|chest-press-machine|machine-shoulder-press|rear-delt-fly|back-extension/ },
  { key: 'KETTLEBELL', label: { en: 'Kettlebell', bn: 'কেটলবেল' }, kinds: ['KETTLEBELL'] },
  { key: 'BAND', label: { en: 'Resistance bands', bn: 'রেজিস্ট্যান্স ব্যান্ড' }, kinds: ['BAND'] },
];
const NEEDS_BENCH = /bench|skull-crusher|db-fly|incline|decline|hip-thrust|preacher|chest-supported/;

export function hasGear(e: GymEx, gear: string[]): boolean {
  if (NEEDS_BENCH.test(e.slug) && !gear.includes('BENCH')) return false;
  if (e.equipment === 'BODYWEIGHT') return true;
  if (e.equipment === 'MACHINE' || e.equipment === 'EQUIPMENT') return EQUIPMENT.some((q) => gear.includes(q.key) && q.slugs?.test(e.slug));
  return EQUIPMENT.some((q) => gear.includes(q.key) && q.kinds.includes(e.equipment));
}

/** Part F.3 condition limits: what a person with this condition does not get. */
export function unsafeFor(e: GymEx, c: Set<string>, experience: string): boolean {
  const s = e.slug;
  if ((c.has('HYPERTENSION') || c.has('HEART_DISEASE') || c.has('STROKE_HISTORY')) && (/deadlift|back-squat|front-squat|rack-pull|sled-push|good-morning|battle-rope|assault-bike|box-jump|wall-ball|treadmill-run/.test(s) || (e.equipment === 'BARBELL' && /bench-press|ohp/.test(s)))) return true;
  if (c.has('BACK_PAIN') && /deadlift|good-morning|barbell-row|t-bar-row|rack-pull|back-squat|kettlebell-swing|russian-twist|medicine-ball-slam|woodchop/.test(s)) return true;
  if (c.has('ARTHRITIS') && /squat|lunge|bulgarian|box-jump|jump-rope|step-up|treadmill-run|stairmaster|wall-ball/.test(s) && !/band-squat/.test(s)) return true;
  if (c.has('PREGNANCY')) return true; // pregnancy uses the Part G routines, not the gym program
  if (experience === 'NEW' && /deadlift|back-squat|front-squat|rack-pull|good-morning|nordic|pull-up|chin-up|dips-chest|ab-wheel|box-jump|bulgarian|skull-crusher|landmine|t-bar/.test(s)) return true;
  return false;
}

export const splitFor = (days: number): 'FULL' | 'UPPER_LOWER' | 'PPL' => (days <= 3 ? 'FULL' : days === 4 ? 'UPPER_LOWER' : 'PPL');

const DAYS: Record<string, { key: string; title: { en: string; bn: string }; groups: string[] }[]> = {
  FULL: [
    { key: 'FULL_A', title: { en: 'Full body A', bn: 'ফুল বডি এ' }, groups: ['LEGS', 'CHEST', 'BACK', 'SHOULDERS', 'CORE'] },
    { key: 'FULL_B', title: { en: 'Full body B', bn: 'ফুল বডি বি' }, groups: ['LEGS', 'BACK', 'CHEST', 'ARMS', 'CORE'] },
    { key: 'FULL_C', title: { en: 'Full body C', bn: 'ফুল বডি সি' }, groups: ['GLUTES', 'CHEST', 'BACK', 'SHOULDERS', 'CORE'] },
  ],
  UPPER_LOWER: [
    { key: 'UPPER_A', title: { en: 'Upper day', bn: 'আপার ডে' }, groups: ['CHEST', 'BACK', 'SHOULDERS', 'ARMS', 'ARMS'] },
    { key: 'LOWER_A', title: { en: 'Lower day', bn: 'লোয়ার ডে' }, groups: ['LEGS', 'LEGS', 'GLUTES', 'LEGS', 'CORE'] },
    { key: 'UPPER_B', title: { en: 'Upper day 2', bn: 'আপার ডে ২' }, groups: ['BACK', 'CHEST', 'SHOULDERS', 'ARMS', 'CORE'] },
    { key: 'LOWER_B', title: { en: 'Lower day 2', bn: 'লোয়ার ডে ২' }, groups: ['LEGS', 'GLUTES', 'LEGS', 'LEGS', 'CORE'] },
  ],
  PPL: [
    { key: 'PUSH', title: { en: 'Push day', bn: 'পুশ ডে' }, groups: ['CHEST', 'CHEST', 'SHOULDERS', 'SHOULDERS', 'ARMS'] },
    { key: 'PULL', title: { en: 'Pull day', bn: 'পুল ডে' }, groups: ['BACK', 'BACK', 'BACK', 'ARMS', 'CORE'] },
    { key: 'LEGS', title: { en: 'Leg day', bn: 'লেগ ডে' }, groups: ['LEGS', 'LEGS', 'GLUTES', 'LEGS', 'CORE'] },
    { key: 'PUSH_B', title: { en: 'Push day 2', bn: 'পুশ ডে ২' }, groups: ['CHEST', 'SHOULDERS', 'CHEST', 'ARMS', 'CORE'] },
    { key: 'PULL_B', title: { en: 'Pull day 2', bn: 'পুল ডে ২' }, groups: ['BACK', 'BACK', 'SHOULDERS', 'ARMS', 'CORE'] },
    { key: 'LEGS_B', title: { en: 'Leg day 2', bn: 'লেগ ডে ২' }, groups: ['LEGS', 'GLUTES', 'LEGS', 'LEGS', 'CORE'] },
  ],
};
/** Push and pull days take arm moves of the matching kind. */
const PUSH_ARM = /tricep|pushdown|skull|bench-dip|close-grip-bench|overhead-tricep/, PULL_ARM = /curl|hang|farmer|wrist/;
const TIMED = /plank|dead-hang|farmer/;

const scheme = (s: GymSetup): { sets: number; reps: number; rest: number } => {
  const base = s.goal === 'STRENGTH' ? { sets: 4, reps: 6, rest: 90 } : s.goal === 'MUSCLE' ? { sets: 3, reps: 10, rest: 75 } : s.goal === 'LOSS' ? { sets: 3, reps: 12, rest: 60 } : { sets: 3, reps: 10, rest: 60 };
  // Beginners, people over 55 and anyone with a pressure or heart condition stay with lighter weights for more reps.
  const gentle = s.experience === 'NEW' || (s.age ?? 30) >= 55 || !!s.conditions?.has('HYPERTENSION') || !!s.conditions?.has('HEART_DISEASE');
  if (gentle) return { sets: s.experience === 'NEW' ? 2 : 3, reps: Math.max(base.reps, 12), rest: Math.max(base.rest, 75) };
  return s.experience === 'EXPERT' ? { ...base, sets: base.sets + 1 } : base;
};

/** Beginners get machines and body weight first; everyone gets the same move for the same slot each week. */
function pick(pool: GymEx[], group: string, used: Set<string>, s: GymSetup, dayKey: string, n: number): GymEx | null {
  let list = pool.filter((e) => e.muscleGroup === group && !used.has(e.slug));
  if (group === 'ARMS' && /PUSH/.test(dayKey)) list = list.filter((e) => PUSH_ARM.test(e.slug)).length ? list.filter((e) => PUSH_ARM.test(e.slug)) : list;
  if (group === 'ARMS' && /PULL/.test(dayKey)) list = list.filter((e) => PULL_ARM.test(e.slug)).length ? list.filter((e) => PULL_ARM.test(e.slug)) : list;
  if (group === 'SHOULDERS' && /PULL/.test(dayKey)) list = list.filter((e) => /face-pull|rear|pull-apart|external/.test(e.slug)).length ? list.filter((e) => /face-pull|rear|pull-apart|external/.test(e.slug)) : list;
  // The main move of each muscle group comes first (a press before a fly, a pulldown before a back extension).
  const prime = (e: GymEx) => { const i = (PRIME[group] ?? []).indexOf(e.slug); return i < 0 ? 99 : i; };
  const gear = (e: GymEx) => (s.experience === 'NEW' ? ({ MACHINE: 0, CABLE: 1, BODYWEIGHT: 2, DUMBBELL: 3, BAND: 3, KETTLEBELL: 4, PLATE: 4, EQUIPMENT: 5, BARBELL: 6 } as Record<string, number>)[e.equipment] ?? 5 : ({ BARBELL: 0, DUMBBELL: 1, MACHINE: 2, CABLE: 2, BODYWEIGHT: 3, KETTLEBELL: 3, PLATE: 4, BAND: 5, EQUIPMENT: 5 } as Record<string, number>)[e.equipment] ?? 5);
  list.sort((a, b) => prime(a) - prime(b) || gear(a) - gear(b) || a.slug.localeCompare(b.slug));
  if (!list.length) return null;
  // The second and third day of a split start one move further down the list, so the days differ.
  const variant = /_C$/.test(dayKey) ? 2 : /_B$/.test(dayKey) ? 1 : 0;
  return list[Math.min(n === d0(group, dayKey) ? variant : 0, list.length - 1)];
}
/** Index of the first slot of a group in a day (only that slot takes the day's variant). */
const d0 = (group: string, dayKey: string) => (Object.values(DAYS).flat().find((d) => d.key === dayKey)?.groups ?? []).indexOf(group);
const PRIME: Record<string, string[]> = {
  LEGS: ['leg-press', 'goblet-squat', 'back-squat', 'smith-squat', 'hack-squat', 'kb-goblet-squat', 'band-squat', 'leg-curl', 'romanian-deadlift', 'leg-extension', 'lunge', 'db-lunge-reverse', 'step-up-db', 'calf-raise', 'seated-calf'],
  CHEST: ['chest-press-machine', 'bench-press', 'db-bench', 'incline-db-press', 'push-up-gym', 'incline-bench', 'pec-deck', 'chest-fly', 'db-fly', 'band-chest-press'],
  BACK: ['lat-pulldown', 'seated-row', 'machine-row', 'db-row', 'barbell-row', 'pull-up', 'inverted-row', 'close-grip-pulldown', 'band-row', 'kb-row', 'chest-supported-row', 'straight-arm-pulldown', 'back-extension'],
  SHOULDERS: ['machine-shoulder-press', 'db-shoulder-press', 'ohp', 'lateral-raise', 'face-pull', 'kb-press', 'cable-lateral', 'arnold-press', 'rear-delt-fly', 'db-rear-fly', 'band-pull-apart'],
  ARMS: ['bicep-curl', 'tricep-pushdown', 'cable-curl', 'hammer-curl', 'rope-pushdown', 'bench-dip', 'overhead-tricep', 'ez-bar-curl'],
  GLUTES: ['hip-thrust', 'glute-bridge-bar', 'hip-abduction', 'cable-kickback', 'kettlebell-swing', 'single-leg-rdl'],
  CORE: ['plank-gym', 'dead-bug-gym', 'cable-crunch', 'pallof-press', 'leg-raise-bench', 'side-plank-gym', 'mountain-climber-gym', 'decline-crunch'],
};

export function buildProgram(catalog: GymEx[], s: GymSetup): { split: string; days: PlanDay[]; needsClearance: boolean } {
  const c = s.conditions ?? new Set<string>();
  const pool = catalog.filter((e) => hasGear(e, s.equipment) && !unsafeFor(e, c, s.experience) && e.muscleGroup !== 'RECOVERY' && e.muscleGroup !== 'CARDIO');
  const cardio = catalog.filter((e) => e.muscleGroup === 'CARDIO' && hasGear(e, s.equipment) && !unsafeFor(e, c, s.experience)).sort((a, b) => a.slug.localeCompare(b.slug));
  const split = splitFor(s.days);
  const sc = scheme(s);
  const days = DAYS[split].slice(0, Math.max(2, Math.min(6, s.days))).map((d) => {
    const used = new Set<string>();
    const items: PlanItem[] = [];
    d.groups.forEach((g, n) => {
      const e = pick(pool, g, used, s, d.key, n) ?? pick(pool, g === 'GLUTES' ? 'LEGS' : g === 'ARMS' ? 'SHOULDERS' : 'CORE', used, s, d.key, n);
      if (!e) return;
      used.add(e.slug);
      items.push(TIMED.test(e.slug) ? { slug: e.slug, sets: Math.min(3, sc.sets), reps: 30, restSec: 45, unit: 'SEC' } : { slug: e.slug, sets: sc.sets, reps: g === 'CORE' ? Math.max(12, sc.reps) : sc.reps, restSec: sc.rest, unit: 'REPS' });
    });
    // A cardio finisher when the goal needs it (weight loss, general fitness).
    if ((s.goal === 'LOSS' || s.goal === 'FITNESS') && cardio.length) items.push({ slug: (cardio.find((e) => /walk|cycle|elliptical/.test(e.slug)) ?? cardio[0]).slug, sets: 1, reps: s.goal === 'LOSS' ? 15 : 10, restSec: 0, unit: 'MIN' });
    const work = items.reduce((m, i) => m + (i.unit === 'MIN' ? i.reps : i.sets * (0.75 + i.restSec / 60)), 0);
    return { key: d.key, title: d.title, minutes: Math.round((work + 8 + 5) / 5) * 5, items };
  });
  return { split, days, needsClearance: c.has('HEART_DISEASE') };
}

// ---- A session, set by set ----------------------------------------------------------------------------------------------

export type SetRow = { reps: number; kg: number; done: boolean };
export type SessionItem = { slug: string; name: { en: string; bn: string }; muscle: string; equipment: string; unit: 'REPS' | 'MIN' | 'SEC'; targetReps: number; restSec: number; sets: SetRow[]; skipped?: boolean; reason?: string; note?: { en: string; bn: string } | null; findWeight?: boolean };
export type Past = { sets: { reps: number; kg: number; done?: boolean }[]; targetReps: number };

const STEP: Record<string, number> = { BARBELL: 2.5, MACHINE: 5, CABLE: 2.5, DUMBBELL: 1, KETTLEBELL: 4, PLATE: 2.5 };
/**
 * F.3b point 7. All reps done last time: one more rep, and at the top of the range the smallest weight step.
 * Reps missed in the last two sessions: keep the weight, or lower it by a step when the first set was also short.
 */
export function nextNumbers(plan: PlanItem, equipment: string, history: Past[]): { reps: number; kg: number; note: { en: string; bn: string } | null; findWeight: boolean } {
  const last = history[0];
  if (!last || !last.sets.length) return { reps: plan.reps, kg: 0, note: null, findWeight: equipment !== 'BODYWEIGHT' && plan.unit === 'REPS' };
  const kg = Math.max(...last.sets.map((s) => s.kg || 0));
  const allDone = (p: Past) => p.sets.length > 0 && p.sets.every((s) => s.done !== false && s.reps >= p.targetReps);
  if (plan.unit !== 'REPS') return { reps: plan.reps, kg, note: null, findWeight: false };
  if (allDone(last)) {
    const top = plan.reps + 2;
    if (last.targetReps < top) return { reps: last.targetReps + 1, kg, note: { en: 'All reps done last time: one more rep today.', bn: 'গতবার সব রেপ হয়েছে: আজ এক রেপ বেশি।' }, findWeight: false };
    const step = STEP[equipment] ?? 0;
    return step && kg > 0 ? { reps: plan.reps, kg: kg + step, note: { en: `A small step up: ${kg + step} kg.`, bn: `একটু বাড়ানো হলো: ${kg + step} কেজি।` }, findWeight: false } : { reps: last.targetReps, kg, note: null, findWeight: false };
  }
  const prev = history[1];
  if (prev && !allDone(prev)) {
    const step = STEP[equipment] ?? 0;
    const firstShort = last.sets[0].reps < last.targetReps;
    return { reps: plan.reps, kg: firstShort && kg - step > 0 ? kg - step : kg, note: { en: 'Reps were short twice: staying here or a little lighter.', bn: 'দুবার রেপ কম হয়েছে: এখানেই থাকি, বা একটু হালকা।' }, findWeight: false };
  }
  return { reps: last.targetReps, kg, note: null, findWeight: false };
}

/** "বদলাও": another move for the same muscles with the gear the gym has, not already in the session. */
export function swapFor(slug: string, catalog: GymEx[], s: GymSetup, inSession: string[]): GymEx | null {
  const cur = catalog.find((e) => e.slug === slug);
  if (!cur) return null;
  const c = s.conditions ?? new Set<string>();
  const pr = (e: GymEx) => { const i = (PRIME[e.muscleGroup] ?? []).indexOf(e.slug); return i < 0 ? 99 : i; };
  const list = catalog.filter((e) => e.muscleGroup === cur.muscleGroup && e.slug !== slug && !inSession.includes(e.slug) && hasGear(e, s.equipment) && !unsafeFor(e, c, s.experience)).sort((a, b) => pr(a) - pr(b) || Number(b.equipment !== cur.equipment) - Number(a.equipment !== cur.equipment) || a.slug.localeCompare(b.slug));
  return list[0] ?? null;
}

export function sessionSummary(items: SessionItem[], minutes: number, bests: Record<string, number>) {
  let sets = 0, total = 0, volume = 0;
  const pbs: string[] = [];
  for (const i of items) {
    total += i.sets.length;
    const done = i.skipped ? [] : i.sets.filter((s) => s.done);
    sets += done.length;
    if (i.unit !== 'REPS') continue;
    volume += done.reduce((m, s) => m + s.reps * s.kg, 0);
    const top = Math.max(0, ...done.map((s) => s.kg * (1 + s.reps / 30)));
    if (top > 0 && top > (bests[i.slug] ?? 0) + 0.01 && bests[i.slug] != null) pbs.push(i.slug);
  }
  // The plan item earns a share of its points equal to the sets done.
  return { minutes, sets, totalSets: total, volumeKg: Math.round(volume), bests: pbs, share: total ? Math.round((sets / total) * 100) / 100 : 0 };
}

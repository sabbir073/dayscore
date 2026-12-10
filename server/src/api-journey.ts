/**
 * Phase 3 M37 — progression journey (Part 10) and the player's personal dose (Part 9.2).
 * Content (chains, ceilings, habit tracks) is admin-editable in the database; the rules live in progression-engine.ts.
 * Weeks roll lazily: whenever a journey is read, any finished weeks are closed with the ratings collected in them.
 */
import { BadRequestException, Body, Controller, Get, Injectable, NotFoundException, Param, Post } from '@nestjs/common';
import { ADMIN_ROLES, AuthUser, Me, Roles, Uid, dstr, toDate } from './common';
import { Db } from './db';
import { Feature, FeatureExempt, Features } from './features';
import { P2 } from './p2';
import {
  Ceiling, Chain, ChainState, HabitState, HabitTrack, Rating, afterSession, atCeiling, ceilingsFor, comeBack, dose, endWeek, habitNext, habitStart,
  place, resume, retest, splitDose,
} from './progression-engine';

const RATINGS: Rating[] = ['EASY', 'OK', 'HARD', 'CANT', 'PAIN'];
const GOALS = ['HEALTHY', 'STRENGTH', 'BACK_PAIN', 'PRAYER_COMFORT'];
const DEFAULT_CHAINS = ['push', 'squat', 'core'];
const WEEK = 7 * 86_400_000;

type Content = {
  chains: Map<string, { id: string; name: any; family: string; testItem: string; chain: Chain }>;
  rules: any[]; tracks: Map<string, any>; at: number;
};
type ChainRow = ChainState & { weekStart: string; ratings: Rating[] };
type HabitRow = HabitState & { periodStart: string; logs: { date: string; value: number }[] };

@Injectable()
export class Journey {
  private cache: Content | null = null;
  constructor(private db: Db, private p2: P2, private features: Features) {}

  invalidate() { this.cache = null; }

  async content(): Promise<Content> {
    if (this.cache && Date.now() - this.cache.at < 60_000) return this.cache;
    const rows = await this.db.progressionChain.findMany({ include: { steps: { orderBy: { order: 'asc' } } }, orderBy: { sortOrder: 'asc' } });
    const chains = new Map(rows.map((r) => [r.id, {
      id: r.id, name: r.name, family: r.family, testItem: r.testItem,
      chain: { id: r.id, tests: r.tests, levels: r.steps.map((s) => ({ item: s.itemSlug, sets: s.sets, maxSets: s.maxSets, min: s.min, max: s.max, unit: s.unit as 'reps' | 'sec' })) },
    }]));
    const rules = (await this.db.goalCeiling.findMany({ orderBy: { sortOrder: 'asc' } })).map((r) => ({
      ...r, ageBands: r.ageBands.length ? r.ageBands : undefined, conditions: r.conditions.length ? r.conditions : undefined, ceilings: r.ceilings as Record<string, Ceiling>,
    }));
    const tracks = new Map((await this.db.progressionTrack.findMany({ orderBy: { sortOrder: 'asc' } })).map((t) => [t.id, t]));
    this.cache = { chains, rules, tracks, at: Date.now() };
    return this.cache;
  }

  /** The person's goal and limits: the goal ceiling lowered by age band and health conditions. */
  async limits(uid: string) {
    const c = await this.content();
    const j = await this.db.userJourney.findUnique({ where: { userId: uid } });
    const { hp, set } = await this.p2.conditions(uid);
    const goal = j?.goal ?? 'HEALTHY';
    const lim = ceilingsFor(c.rules, goal, hp?.ageBand ?? null, [...set]);
    const limits = c.rules.filter((r) => r.goal === 'LIMIT' && ((r.ageBands && hp?.ageBand && r.ageBands.includes(hp.ageBand)) || (r.conditions && r.conditions.some((x: string) => set.has(x)))));
    return { goal, started: !!j, ageBand: hp?.ageBand ?? null, senior: hp?.ageBand === '60_PLUS', kid: hp?.ageBand === 'UNDER_18', ...lim, limitedBy: limits.map((r) => ({ id: r.id, name: r.name })) };
  }

  private trackCeiling(t: any, lim: { senior: boolean }) { return lim.senior && t.seniorCeiling != null ? t.seniorCeiling : t.ceiling; }
  private habitOf(t: any): HabitTrack { return { id: t.id, unit: t.unit, grow: t.grow, ceiling: t.ceiling, direction: t.direction }; }

  /** Close every finished week (chains) or period (habits) since the state was last touched. */
  private async roll(uid: string, row: { id: string; trackId: string; kind: string; state: any; history: any }, lim: Awaited<ReturnType<Journey['limits']>>, c: Content) {
    const now = Date.now();
    if (row.kind === 'CHAIN') {
      const ch = c.chains.get(row.trackId); if (!ch) return row;
      let s = row.state as ChainRow; const ceiling = lim.ceilings[row.trackId] ?? null;
      const weeks = Math.floor((now - new Date(s.weekStart).getTime()) / WEEK);
      if (weeks < 1) return row;
      const before = s.step;
      // The week that just ended counts its ratings; later empty weeks were missed and step back gently (never to zero).
      s = { ...endWeek(ch.chain, s, s.ratings, ceiling), weekStart: s.weekStart, ratings: [] } as ChainRow;
      const missed = weeks - 1 + (row.state.ratings.length ? 0 : 1);
      if (missed >= 2) s = { ...s, ...comeBack(ch.chain, s, missed), week: s.week + weeks - 1 } as ChainRow;
      else s.week += weeks - 1;
      s.weekStart = new Date(new Date(row.state.weekStart).getTime() + weeks * WEEK).toISOString();
      const history = [...(row.history as any[]), { at: new Date().toISOString(), step: s.step, sets: s.sets, reps: s.reps, phase: s.phase }].slice(-60);
      await this.db.userTrackState.update({ where: { id: row.id }, data: { state: s as any, history, ...(s.step !== before ? { lastChange: new Date() } : {}) } });
      const codes = [...(s.step > before ? ['JOURNEY_LEVEL'] : []), ...(s.phase === 'MAINTAIN' && row.state.phase !== 'MAINTAIN' ? ['JOURNEY_GOAL'] : [])];
      await this.p2.award(uid, codes);
      return { ...row, state: s, history };
    }
    const t = c.tracks.get(row.trackId); if (!t) return row;
    const period = t.grow?.every === 'month' ? 30 * 86_400_000 : WEEK;
    let s = row.state as HabitRow;
    const n = Math.floor((now - new Date(s.periodStart).getTime()) / period);
    if (n < 1) return row;
    const ht = this.habitOf(t);
    for (let i = 0; i < n; i++) {
      const logs = i === 0 ? await this.habitLogs(uid, t.id, s) : [];
      const meets = logs.filter((l) => (ht.direction ?? 1) > 0 ? l.value >= s.target * 0.9 : l.value <= s.target + 10).length;
      const kept = t.grow?.every === 'month' ? meets >= 1 : meets >= 4;
      s = { ...habitNext(ht, s, kept), periodStart: s.periodStart, logs: [] } as HabitRow;
    }
    s.periodStart = new Date(new Date(row.state.periodStart).getTime() + n * period).toISOString();
    const history = [...(row.history as any[]), { at: new Date().toISOString(), target: s.target, phase: s.phase }].slice(-60);
    await this.db.userTrackState.update({ where: { id: row.id }, data: { state: s as any, history, lastChange: new Date() } });
    if (s.phase === 'MAINTAIN' && row.state.phase !== 'MAINTAIN') await this.p2.award(uid, ['JOURNEY_GOAL']);
    return { ...row, state: s, history };
  }

  /** Logs of the period: walking and water come from the step and water logs, other habits from the person's check-ins. */
  private async habitLogs(uid: string, id: string, s: HabitRow) {
    const from = toDate(s.periodStart.slice(0, 10));
    if (id === 'walking') return (await this.db.stepDay.findMany({ where: { userId: uid, date: { gte: from } } })).map((d) => ({ date: dstr(d.date), value: d.steps }));
    if (id === 'water') return (await this.db.waterLog.findMany({ where: { userId: uid, date: { gte: from } } })).map((d) => ({ date: dstr(d.date), value: d.glasses }));
    return s.logs;
  }

  async rows(uid: string) {
    const c = await this.content(); const lim = await this.limits(uid);
    const rows = await this.db.userTrackState.findMany({ where: { userId: uid, active: true }, orderBy: { kind: 'asc' } });
    const out = [];
    for (const r of rows) out.push(await this.roll(uid, r, lim, c));
    return { c, lim, rows: out };
  }

  /** The player's dose for one item: the journey's level if the item is on one of the person's active chains. */
  async doseFor(uid: string, itemSlugs: string[]) {
    const map = new Map<string, { sets: number; perSet: number[]; reps: number; unit: string; maintain: boolean; deload: boolean; chainId: string }>();
    if (!(await this.features.isOn(uid, 'programs.progression'))) return map;
    const { c, rows } = await this.rows(uid);
    for (const r of rows) {
      if (r.kind !== 'CHAIN') continue;
      const ch = c.chains.get(r.trackId); const s = r.state as ChainRow; if (!ch || s.phase === 'PAUSED') continue;
      const d = dose(ch.chain, s);
      if (itemSlugs.includes(d.item)) map.set(d.item, { sets: d.sets, perSet: d.perSet, reps: d.reps, unit: d.unit, maintain: d.maintain, deload: d.deload, chainId: ch.id });
    }
    return map;
  }

  /** Beginner / mid / advanced, from the person's chains (used to split totals like "20 jumps" into sets). */
  async level(uid: string): Promise<'BEGINNER' | 'MID' | 'ADVANCED'> {
    const rows = await this.db.userTrackState.findMany({ where: { userId: uid, kind: 'CHAIN', active: true } });
    if (!rows.length) return 'BEGINNER';
    const avg = rows.reduce((a, r) => a + ((r.state as any).step ?? 0), 0) / rows.length;
    return avg >= 3 ? 'ADVANCED' : avg >= 1.5 ? 'MID' : 'BEGINNER';
  }

  /** Ratings from a finished session feed the chains that hold those items (safety reacts at once, growth at week end). */
  async rateItems(uid: string, ratings: Record<string, string>) {
    const { c, rows } = await this.rows(uid);
    const paused: string[] = [];
    for (const r of rows) {
      if (r.kind !== 'CHAIN') continue;
      const ch = c.chains.get(r.trackId); if (!ch) continue;
      const s = r.state as ChainRow; const item = ch.chain.levels[s.step]?.item;
      const rating = ratings[item] as Rating | undefined;
      if (!rating || !RATINGS.includes(rating)) continue;
      const next = { ...afterSession(ch.chain, s, rating), weekStart: s.weekStart, ratings: [...s.ratings, rating].slice(-7) } as ChainRow;
      if (rating === 'PAIN') paused.push(ch.id);
      await this.db.userTrackState.update({ where: { id: r.id }, data: { state: next as any } });
    }
    return paused;
  }

  /** One journey row for the screen: the road of levels, where the person is, the next step and the ceiling flag. */
  view(c: Content, lim: Awaited<ReturnType<Journey['limits']>>, r: { id: string; trackId: string; kind: string; state: any; history: any; lastChange: Date }, names: Map<string, any>) {
    if (r.kind === 'CHAIN') {
      const ch = c.chains.get(r.trackId)!; const s = r.state as ChainRow; const ceiling = lim.ceilings[r.trackId] ?? null;
      const d = dose(ch.chain, s); const ceilStep = ceiling ? ceiling.step : ch.chain.levels.length - 1;
      return {
        id: r.trackId, kind: 'CHAIN', name: ch.name, phase: s.phase, week: s.week, deload: d.deload,
        level: s.step + 1, of: ceilStep + 1, item: d.item, itemName: names.get(d.item) ?? null, sets: d.sets, reps: d.reps, perSet: d.perSet, unit: d.unit,
        ceiling: ceiling ? { ...ceiling, item: ch.chain.levels[ceiling.step]?.item, itemName: names.get(ch.chain.levels[ceiling.step]?.item) ?? null } : null,
        atCeiling: atCeiling(ch.chain, s, ceiling), nextWeek: new Date(new Date(s.weekStart).getTime() + WEEK).toISOString(), ratingsThisWeek: s.ratings,
        road: ch.chain.levels.slice(0, ceilStep + 1).map((L, i) => ({ item: L.item, name: names.get(L.item) ?? null, range: `${L.sets}-${L.maxSets} x ${L.min}-${L.max}`, unit: L.unit, done: i < s.step, current: i === s.step })),
        lastChange: r.lastChange, history: (r.history as any[]).slice(-12),
      };
    }
    const t = c.tracks.get(r.trackId)!; const s = r.state as HabitRow;
    return {
      id: r.trackId, kind: 'HABIT', name: t.name, unit: t.unit, note: t.note, phase: s.phase, start: s.start, target: s.target, ceiling: s.ceiling, direction: t.direction,
      every: t.grow?.every ?? 'week', step: t.grow?.value, atCeiling: s.phase === 'MAINTAIN', periods: s.periods,
      nextChange: new Date(new Date(s.periodStart).getTime() + (t.grow?.every === 'month' ? 30 * 86_400_000 : WEEK)).toISOString(),
      logs: s.logs, lastChange: r.lastChange, history: (r.history as any[]).slice(-12),
    };
  }

  async names(slugs: string[]) {
    return new Map((await this.db.activityItem.findMany({ where: { slug: { in: slugs } }, select: { slug: true, name: true } })).map((i) => [i.slug, i.name]));
  }

  async startChain(uid: string, id: string, how: { test?: number; self?: 'NEW' | 'SOME' | 'REGULAR' }) {
    const c = await this.content(); const lim = await this.limits(uid);
    const ch = c.chains.get(id); if (!ch) throw new NotFoundException('Unknown chain');
    const ceiling = lim.ceilings[id] ?? null;
    if (ceiling === null && id in lim.ceilings) throw new BadRequestException('This movement is not part of your plan for your goal or health.');
    if (how.test !== undefined && lim.noMaxTests) how = { self: 'NEW' };
    const s: ChainRow = { ...place(ch.chain, how, ceiling), weekStart: new Date().toISOString(), ratings: [] };
    if (how.test !== undefined) await this.db.fitnessTest.create({ data: { userId: uid, chainId: id, value: Math.round(how.test) } });
    await this.db.userTrackState.upsert({ where: { userId_trackId: { userId: uid, trackId: id } }, create: { userId: uid, trackId: id, kind: 'CHAIN', state: s as any }, update: { state: s as any, active: true, lastChange: new Date() } });
  }

  async startHabit(uid: string, id: string, start?: number, goal?: number) {
    const c = await this.content(); const lim = await this.limits(uid);
    const t = c.tracks.get(id); if (!t) throw new NotFoundException('Unknown track');
    let ceiling = this.trackCeiling(t, lim);
    // A personal goal can lower the ceiling (or set it for Quran and saving); it never raises a health limit.
    if (goal != null && Number.isFinite(goal)) ceiling = t.direction > 0 ? (lim.senior && t.seniorCeiling != null ? Math.min(goal, t.seniorCeiling) : goal) : goal;
    const s: HabitRow = { ...habitStart(this.habitOf({ ...t, ceiling }), start ?? t.startDefault, ceiling), periodStart: new Date().toISOString(), logs: [] };
    await this.db.userTrackState.upsert({ where: { userId_trackId: { userId: uid, trackId: id } }, create: { userId: uid, trackId: id, kind: 'HABIT', state: s as any }, update: { state: s as any, active: true, lastChange: new Date() } });
  }

  /** After a goal or health change: clamp every chain to its new ceiling, and let a higher ceiling resume growth. */
  async reclamp(uid: string) {
    const c = await this.content(); const lim = await this.limits(uid);
    for (const r of await this.db.userTrackState.findMany({ where: { userId: uid, kind: 'CHAIN', active: true } })) {
      const ch = c.chains.get(r.trackId); if (!ch) continue;
      const ceiling = lim.ceilings[r.trackId] ?? null;
      const s = r.state as ChainRow;
      if (ceiling === null && r.trackId in lim.ceilings) { await this.db.userTrackState.update({ where: { id: r.id }, data: { active: false } }); continue; }
      const at = atCeiling(ch.chain, s, ceiling);
      const next = { ...s, ...(at && ceiling ? { step: ceiling.step, sets: ceiling.sets, reps: ceiling.reps, extra: 0 } : {}), phase: s.phase === 'PAUSED' ? 'PAUSED' : at ? 'MAINTAIN' : 'GROW' };
      await this.db.userTrackState.update({ where: { id: r.id }, data: { state: next as any } });
    }
  }
}

@Controller('journey')
export class JourneyController {
  constructor(private j: Journey, private db: Db, private features: Features) {}

  /** The journey screen (Part 10.5): every active road, the goal and what limits it. */
  @Feature('programs.journeyScreen') @Get() async get(@Uid() uid: string) {
    const { c, lim, rows } = await this.j.rows(uid);
    const slugs = [...c.chains.values()].flatMap((ch) => ch.chain.levels.map((L) => L.item));
    const names = await this.j.names(slugs);
    const tracks = [];
    for (const r of rows) {
      if (r.kind === 'HABIT') { const t = c.tracks.get(r.trackId); if (!t || !(await this.features.isOn(uid, t.featureKey))) continue; }
      if (!c.chains.has(r.trackId) && !c.tracks.has(r.trackId)) continue;
      tracks.push(this.j.view(c, lim, r as any, names));
    }
    const goals = c.rules.filter((r) => GOALS.includes(r.goal) && !r.ageBands && !r.conditions).map((r) => ({ goal: r.goal, name: r.name, weeklyMinutes: r.weeklyMinutes, strengthDays: r.strengthDays }));
    const offer = {
      chains: [...c.chains.values()].filter((ch) => lim.ceilings[ch.id] !== null).map((ch) => ({ id: ch.id, name: ch.name, testItem: ch.testItem, testName: names.get(ch.testItem) ?? null, first: names.get(ch.chain.levels[0].item) ?? null, active: rows.some((r) => r.trackId === ch.id) })),
      habits: [] as any[],
    };
    for (const t of c.tracks.values()) if (await this.features.isOn(uid, t.featureKey)) offer.habits.push({ id: t.id, name: t.name, unit: t.unit, note: t.note, startDefault: t.startDefault, ceiling: lim.senior && t.seniorCeiling != null ? t.seniorCeiling : t.ceiling, direction: t.direction, active: rows.some((r) => r.trackId === t.id) });
    return {
      started: lim.started, goal: lim.goal, goals, weeklyMinutes: lim.weeklyMinutes, strengthDays: lim.strengthDays, noMaxTests: lim.noMaxTests, limitedBy: lim.limitedBy,
      phase: this.sessionPhase(rows), tracks, offer,
      maintainText: { en: 'This level is enough for your goal. Now the work is to keep it.', bn: 'এই লেভেলেই আপনার লক্ষ্যের জন্য যথেষ্ট; এখন ধরে রাখাই কাজ।' },
    };
  }

  /** Foundation (weeks 1-4), Build (5-12), Strong (13-24), Maintain (Part 10.3). */
  private sessionPhase(rows: { kind: string; state: any }[]) {
    const ch = rows.filter((r) => r.kind === 'CHAIN');
    if (!ch.length) return null;
    if (ch.every((r) => r.state.phase === 'MAINTAIN')) return { id: 'MAINTAIN', minutes: [20, 30] };
    const w = Math.max(...ch.map((r) => r.state.week ?? 1));
    return w <= 4 ? { id: 'FOUNDATION', minutes: [10, 15] } : w <= 12 ? { id: 'BUILD', minutes: [15, 25] } : { id: 'STRONG', minutes: [20, 35] };
  }

  /** Start the journey: pick a goal, then a start test or a self-pick for each movement, plus any habits. */
  @Feature('programs.progression') @Post('start') async start(@Uid() uid: string, @Body() b: { goal?: string; self?: 'NEW' | 'SOME' | 'REGULAR'; tests?: Record<string, number>; chains?: string[]; habits?: Record<string, number | null> }) {
    const goal = GOALS.includes(b.goal ?? '') ? b.goal! : 'HEALTHY';
    await this.db.userJourney.upsert({ where: { userId: uid }, create: { userId: uid, goal }, update: { goal } });
    const lim = await this.j.limits(uid);
    const testsOn = await this.features.isOn(uid, 'programs.progression.startTest');
    const ids = (b.chains?.length ? b.chains : DEFAULT_CHAINS).filter((id) => lim.ceilings[id] !== null);
    for (const id of ids) {
      const t = b.tests?.[id];
      await this.j.startChain(uid, id, testsOn && t != null && Number.isFinite(Number(t)) ? { test: Number(t) } : { self: ['NEW', 'SOME', 'REGULAR'].includes(b.self ?? '') ? b.self : 'NEW' });
    }
    for (const [id, start] of Object.entries(b.habits ?? {})) await this.j.startHabit(uid, id, start == null ? undefined : Number(start));
    return this.get(uid);
  }

  @Feature('programs.progression') @Post('goal') async goal(@Uid() uid: string, @Body() b: { goal: string }) {
    if (!GOALS.includes(b.goal)) throw new BadRequestException('Unknown goal');
    await this.db.userJourney.upsert({ where: { userId: uid }, create: { userId: uid, goal: b.goal }, update: { goal: b.goal } });
    await this.j.reclamp(uid);
    return this.get(uid);
  }

  @Feature('programs.progression') @Post('chains/:id') async addChain(@Uid() uid: string, @Param('id') id: string, @Body() b: { test?: number; self?: 'NEW' | 'SOME' | 'REGULAR' }) {
    await this.j.startChain(uid, id, b.test != null ? { test: Number(b.test) } : { self: b.self ?? 'NEW' });
    return this.get(uid);
  }

  @Feature('programs.progression') @Post('habits/:id') async addHabit(@Uid() uid: string, @Param('id') id: string, @Body() b: { start?: number; goal?: number }) {
    await this.j.startHabit(uid, id, b.start == null ? undefined : Number(b.start), b.goal == null ? undefined : Number(b.goal));
    return this.get(uid);
  }

  /** A check-in for a habit (Quran pages, study minutes, saving %, bedtime); walking and water read their own logs. */
  @Feature('programs.progression') @Post('habits/:id/log') async logHabit(@Uid() uid: string, @Param('id') id: string, @Body() b: { value: number; date?: string }) {
    const r = await this.db.userTrackState.findUnique({ where: { userId_trackId: { userId: uid, trackId: id } } });
    if (!r || r.kind !== 'HABIT') throw new NotFoundException('Not on this journey');
    const s = r.state as any; const date = b.date ?? new Date().toISOString().slice(0, 10);
    const logs = [...(s.logs ?? []).filter((l: any) => l.date !== date), { date, value: Number(b.value) }].slice(-31);
    await this.db.userTrackState.update({ where: { id: r.id }, data: { state: { ...s, logs } } });
    return { ok: true };
  }

  /** Rate a movement directly (the player sends ratings with the session; this is for a quick check-in). */
  @Feature('programs.progression') @Post('chains/:id/rate') async rate(@Uid() uid: string, @Param('id') id: string, @Body() b: { rating: string }) {
    if (!RATINGS.includes(b.rating as Rating)) throw new BadRequestException('Unknown rating');
    const r = await this.db.userTrackState.findUnique({ where: { userId_trackId: { userId: uid, trackId: id } } });
    if (!r || r.kind !== 'CHAIN') throw new NotFoundException('Not on this journey');
    const c = await this.j.content(); const ch = c.chains.get(id)!;
    const s = r.state as ChainRow;
    const next = { ...afterSession(ch.chain, s, b.rating as Rating), weekStart: s.weekStart, ratings: [...s.ratings, b.rating].slice(-7) };
    await this.db.userTrackState.update({ where: { id: r.id }, data: { state: next as any } });
    return { ok: true, paused: next.phase === 'PAUSED', safety: b.rating === 'PAIN' };
  }

  @Feature('programs.progression.retest') @Post('chains/:id/retest') async retest(@Uid() uid: string, @Param('id') id: string, @Body() b: { value: number }) {
    const r = await this.db.userTrackState.findUnique({ where: { userId_trackId: { userId: uid, trackId: id } } });
    if (!r || r.kind !== 'CHAIN') throw new NotFoundException('Not on this journey');
    const c = await this.j.content(); const lim = await this.j.limits(uid);
    const ch = c.chains.get(id)!; const s = r.state as ChainRow;
    const value = Math.max(0, Math.round(Number(b.value) || 0));
    await this.db.fitnessTest.create({ data: { userId: uid, chainId: id, value } });
    const next = { ...retest(ch.chain, s, value, lim.ceilings[id] ?? null), weekStart: s.weekStart, ratings: s.ratings };
    await this.db.userTrackState.update({ where: { id: r.id }, data: { state: next as any, lastChange: new Date() } });
    return this.get(uid);
  }

  @Feature('programs.progression') @Post(':id/resume') async resume(@Uid() uid: string, @Param('id') id: string) {
    const r = await this.db.userTrackState.findUnique({ where: { userId_trackId: { userId: uid, trackId: id } } });
    if (!r || r.kind !== 'CHAIN') throw new NotFoundException('Not on this journey');
    const ch = (await this.j.content()).chains.get(id)!; const s = r.state as ChainRow;
    await this.db.userTrackState.update({ where: { id: r.id }, data: { state: { ...resume(ch.chain, s), weekStart: s.weekStart, ratings: [] } as any } });
    return this.get(uid);
  }

  @Feature('programs.progression') @Post(':id/stop') async stop(@Uid() uid: string, @Param('id') id: string) {
    await this.db.userTrackState.updateMany({ where: { userId: uid, trackId: id }, data: { active: false } });
    return this.get(uid);
  }

  /** Split a total ("20 jumps") into sets for this person's level (Part 9.2). */
  @Feature('programs.player') @Get('split/:total') async split(@Uid() uid: string, @Param('total') total: string) {
    return splitDose(Math.max(1, Number(total) || 1), await this.j.level(uid));
  }
}

/**
 * Admin animation editor (Part 9.3): list, edit angles and tempo, mark reviewed. Trainers use the medical reviewer role.
 * An uploaded Lottie or video (mediaUrl) replaces the pose animation in the app without code changes.
 */
@FeatureExempt('admin or system')
@Roles(...ADMIN_ROLES, 'REVIEWER_MEDICAL')
@Controller('admin/animations')
export class AnimationsAdminController {
  constructor(private db: Db, private j: Journey) {}

  @Get() async list() {
    const rows = await this.db.poseAnimation.findMany({ select: { itemSlug: true, archetype: true, view: true, repDurationMs: true, hold: true, character: true, mediaUrl: true, reviewedAt: true, updatedAt: true, linkUrl: true, linkStart: true, linkEnd: true, linkSource: true, linkLicense: true, linkOk: true, preferred: true }, orderBy: { itemSlug: 'asc' } });
    const items = new Map((await this.db.activityItem.findMany({ where: { slug: { in: rows.map((r) => r.itemSlug) } }, select: { slug: true, name: true, kind: true } })).map((i) => [i.slug, i]));
    // How many routines use each item, so the most used ones are reviewed first (top 50 by trainer, Part 9.4).
    const used = await this.db.routineStep.groupBy({ by: ['itemSlug'], _count: { _all: true } });
    const uses = new Map(used.map((u) => [u.itemSlug, u._count._all]));
    const missing = (await this.db.activityItem.findMany({ select: { slug: true } })).map((i) => i.slug).filter((s) => !rows.some((r) => r.itemSlug === s));
    return { rows: rows.map((r) => ({ ...r, name: items.get(r.itemSlug)?.name ?? null, kind: items.get(r.itemSlug)?.kind ?? null, uses: uses.get(r.itemSlug) ?? 0 })).sort((a, b) => b.uses - a.uses), missing };
  }

  @Get(':slug') async one(@Param('slug') slug: string) {
    const a = await this.db.poseAnimation.findUnique({ where: { itemSlug: slug } });
    if (!a) throw new NotFoundException('No animation');
    return { ...a, item: await this.db.activityItem.findUnique({ where: { slug }, select: { slug: true, name: true, kind: true, formCue: true, steps: true } }) };
  }

  @Post(':slug') async save(@Me() me: AuthUser, @Param('slug') slug: string, @Body() b: { keyframes?: unknown; repDurationMs?: number; view?: string; props?: unknown; character?: string; hold?: boolean; mediaUrl?: string | null; mediaKind?: string | null }) {
    const before = await this.db.poseAnimation.findUnique({ where: { itemSlug: slug } });
    if (!before) throw new NotFoundException('No animation');
    if (b.keyframes !== undefined && (!Array.isArray(b.keyframes) || b.keyframes.length < 1)) throw new BadRequestException('Keyframes must be a non-empty list');
    const data: Record<string, unknown> = {};
    if (b.keyframes !== undefined) data.keyframes = b.keyframes;
    if (b.repDurationMs !== undefined) data.repDurationMs = Math.min(10_000, Math.max(400, Math.round(Number(b.repDurationMs))));
    if (b.view && ['side', 'front'].includes(b.view)) data.view = b.view;
    if (b.props !== undefined) data.props = b.props;
    if (b.character && ['adult', 'adult2', 'kid', 'senior', 'seated'].includes(b.character)) data.character = b.character;
    if (b.hold !== undefined) data.hold = !!b.hold;
    if (b.mediaUrl !== undefined) { data.mediaUrl = b.mediaUrl || null; data.mediaKind = b.mediaUrl ? (b.mediaKind ?? (String(b.mediaUrl).endsWith('.json') ? 'LOTTIE' : 'VIDEO')) : null; }
    // Any change to the movement clears the review mark: a trainer must look again.
    if (data.keyframes || data.repDurationMs) { data.reviewedById = null; data.reviewedAt = null; }
    const row = await this.db.poseAnimation.update({ where: { itemSlug: slug }, data });
    await this.db.auditLog.create({ data: { actorId: me.id, action: 'update', entity: 'animation', entityId: slug, before: before as any, after: row as any } });
    return row;
  }

  @Post(':slug/review') async review(@Me() me: AuthUser, @Param('slug') slug: string, @Body() b: { reviewed: boolean }) {
    const row = await this.db.poseAnimation.update({ where: { itemSlug: slug }, data: b.reviewed ? { reviewedById: me.id, reviewedAt: new Date() } : { reviewedById: null, reviewedAt: null } });
    await this.db.auditLog.create({ data: { actorId: me.id, action: b.reviewed ? 'review' : 'unreview', entity: 'animation', entityId: slug } });
    return row;
  }

  /** Re-read chains, ceilings and tracks now instead of within a minute (after editing them in Content). */
  @Post('-/reload-journey') reload() { this.j.invalidate(); return { ok: true }; }
}

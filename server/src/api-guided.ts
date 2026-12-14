import { BadRequestException, Body, Controller, Get, NotFoundException, Param, Post, Query } from '@nestjs/common';
import { AuthUser, KidOk, Me, Uid, addDays, dstr, need, toDate } from './common';
import { Videos } from './api-media';
import { Feature } from './features';
import { keepFitting, whoOf } from './eligibility';
import { tickSource } from './plan-catalog';
import { DayService } from './days';
import { Db } from './db';
import { P2, fill } from './p2';
import { Journey } from './api-journey';
import { splitDose } from './progression-engine';
import { Cycle } from './cycle-service';

const CYCLE_GENTLE = 'cycle-gentle';

const SESSION_BADGES: [number, string][] = [[1, 'SESSION_1'], [10, 'SESSION_10'], [50, 'SESSION_50']];
const LEARN = ['salah-fajr-learn', 'salah-dhuhr-learn', 'salah-asr-learn', 'salah-maghrib-learn', 'salah-isha-learn'];

@Controller()
export class GuidedController {
  constructor(private db: Db, private days: DayService, private p2: P2, private journey: Journey, private cycle: Cycle, private videos: Videos) {}

  // ---- Library (Part 4, 13.1) ---------------------------------------------------------------------------------------------
  @Feature('programs.player') @Get('activities') async activities(@Uid() uid: string, @Query('kind') kind?: string, @Query('area') area?: string, @Query('q') q?: string) {
    const rows = await this.db.activityItem.findMany({
      where: { status: 'PUBLISHED', ...(kind ? { kind } : {}), ...(area ? { bodyAreas: { has: area } } : {}), ...(q ? { OR: [{ slug: { contains: q.toLowerCase() } }, { name: { path: ['en'], string_contains: q } }, { name: { path: ['bn'], string_contains: q } }] } : {}) },
      orderBy: [{ kind: 'asc' }, { difficulty: 'asc' }], take: 300,
    });
    return keepFitting(await whoOf(this.db, uid), rows, (a) => `${a.slug} ${JSON.stringify(a.name)}`);
  }
  @Feature('programs.player') @Get('activities/:slug') async activity(@Param('slug') slug: string) {
    const a = await this.db.activityItem.findUnique({ where: { slug } });
    if (!a) throw new NotFoundException('Not found');
    return { ...a, animation: await this.db.poseAnimation.findUnique({ where: { itemSlug: slug } }), video: (await this.videos.bySlug([slug])).get(slug) ?? null };
  }

  @Feature('programs.player') @Get('routines') async routines(@Uid() uid: string, @Query('type') type?: string, @Query('religion') religion?: string) {
    const rows = keepFitting(await whoOf(this.db, uid), await this.db.guidedRoutine.findMany({ where: { status: 'PUBLISHED', ...(type ? { type } : {}), ...(religion ? { religionCode: religion } : {}) }, include: { steps: { select: { itemSlug: true } } }, orderBy: { sortOrder: 'asc' } }), (r) => `${r.slug} ${JSON.stringify(r.title)}`);
    const { set } = await this.p2.conditions(uid);
    const items = new Map((await this.db.activityItem.findMany({ select: { slug: true, contraindications: true } })).map((i) => [i.slug, i.contraindications]));
    return rows.map(({ steps, ...r }) => {
      const all = new Set([...r.contraindications, ...steps.flatMap((s) => items.get(s.itemSlug) ?? [])]);
      const hits = [...all].filter((c) => set.has(c));
      return { ...r, steps: steps.length, safety: hits.length ? { level: hits.some((h) => ['HEART_DISEASE', 'PREGNANCY', 'STROKE_HISTORY', 'POST_SURGERY'].includes(h)) ? 'RED' : 'AMBER', reasons: hits } : { level: 'GREEN', reasons: [] } };
    });
  }

  /** How hard the next session is: +10% after "too easy", -10% after "too hard" (last 5 sessions), kept between 60% and 150%. */
  private async factor(uid: string, routineId: string) {
    const last = await this.db.activitySession.findMany({ where: { userId: uid, routineId, feedback: { not: null } }, orderBy: { startedAt: 'desc' }, take: 5 });
    const f = last.reduce((s, x) => s + (x.feedback === 'TOO_EASY' ? 0.1 : x.feedback === 'TOO_HARD' ? -0.1 : 0), 1);
    return Math.min(1.5, Math.max(0.6, Math.round(f * 10) / 10));
  }

  /** Figma 34 "Start this exercise": `one-<item>` is a one-step routine made on first use from the item's written dose. */
  private async ensureSingle(slug: string) {
    if (!slug.startsWith('one-')) return;
    if (await this.db.guidedRoutine.findUnique({ where: { slug }, select: { id: true } })) return;
    const item = await this.db.activityItem.findUnique({ where: { slug: slug.slice(4) } });
    if (!item || item.status !== 'PUBLISHED') return;
    const d = (item.dose ?? {}) as { reps?: number; sets?: number; sec?: number };
    await this.db.guidedRoutine.create({
      data: {
        slug, type: item.kind === 'EXERCISE' ? 'EXERCISE' : item.kind, status: 'DRAFT', title: item.name as object, summary: { en: 'One exercise', bn: 'একটি ব্যায়াম' },
        durationMin: Math.max(1, Math.ceil(((d.sec ?? (d.reps ?? 10) * 3) * (d.sets ?? 1)) / 60)),
        steps: { create: [{ order: 1, itemSlug: item.slug, reps: d.sec ? null : d.reps ?? 10, sets: d.sets ?? null, durationSec: d.sec ?? null }] },
      },
    }).catch(() => undefined);
  }

  /** One routine ready for the player: steps with their items, the personal dose and a safety check. */
  @Feature('programs.player') @KidOk() @Get('routines/:slug') async routine(@Me() me: AuthUser, @Param('slug') slug: string, @Query('keep') keep?: string): Promise<any> {
    // Kid Mode: only kids, breathing and prayer-learning routines, at their written dose, without the parent's personal data.
    if (me.kid) return this.kidRoutine(slug);
    const uid = me.id;
    await this.ensureSingle(slug);
    const r = await this.db.guidedRoutine.findFirst({ where: { OR: [{ slug }, { id: slug }] }, include: { steps: { orderBy: { order: 'asc' } } } });
    if (!r) throw new NotFoundException('Routine not found');
    const items = new Map((await this.db.activityItem.findMany({ where: { slug: { in: r.steps.map((s) => s.itemSlug) } } })).map((i) => [i.slug, i]));
    // Cycle (Part 4.3): on a period day high-impact moves and inversions swap for the gentle routine, and the dose is -30%.
    // The person can keep the original ("keep=1"), which then runs at her normal dose.
    const today = await this.p2.today(uid);
    const cyc = r.type === 'EXERCISE' ? await this.cycle.dayState(uid, today) : null;
    const periodPlan = !!cyc?.period && !!cyc.plans;
    const high = r.steps.some((s) => { const i = items.get(s.itemSlug); return (i?.met ?? 0) >= 7 || /jump|burpee|inversion|headstand|handstand|shoulder-stand/.test(s.itemSlug); });
    if (periodPlan && high && keep !== '1' && r.slug !== CYCLE_GENTLE) {
      const gentle = await this.routine(me, CYCLE_GENTLE, '1');
      return { ...gentle, cycleSwap: { from: { slug: r.slug, title: r.title }, reason: { en: 'Period day: a gentler version. You can switch back.', bn: 'পিরিয়ডের দিন: হালকা সংস্করণ। চাইলে আগেরটায় ফিরতে পারেন।' } } };
    }
    const k = r.type === 'PRAYER' ? 1 : (await this.factor(uid, r.id)) * (periodPlan && keep !== '1' && r.slug !== CYCLE_GENTLE ? 0.7 : 1);
    const scale = (v: number | null) => (v == null ? null : Math.max(1, Math.round(v * k)));
    const safety = await this.p2.routineSafety(uid, r);
    const swap = safety.level === 'RED' ? await this.db.guidedRoutine.findUnique({ where: { slug: r.type === 'PRAYER' ? 'sick-prayer' : 'recovery-gentle' }, select: { slug: true, title: true, durationMin: true } }) : null;
    const hp = await this.db.healthProfile.findUnique({ where: { userId: uid } });
    // Part 9: every exercise step carries its pose animation, and its sets come from the person's journey or a split of the total.
    const anims = new Map((await this.db.poseAnimation.findMany({ where: { itemSlug: { in: r.steps.map((s) => s.itemSlug) } } })).map((a) => [a.itemSlug, a]));
    const mine = r.type === 'PRAYER' ? new Map() : await this.journey.doseFor(uid, r.steps.map((s) => s.itemSlug));
    const level = await this.journey.level(uid);
    const light = periodPlan && keep !== '1' && r.slug !== CYCLE_GENTLE;
    const plan = (s: (typeof r.steps)[number]) => {
      const j = mine.get(s.itemSlug);
      if (j) return { sets: j.sets, perSet: light ? j.perSet.map((x: number) => Math.max(1, Math.round(x * 0.7))) : j.perSet, unit: j.unit, fromJourney: j.chainId, maintain: j.maintain, deload: j.deload };
      if (s.reps && (s.sets ?? 1) <= 1) { const sp = splitDose(scale(s.reps)!, level); return { sets: sp.sets, perSet: Array.from({ length: sp.sets }, (_, i) => Math.min(sp.reps, scale(s.reps)! - i * sp.reps)).filter((x) => x > 0), unit: 'reps', fromJourney: null }; }
      if (s.reps) return { sets: s.sets!, perSet: Array(s.sets!).fill(scale(s.reps)), unit: 'reps', fromJourney: null };
      if (s.durationSec) return { sets: s.sets ?? 1, perSet: Array(s.sets ?? 1).fill(scale(s.durationSec)), unit: 'sec', fromJourney: null };
      return null;
    };
    const vids = await this.videos.bySlug(r.steps.map((s) => s.itemSlug));
    return {
      ...r, factor: k, safety, swap, weightKg: hp?.weightKg ?? null, level, cycleLight: light,
      // Content not yet checked by a qualified reviewer is still shown, with a note (owner decision 2026-12-09).
      reviewed: r.steps.every((s) => { const i = items.get(s.itemSlug); return !i || !!(i.kind === 'PRAYER' ? i.reviewedAt : i.reviewedById); }),
      steps: r.steps.map((s) => ({ ...s, reps: scale(s.reps), durationSec: scale(s.durationSec), item: items.get(s.itemSlug) ?? null, animation: anims.get(s.itemSlug) ?? null, video: vids.get(s.itemSlug) ?? null, plan: plan(s), restSec: s.restSec ?? (r.type === 'EXERCISE' ? 30 : 15) })),
    };
  }

  private async kidRoutine(slug: string) {
    const r = await this.db.guidedRoutine.findFirst({ where: { slug, type: { in: ['KIDS', 'BREATHING', 'PRAYER', 'STRETCH'] } }, include: { steps: { orderBy: { order: 'asc' } } } });
    if (!r) throw new NotFoundException('Routine not found');
    const items = new Map((await this.db.activityItem.findMany({ where: { slug: { in: r.steps.map((s) => s.itemSlug) } } })).map((i) => [i.slug, i]));
    const anims = new Map((await this.db.poseAnimation.findMany({ where: { itemSlug: { in: r.steps.map((s) => s.itemSlug) } } })).map((a) => [a.itemSlug, a]));
    const plan = (s: (typeof r.steps)[number]) => s.reps ? { sets: s.sets ?? 1, perSet: Array(s.sets ?? 1).fill(s.reps), unit: 'reps', fromJourney: null } : s.durationSec ? { sets: s.sets ?? 1, perSet: Array(s.sets ?? 1).fill(s.durationSec), unit: 'sec', fromJourney: null } : null;
    const vids = await this.videos.bySlug(r.steps.map((s) => s.itemSlug));
    return {
      ...r, factor: 1, safety: { level: 'GREEN', reasons: [] }, swap: null, weightKg: null, level: 1, cycleLight: false, kid: true,
      reviewed: r.steps.every((s) => { const i = items.get(s.itemSlug); return !i || !!(i.kind === 'PRAYER' ? i.reviewedAt : i.reviewedById); }),
      steps: r.steps.map((s) => ({ ...s, item: items.get(s.itemSlug) ?? null, animation: anims.get(s.itemSlug) ?? null, video: vids.get(s.itemSlug) ?? null, plan: plan(s), restSec: s.restSec ?? 15 })),
    };
  }

  /** Phase 4 P0: "Start today's session" always opens the guided player (demo, reps, sets, rest, auto-next), never a bare timer. */
  @Feature('programs.player') @Get('fitness/today-session') async todaySession(@Uid() uid: string) {
    const ens = await this.db.programEnrollment.findMany({ where: { userId: uid, status: 'ACTIVE' }, orderBy: { startDate: 'desc' } });
    for (const e of ens) {
      const p = await this.db.program.findUnique({ where: { id: e.programId }, select: { category: true } });
      if (p?.category !== 'FITNESS') continue;
      const s = await this.enrollmentSession(uid, e.id);
      if (s.routine || s.rest) return { slug: s.routine, rest: s.rest, day: s.day, of: s.of, from: 'PROGRAM' };
    }
    const hp = await this.db.healthProfile.findUnique({ where: { userId: uid } });
    const ramadan = !!(await this.db.festival.findFirst({ where: { mode: 'RAMADAN', kind: 'SEASON', date: { lte: toDate(await this.p2.today(uid)) }, endDate: { gte: toDate(await this.p2.today(uid)) } } }));
    const slug = hp?.sick ? 'warmup-3' : ramadan ? 'ramadan-light' : hp?.sex === 'FEMALE' && (hp?.pregnancy && hp.pregnancy !== 'NO') ? 'women-low-impact' : 'full-body-7-beginner';
    return { slug, rest: false, from: 'DEFAULT' };
  }

  /** Which routine an enrolled Phase 2 program plays today (or a rest day). Uses the Ramadan variant during Ramadan. */
  @Feature('programs.player') @Get('enrollments/:id/session') async enrollmentSession(@Uid() uid: string, @Param('id') id: string) {
    const e = await this.db.programEnrollment.findFirst({ where: { id, userId: uid } });
    if (!e) throw new NotFoundException('Not found');
    const base = await this.db.program.findUniqueOrThrow({ where: { id: e.programId } });
    const today = await this.p2.today(uid);
    const day = Math.max(0, Math.round((toDate(today).getTime() - e.startDate.getTime()) / 86_400_000));
    let program = base;
    const ramadan = await this.db.festival.findFirst({ where: { mode: 'RAMADAN', kind: 'SEASON', date: { lte: toDate(today) }, endDate: { gte: toDate(today) } } });
    if (ramadan) program = (await this.db.program.findFirst({ where: { variantOf: program.id } })) ?? program;
    const schedule = (program.schedule ?? []) as (string | null)[];
    const own = ((e.answers ?? {}) as { routine?: string }).routine;
    if (own && !ramadan) {
      const rest = schedule.length > 0 && !schedule[day % schedule.length];
      return { day: day + 1, of: program.durationDays, routine: rest ? null : own, rest, ramadan: false, programId: program.id };
    }
    return { day: day + 1, of: program.durationDays, routine: schedule.length ? schedule[day % schedule.length] : null, rest: schedule.length > 0 && !schedule[day % schedule.length], ramadan: !!ramadan, programId: program.id };
  }

  // ---- Sessions (Part 4.4, 4.6) ---------------------------------------------------------------------------------------------
  @Feature('programs.player') @Post('sessions') async start(@Uid() uid: string, @Body() b: { routine: string; userTaskId?: string }) {
    need(b, 'routine');
    await this.ensureSingle(b.routine);
    const r = await this.db.guidedRoutine.findFirst({ where: { OR: [{ slug: b.routine }, { id: b.routine }] }, include: { steps: true } });
    if (!r) throw new NotFoundException('Routine not found');
    const today = await this.p2.today(uid);
    return this.db.activitySession.create({ data: { userId: uid, routineId: r.id, userTaskId: b.userTaskId ?? null, date: toDate(today), stepsTotal: r.steps.length } });
  }

  @Feature('programs.player') @Post('sessions/:id/finish') async finish(@Uid() uid: string, @Param('id') id: string, @Body() b: { stepsDone?: number; skipped?: string[]; feedback?: string; minutes?: number; log?: unknown[]; ratings?: Record<string, string> }) {
    const s = await this.db.activitySession.findFirst({ where: { id, userId: uid } });
    if (!s) throw new NotFoundException('Session not found');
    const r = await this.db.guidedRoutine.findUniqueOrThrow({ where: { id: s.routineId } });
    // K.3: finishing a routine in the player ticks its plan item.
    await tickSource(this.db, this.days, uid, `routine:${r.slug}`).catch(() => 0);
    const minutes = Math.max(1, Math.round(b.minutes ?? (Date.now() - s.startedAt.getTime()) / 60_000));
    const hp = await this.db.healthProfile.findUnique({ where: { userId: uid } });
    const met = r.type === 'EXERCISE' ? 5 : r.type === 'STRETCH' ? 2.5 : null;
    const feedback = ['TOO_EASY', 'JUST_RIGHT', 'TOO_HARD'].includes(b.feedback ?? '') ? b.feedback! : null;
    const done = Math.min(s.stepsTotal, Math.max(0, Number(b.stepsDone ?? s.stepsTotal)));
    await this.db.activitySession.update({ where: { id }, data: { endedAt: new Date(), stepsDone: done, skipped: b.skipped ?? [], feedback, minutes, log: (Array.isArray(b.log) ? b.log.slice(0, 200) : []) as any, caloriesEst: met && hp?.weightKg ? Math.round((met * 3.5 * hp.weightKg / 200) * minutes) : null } });
    let score = null;
    // A session counts for its task when at least half the steps were done.
    if (s.userTaskId && done * 2 >= s.stepsTotal) score = await this.days.log(uid, s.userTaskId, dstr(s.date), 'DONE');
    const count = await this.db.activitySession.count({ where: { userId: uid, endedAt: { not: null } } });
    const codes = SESSION_BADGES.filter(([n]) => count >= n).map(([, c]) => c);
    if (r.slug === 'wudu-learn') codes.push('WUDU_LEARNED');
    if (LEARN.includes(r.slug)) {
      const learned = await this.db.activitySession.findMany({ where: { userId: uid, endedAt: { not: null } }, select: { routineId: true }, distinct: ['routineId'] });
      const ids = new Set((await this.db.guidedRoutine.findMany({ where: { slug: { in: LEARN } }, select: { id: true } })).map((x) => x.id));
      if (learned.filter((x) => ids.has(x.routineId)).length >= 5) codes.push('PRAYER_LEARNED');
    }
    const earned = await this.p2.award(uid, codes);
    // Per-exercise ratings feed the progression journey: pain pauses that movement, two hard ratings step back (Part 10.2).
    const paused = b.ratings && typeof b.ratings === 'object' ? await this.journey.rateItems(uid, b.ratings) : [];
    return { ok: true, minutes, score, earned, paused, message: await this.p2.coach(uid, 'SESSION_END') };
  }

  @Feature('programs.player') @Get('sessions') async sessions(@Uid() uid: string, @Query('days') n = '30') {
    const today = await this.p2.today(uid);
    const rows = await this.db.activitySession.findMany({ where: { userId: uid, date: { gte: toDate(addDays(today, -Number(n))) }, endedAt: { not: null } }, orderBy: { startedAt: 'desc' }, take: 200 });
    const rs = new Map((await this.db.guidedRoutine.findMany({ where: { id: { in: rows.map((r) => r.routineId) } }, select: { id: true, slug: true, title: true, type: true } })).map((r) => [r.id, r]));
    return rows.map((r) => ({ ...r, date: dstr(r.date), routine: rs.get(r.routineId) }));
  }

  // ---- Fitness v2 (Part 13) ---------------------------------------------------------------------------------------------------
  @Feature('fitness.hub') @Get('fitness') async fitness(@Uid() uid: string) {
    const today = await this.p2.today(uid);
    const from = addDays(today, -13);
    const [steps, runs, gym, vitals, sessions] = await Promise.all([
      this.db.stepDay.findMany({ where: { userId: uid, date: { gte: toDate(from) } }, orderBy: { date: 'asc' } }),
      this.db.runSession.findMany({ where: { userId: uid }, orderBy: { startedAt: 'desc' }, take: 10 }),
      this.db.gymLog.findMany({ where: { userId: uid }, orderBy: { date: 'desc' }, take: 20 }),
      this.db.vitalLog.findMany({ where: { userId: uid }, orderBy: { date: 'desc' }, take: 30 }),
      this.db.activitySession.count({ where: { userId: uid, endedAt: { not: null }, date: { gte: toDate(addDays(today, -6)) } } }),
    ]);
    const ex = new Map((await this.db.gymExercise.findMany({ where: { id: { in: gym.map((g) => g.exerciseId) } } })).map((e) => [e.id, e]));
    return {
      today: steps.find((s) => dstr(s.date) === today) ?? { steps: 0, goal: 6000 }, steps: steps.map((s) => ({ ...s, date: dstr(s.date) })), sessionsWeek: sessions,
      runs: runs.map((r) => ({ ...r, date: dstr(r.date) })), gym: gym.map((g) => ({ ...g, date: dstr(g.date), exercise: ex.get(g.exerciseId) })), vitals: vitals.map((v) => ({ ...v, date: dstr(v.date) })),
    };
  }

  /** Steps come from the phone's pedometer (or typed in). The highest number of the day wins. */
  @Feature('fitness.steps') @Post('steps') async steps(@Uid() uid: string, @Body() b: { date?: string; steps: number; source?: string; goal?: number }) {
    const date = b.date ?? (await this.p2.today(uid));
    const steps = Math.max(0, Math.min(100_000, Math.round(Number(b.steps))));
    const key = { userId_date: { userId: uid, date: toDate(date) } };
    const old = await this.db.stepDay.findUnique({ where: key });
    const row = await this.db.stepDay.upsert({ where: key, create: { userId: uid, date: toDate(date), steps, distanceM: Math.round(steps * 0.75), source: b.source ?? 'MANUAL', goal: b.goal ?? 6000 }, update: { steps: Math.max(old?.steps ?? 0, steps), ...(steps > (old?.steps ?? 0) && b.source ? { source: b.source } : {}), distanceM: Math.round(Math.max(old?.steps ?? 0, steps) * 0.75), ...(b.goal ? { goal: b.goal } : {}) } });
    const earned = row.steps >= 10_000 ? await this.p2.award(uid, ['STEPS_10K']) : [];
    return { ...row, date, earned };
  }

  /** A tracked walk or run. Distance comes from GPS (outdoor) or steps x stride (indoor); there is no manual distance.
   *  A session of 10+ minutes ticks today's walk/run task by itself. */
  @Feature('fitness.run') @Post('runs') async run(@Uid() uid: string, @Body() b: { durationSec: number; distanceM: number; route?: unknown; splits?: number[]; planCode?: string; date?: string; mode?: 'OUTDOOR' | 'INDOOR'; steps?: number }) {
    need(b, 'durationSec', 'distanceM');
    const hp = await this.db.healthProfile.findUnique({ where: { userId: uid } });
    const km = Math.max(0, b.distanceM) / 1000;
    const today = await this.p2.today(uid);
    const date = b.date ?? today;
    const row = await this.db.runSession.create({ data: { userId: uid, date: toDate(date), durationSec: Math.round(b.durationSec), distanceM: Math.round(Math.max(0, b.distanceM)), avgPaceSec: km > 0 ? Math.round(b.durationSec / km) : 0, route: (b.mode === 'INDOOR' ? undefined : b.route ?? undefined) as any, splits: b.splits ?? [], planCode: b.planCode ?? (b.mode === 'INDOOR' ? 'INDOOR' : null), caloriesEst: hp?.weightKg ? Math.round(km * hp.weightKg) : null } });
    const earned = km >= 5 ? await this.p2.award(uid, ['RUN_5K']) : [];
    let completed: string | null = null;
    if (b.durationSec >= 600 && date === today) {
      const tasks = await this.days.tasks(uid, date);
      const t = tasks.find((x: any) => x.status === 'PENDING' && x.category === 'FITNESS' && /walk|run|jog|হাঁট|দৌড়/i.test(`${x.templateId ?? ''} ${x.title?.en ?? ''} ${x.title?.bn ?? ''}`));
      if (t) { await this.days.log(uid, t.id, date, 'DONE'); completed = t.id; }
    }
    return { ...row, earned, completed };
  }

  @Feature('fitness.gym') @Get('gym/exercises') gymExercises() { return this.db.gymExercise.findMany({ orderBy: [{ muscleGroup: 'asc' }, { slug: 'asc' }] }); }
  /** Sets are {reps, kg}. Estimated one-rep max uses the Epley formula; a new best earns the PR badge. */
  @Feature('fitness.gym') @Post('gym/logs') async gym(@Uid() uid: string, @Body() b: { exerciseId: string; sets: { reps: number; kg: number }[]; date?: string; note?: string }) {
    need(b, 'exerciseId', 'sets');
    if (!Array.isArray(b.sets) || !b.sets.length) throw new BadRequestException('Add at least one set');
    const oneRm = Math.max(...b.sets.map((s) => Number(s.kg) * (1 + Number(s.reps) / 30)));
    const best = await this.db.gymLog.findFirst({ where: { userId: uid, exerciseId: b.exerciseId }, orderBy: { oneRm: 'desc' } });
    const row = await this.db.gymLog.create({ data: { userId: uid, exerciseId: b.exerciseId, date: toDate(b.date ?? (await this.p2.today(uid))), sets: b.sets, oneRm: Math.round(oneRm * 10) / 10, note: b.note ?? '' } });
    const pr = !!best && oneRm > (best.oneRm ?? 0);
    return { ...row, pr, earned: pr ? await this.p2.award(uid, ['GYM_PR']) : [] };
  }
  @Feature('fitness.gym') @Get('gym/logs') async gymLogs(@Uid() uid: string, @Query('exerciseId') exerciseId?: string) {
    const rows = await this.db.gymLog.findMany({ where: { userId: uid, ...(exerciseId ? { exerciseId } : {}) }, orderBy: { date: 'desc' }, take: 100 });
    return rows.map((r) => ({ ...r, date: dstr(r.date) }));
  }

  // ---- Milestones (Part 5) ----------------------------------------------------------------------------------------------------
  /** Recomputes the 28-day baseline, then proposes the next reachable step for each active rule. */
  @Feature('social.badges') @Get('milestones') async milestones(@Uid() uid: string) {
    const today = await this.p2.today(uid);
    const from = addDays(today, -27);
    const [sums, steps, sessions, hp, user] = await Promise.all([
      this.db.daySummary.findMany({ where: { userId: uid, date: { gte: toDate(from) } } }), this.db.stepDay.findMany({ where: { userId: uid, date: { gte: toDate(from) } } }),
      this.db.activitySession.count({ where: { userId: uid, endedAt: { not: null }, date: { gte: toDate(from) } } }), this.db.healthProfile.findUnique({ where: { userId: uid } }),
      this.db.user.findUniqueOrThrow({ where: { id: uid } }),
    ]);
    const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
    const base = { avgScore: Math.round(avg(sums.map((s) => s.score))), stepsPerDay: steps.length ? Math.round(avg(steps.map((s) => s.steps))) : null, sessionsPerWeek: Math.round((sessions / 4) * 10) / 10, weightKg: hp?.weightKg ?? null };
    await this.db.userBaseline.upsert({ where: { userId: uid }, create: { userId: uid, ...base }, update: { ...base, computedAt: new Date() } });
    const rules = await this.db.milestoneRule.findMany({ where: { isActive: true }, orderBy: { sortOrder: 'asc' } });
    const style = user.coachStyle;
    const out = [];
    for (const r of rules) {
      const f = r.formula as any; const copy = (r.copy as any)?.[style] ?? (r.copy as any)?.GENTLE;
      let m: { key: string; target: any; progress: number; vars: Record<string, string | number> } | null = null;
      if (r.code === 'CONSISTENCY_LADDER') {
        const good = await this.db.daySummary.count({ where: { userId: uid, score: { gte: f.minScore } } });
        const next = (f.ladder as number[]).find((n) => n > good) ?? null;
        if (next) m = { key: `good-${next}`, target: { days: next }, progress: good / next, vars: { n: next } };
      } else if (r.code === 'STEPS_VOLUME' && base.stepsPerDay && base.stepsPerDay >= f.minBaseline) {
        const target = Math.round((base.stepsPerDay * (1 + f.increasePct / 100)) / 100) * 100;
        const hit = steps.filter((s) => s.steps >= target).length;
        m = { key: `steps-${target}`, target: { steps: target, days: f.days }, progress: Math.min(1, hit / f.days), vars: { base: base.stepsPerDay, target } };
      } else if (r.code === 'PROGRAM_FINISH') {
        const en = await this.db.programEnrollment.findFirst({ where: { userId: uid, status: 'ACTIVE' } });
        const e = en ? { ...en, program: await this.db.program.findUniqueOrThrow({ where: { id: en.programId } }) } : null;
        if (e) { const day = Math.min(e.program.durationDays, Math.round((toDate(today).getTime() - e.startDate.getTime()) / 86_400_000) + 1); m = { key: `program-${e.id}`, target: { programId: e.programId }, progress: day / e.program.durationDays, vars: { day, of: e.program.durationDays, left: e.program.durationDays - day } }; }
      } else if (r.code === 'PRAYERS_LEARNED') {
        const ids = (await this.db.guidedRoutine.findMany({ where: { slug: { in: LEARN } }, select: { id: true } })).map((x) => x.id);
        const done = (await this.db.activitySession.findMany({ where: { userId: uid, routineId: { in: ids }, endedAt: { not: null } }, distinct: ['routineId'] })).length;
        if (done < 5) m = { key: 'prayers', target: { routines: 5 }, progress: done / 5, vars: {} };
      } else if (r.code === 'WEIGHT_STEP' && hp?.goal === 'LOSS' && !hp.edFlag && hp.ageBand !== 'UNDER_18' && hp.weightKg) {
        const first = await this.db.vitalLog.findFirst({ where: { userId: uid, kind: 'WEIGHT' }, orderBy: { date: 'asc' } });
        const lost = first ? first.value - hp.weightKg : 0;
        // 5.4: never faster than 0.5 kg a week. The step's earliest date follows from that cap, and a faster loss gets a slow-down note.
        const weeks = first ? Math.max(1, (toDate(today).getTime() - first.date.getTime()) / (7 * 86_400_000)) : 1;
        const kg = Math.min(Number(f.kg ?? 2), 2);
        m = { key: `weight-${first?.id ?? 'none'}`, target: { kg, maxPerWeek: 0.5, minWeeks: Math.ceil(kg / 0.5) }, progress: Math.max(0, Math.min(1, lost / kg)), vars: { weeks: Math.ceil(kg / 0.5), tooFast: lost / weeks > 0.5 ? 1 : 0 } };
      } else if (r.code === 'PLANK_60') m = { key: 'plank-60', target: { sec: 60 }, progress: 0, vars: {} };
      else if (r.code === 'NO_SPEND_3') {
        const month = today.slice(0, 8) + '01';
        const spent = new Set((await this.db.transaction.findMany({ where: { userId: uid, type: 'EXPENSE', date: { gte: toDate(month) } }, select: { date: true } })).map((t) => dstr(t.date)));
        let free = 0; for (let d = month; d < today; d = addDays(d, 1)) if (!spent.has(d)) free++;
        m = { key: `nospend-${month}`, target: { days: 3 }, progress: Math.min(1, free / 3), vars: {} };
      }
      if (!m) continue;
      const status = m.progress >= 1 ? 'REACHED' : 'NEXT';
      const row = await this.db.userMilestone.upsert({ where: { userId_ruleCode_key: { userId: uid, ruleCode: r.code, key: m.key } }, create: { userId: uid, ruleCode: r.code, key: m.key, target: m.target, reason: { base }, progress: m.progress, status, reachedAt: status === 'REACHED' ? new Date() : null }, update: { progress: m.progress, status, ...(status === 'REACHED' ? { reachedAt: new Date() } : {}) } });
      out.push({ ...row, title: r.title, icon: r.icon, type: r.type, copy: fill(copy, m.vars) });
    }
    // 5.5: the path also shows steps already reached, oldest first, so people see how far they came.
    const seen = new Set(out.map((m: any) => m.id));
    const ruleMap = new Map((await this.db.milestoneRule.findMany()).map((r: any) => [r.code, r]));
    const reached = (await this.db.userMilestone.findMany({ where: { userId: uid, status: 'REACHED' }, orderBy: { reachedAt: 'asc' }, take: 30 }))
      .filter((m) => !seen.has(m.id) && ruleMap.has(m.ruleCode) && !(m.ruleCode === 'WEIGHT_STEP' && (hp?.edFlag || hp?.ageBand === 'UNDER_18')))
      .map((m) => ({ ...m, title: (ruleMap.get(m.ruleCode) as any).title, icon: (ruleMap.get(m.ruleCode) as any).icon, type: (ruleMap.get(m.ruleCode) as any).type }));
    return { baseline: base, milestones: out, reached };
  }
}

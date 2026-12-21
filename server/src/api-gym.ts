import { BadRequestException, Body, Controller, Get, NotFoundException, Param, Post, Put, Query } from '@nestjs/common';
import { DOW, L, Uid, dow, dstr, toDate } from './common';
import { DayService } from './days';
import { Db } from './db';
import { Feature } from './features';
import { P2 } from './p2';
import { EQUIPMENT, GymEx, GymSetup, Past, PlanDay, SessionItem, buildProgram, nextNumbers, sessionSummary, swapFor } from './gym-plan';

const EXP = ['NEW', 'MID', 'EXPERT'], GOAL = ['LOSS', 'MUSCLE', 'STRENGTH', 'FITNESS'], PLACE = ['HOME', 'GYM', 'BOTH'];
/** Default gym weekdays when the person picks only a number: spread across the week (0 = Sunday). */
const SPREAD: Record<number, number[]> = { 2: [0, 3], 3: [6, 1, 3], 4: [6, 0, 2, 3], 5: [6, 0, 1, 3, 4], 6: [6, 0, 1, 2, 3, 4] };
const STOP: L = { en: 'Stop if you feel pain, chest tightness, dizziness or breathlessness.', bn: 'ব্যথা, বুকে চাপ, মাথা ঘোরা বা শ্বাসকষ্ট হলে থেমে যান।' };

/** M48 (Master Part F.3b): the gym program and the set-by-set session. People who chose "home only" get nothing from here. */
@Controller('gym')
export class GymController {
  constructor(private db: Db, private days: DayService, private p2: P2) {}

  private catalog() { return this.db.gymExercise.findMany() as unknown as Promise<(GymEx & { id: string; cues: unknown; mediaKey: string | null })[]>; }
  private async setup(uid: string, row: { days: number; experience: string; goal: string; equipment: string[] }): Promise<GymSetup> {
    const p = await this.p2.person(uid);
    if (p.pregnant) p.conditions.add('PREGNANCY');
    return { days: row.days, experience: row.experience as GymSetup['experience'], goal: row.goal as GymSetup['goal'], equipment: row.equipment, conditions: p.conditions, sex: p.sex, age: p.age };
  }
  private view(row: any, catalog: GymEx[]) {
    const name = new Map(catalog.map((e) => [e.slug, e]));
    return { ...row, plan: ((row.plan ?? []) as PlanDay[]).map((d) => ({ ...d, items: d.items.map((i) => ({ ...i, name: name.get(i.slug)?.name ?? { en: i.slug, bn: i.slug }, muscle: name.get(i.slug)?.muscleGroup ?? '' })) })) };
  }

  @Feature('fitness.gymPlan') @Get('program') async program(@Uid() uid: string) {
    const [row, catalog] = await Promise.all([this.db.gymProgram.findUnique({ where: { userId: uid } }), this.catalog()]);
    return { program: row ? this.view(row, catalog) : null, gym: !!row && row.place !== 'HOME', equipment: EQUIPMENT.map(({ key, label }) => ({ key, label })), stop: STOP };
  }

  /** Setup (onboarding or Plan, Fitness). Saving builds the program and puts each gym day into the daily plan. */
  @Feature('fitness.gymPlan') @Put('program') async save(@Uid() uid: string, @Body() b: Record<string, any>) {
    const cur = await this.db.gymProgram.findUnique({ where: { userId: uid } });
    const place = PLACE.includes(b?.place) ? b.place : cur?.place ?? 'GYM';
    const days = Math.max(2, Math.min(6, Math.round(Number(b?.days ?? cur?.days ?? 3))));
    const weekdays = (Array.isArray(b?.weekdays) && b.weekdays.length ? [...new Set(b.weekdays.map(Number).filter((n: number) => n >= 0 && n <= 6))] as number[] : cur?.weekdays?.length === days ? cur.weekdays : SPREAD[days]).slice(0, 6);
    const data = {
      place, days: weekdays.length >= 2 ? weekdays.length : days, weekdays, time: /^\d{2}:\d{2}$/.test(b?.time ?? '') ? b.time : cur?.time ?? '18:30',
      travelMin: Math.max(0, Math.min(120, Math.round(Number(b?.travelMin ?? cur?.travelMin ?? 30)))), experience: EXP.includes(b?.experience) ? b.experience : cur?.experience ?? 'NEW',
      goal: GOAL.includes(b?.goal) ? b.goal : cur?.goal ?? 'FITNESS', equipment: Array.isArray(b?.equipment) ? b.equipment.filter((k: string) => EQUIPMENT.some((q) => q.key === k)) : cur?.equipment ?? [],
    };
    const catalog = await this.catalog();
    const built = place === 'HOME' ? { split: 'FULL', days: [] as PlanDay[], needsClearance: false } : buildProgram(catalog, await this.setup(uid, data));
    if (place !== 'HOME' && built.days.every((d) => d.items.length < 3)) throw new BadRequestException('Pick the equipment your gym has, so I can build the program');
    const row = await this.db.gymProgram.upsert({ where: { userId: uid }, create: { userId: uid, ...data, split: built.split, plan: built.days as object[] }, update: { ...data, split: built.split, plan: built.days as object[] } });
    // The daily plan: one item per gym weekday ("জিম, পুশ ডে, 6:30 PM, 70 মিনিট"); home-only removes them.
    await this.db.userTask.updateMany({ where: { userId: uid, source: 'gym' }, data: { active: false } });
    if (place !== 'HOME') for (const [i, wd] of data.weekdays.entries()) {
      const d = built.days[i % built.days.length];
      const title = { en: `Gym: ${d.title.en}, ${d.minutes} min`, bn: `জিম: ${d.title.bn}, ${String(d.minutes).replace(/\d/g, (c) => '০১২৩৪৫৬৭৮৯'[Number(c)])} মিনিট` };
      const where = { userId: uid, source: 'gym', catalogId: `gym:${wd}` };
      const task = { title, category: 'FITNESS' as const, timeOfDay: 'ANY' as const, anchor: 'CLOCK', time: data.time, weight: 6, icon: 'dumbbell', rrule: `FREQ=WEEKLY;BYDAY=${DOW[wd]}`, link: '/gym/session', active: true, remind: true };
      const old = await this.db.userTask.findFirst({ where });
      if (old) await this.db.userTask.update({ where: { id: old.id }, data: task }); else await this.db.userTask.create({ data: { ...where, ...task } });
    }
    return { program: this.view(row, catalog), gym: place !== 'HOME', needsClearance: built.needsClearance, stop: STOP };
  }

  private async history(uid: string, slugs: string[], before: Date) {
    const past = await this.db.gymSession.findMany({ where: { userId: uid, status: 'DONE', date: { lt: before } }, orderBy: { date: 'desc' }, take: 12 });
    const out = new Map<string, Past[]>();
    for (const s of past) for (const i of (s.items as unknown as SessionItem[])) if (slugs.includes(i.slug) && !i.skipped && i.sets.some((x) => x.done)) out.set(i.slug, [...(out.get(i.slug) ?? []), { sets: i.sets, targetReps: i.targetReps }].slice(0, 2));
    return out;
  }
  private async build(uid: string, day: PlanDay, date: string, catalog: GymEx[]) {
    const hist = await this.history(uid, day.items.map((i) => i.slug), toDate(date));
    const items: SessionItem[] = day.items.map((p) => {
      const e = catalog.find((x) => x.slug === p.slug)!;
      const n = nextNumbers(p, e.equipment, hist.get(p.slug) ?? []);
      return { slug: p.slug, name: e.name, muscle: e.muscleGroup, equipment: e.equipment, unit: p.unit, targetReps: n.reps, restSec: p.restSec, note: n.note, findWeight: n.findWeight, sets: Array.from({ length: p.sets }, () => ({ reps: n.reps, kg: n.kg, done: false })) };
    });
    return this.db.gymSession.create({ data: { userId: uid, date: toDate(date), dayKey: day.key, title: day.title, items: items as unknown as object[] } });
  }
  private async out(s: any, catalog: (GymEx & { cues: unknown; mediaKey: string | null })[]) {
    const items = (s.items as SessionItem[]).map((i) => { const e = catalog.find((x) => x.slug === i.slug); return { ...i, cues: e?.cues ?? [], mediaKey: e?.mediaKey ?? null }; });
    const total = items.reduce((m, i) => m + i.sets.length, 0), done = items.reduce((m, i) => m + (i.skipped ? 0 : i.sets.filter((x) => x.done).length), 0);
    return {
      id: s.id, date: dstr(s.date), dayKey: s.dayKey, title: s.title, status: s.status, startedAt: s.startedAt, finishedAt: s.finishedAt, summary: s.summary, items, progress: { done, total }, stop: STOP,
      warmup: { en: '5 to 10 minutes: easy walk or cycle, then arm circles and leg swings.', bn: '৫-১০ মিনিট: হালকা হাঁটা বা সাইকেল, তারপর হাত ঘোরানো ও পা দোলানো।' },
      cooldown: { en: 'Finish with 5 minutes of slow stretching.', bn: 'শেষে ৫ মিনিট ধীরে স্ট্রেচিং।' },
    };
  }

  /** Today's session. A gym day opens (or continues) its session; on another day the person may start any day of the program. */
  @Feature('fitness.gymPlan') @Get('session') async session(@Uid() uid: string, @Query('start') start?: string) {
    const prog = await this.db.gymProgram.findUnique({ where: { userId: uid } });
    if (!prog || prog.place === 'HOME') return { gym: false };
    const today = await this.p2.today(uid);
    const catalog = await this.catalog();
    const plan = prog.plan as unknown as PlanDay[];
    let s = await this.db.gymSession.findUnique({ where: { userId_date: { userId: uid, date: toDate(today) } } });
    if (!s) {
      const idx = prog.weekdays.indexOf(dow(today));
      const day = start ? plan.find((d) => d.key === start) : idx >= 0 ? plan[idx % plan.length] : null;
      if (!day) return { gym: true, restDay: true, days: plan.map((d) => ({ key: d.key, title: d.title, minutes: d.minutes })), time: prog.time };
      s = await this.build(uid, day, today, catalog);
    }
    return { gym: true, restDay: false, session: await this.out(s, catalog) };
  }

  private async open(uid: string, id: string) {
    const s = await this.db.gymSession.findFirst({ where: { id, userId: uid } });
    if (!s) throw new NotFoundException('Session not found');
    return { s, items: s.items as unknown as SessionItem[] };
  }
  private async put(id: string, items: SessionItem[]) { return this.db.gymSession.update({ where: { id }, data: { items: items as unknown as object[] } }); }

  /** One tick box per set. Works offline: the app queues these and sends them when the connection returns. */
  @Feature('fitness.gymPlan') @Post('session/:id/set') async set(@Uid() uid: string, @Param('id') id: string, @Body() b: { slug: string; index: number; reps?: number; kg?: number; done?: boolean }) {
    const { items } = await this.open(uid, id);
    const it = items.find((i) => i.slug === b?.slug);
    const row = it?.sets[Number(b?.index)];
    if (!it || !row) throw new BadRequestException('Set not found');
    if (b.reps != null) row.reps = Math.max(0, Math.min(999, Math.round(Number(b.reps))));
    if (b.kg != null) row.kg = Math.max(0, Math.min(500, Math.round(Number(b.kg) * 2) / 2));
    if (b.done != null) row.done = !!b.done;
    // A weight typed on the first set carries to the sets not done yet.
    if (b.kg != null && Number(b.index) === 0) for (const x of it.sets.slice(1)) if (!x.done) x.kg = row.kg;
    it.skipped = false;
    // The clock runs from the first set, not from when the page was opened hours earlier.
    if (b.done && items.reduce((n, i) => n + i.sets.filter((x) => x.done).length, 0) === 1) await this.db.gymSession.update({ where: { id }, data: { startedAt: new Date() } });
    return this.out(await this.put(id, items), await this.catalog());
  }

  /** Machine busy: another move for the same muscles with the equipment this gym has. */
  @Feature('fitness.gymPlan') @Post('session/:id/swap') async swap(@Uid() uid: string, @Param('id') id: string, @Body() b: { slug: string }) {
    const { s, items } = await this.open(uid, id);
    const prog = await this.db.gymProgram.findUniqueOrThrow({ where: { userId: uid } });
    const catalog = await this.catalog();
    const at = items.findIndex((i) => i.slug === b?.slug);
    const alt = at < 0 ? null : swapFor(b.slug, catalog, await this.setup(uid, prog), items.map((i) => i.slug));
    if (!alt) throw new BadRequestException('No other exercise fits this gym for these muscles');
    const old = items[at];
    const n = nextNumbers({ slug: alt.slug, sets: old.sets.length, reps: old.targetReps, restSec: old.restSec, unit: 'REPS' }, alt.equipment, (await this.history(uid, [alt.slug], s.date)).get(alt.slug) ?? []);
    items[at] = { slug: alt.slug, name: alt.name, muscle: alt.muscleGroup, equipment: alt.equipment, unit: 'REPS', targetReps: n.reps, restSec: old.restSec, note: n.note, findWeight: n.findWeight, sets: old.sets.map(() => ({ reps: n.reps, kg: n.kg, done: false })) };
    return this.out(await this.put(id, items), catalog);
  }

  @Feature('fitness.gymPlan') @Post('session/:id/skip') async skip(@Uid() uid: string, @Param('id') id: string, @Body() b: { slug: string; reason?: string }) {
    const { items } = await this.open(uid, id);
    const it = items.find((i) => i.slug === b?.slug);
    if (!it) throw new BadRequestException('Exercise not found');
    it.skipped = true; it.reason = String(b?.reason ?? '').slice(0, 80);
    return this.out(await this.put(id, items), await this.catalog());
  }

  /** Finish: time, sets, total weight lifted and new bests; the plan item ticks and the score adds a share equal to the sets done. */
  @Feature('fitness.gymPlan') @Post('session/:id/finish') async finish(@Uid() uid: string, @Param('id') id: string, @Body() b: { stopped?: string }) {
    const { s, items } = await this.open(uid, id);
    const catalog = await this.catalog();
    const idOf = new Map(catalog.map((e) => [e.slug, e.id]));
    const bestRows = await this.db.gymLog.groupBy({ by: ['exerciseId'], where: { userId: uid, exerciseId: { in: items.map((i) => idOf.get(i.slug)!).filter(Boolean) } }, _max: { oneRm: true } });
    const bests: Record<string, number> = {};
    for (const r of bestRows) { const slug = catalog.find((e) => e.id === r.exerciseId)?.slug; if (slug) bests[slug] = r._max.oneRm ?? 0; }
    const minutes = Math.max(1, Math.round((Date.now() - s.startedAt.getTime()) / 60000));
    const sum = sessionSummary(items, Math.min(minutes, 240), bests);
    if (s.status !== 'DONE') for (const i of items) {
      const done = i.skipped || i.unit !== 'REPS' ? [] : i.sets.filter((x) => x.done);
      if (done.length && idOf.get(i.slug)) await this.db.gymLog.create({ data: { userId: uid, exerciseId: idOf.get(i.slug)!, date: s.date, sets: done.map(({ reps, kg }) => ({ reps, kg })), oneRm: Math.round(Math.max(...done.map((x) => x.kg * (1 + x.reps / 30))) * 10) / 10 } });
    }
    const lang = (await this.days.ctx(uid)).user.locale === 'en' ? 'en' : 'bn';
    const line: L = b?.stopped ? { en: 'You were right to stop. Rest, and see a doctor if it does not ease.', bn: 'থেমে ঠিক করেছেন। বিশ্রাম নিন; না কমলে ডাক্তার দেখান।' }
      : sum.share >= 1 ? { en: 'Every set done. That is how strength is built.', bn: 'সব সেট শেষ। এভাবেই শক্তি তৈরি হয়।' } : sum.share >= 0.5 ? { en: 'Good work today. Showing up counts.', bn: 'আজ ভালো হয়েছে। নিয়মিত আসাটাই আসল।' } : { en: 'A short day still counts. See you next time.', bn: 'অল্প হলেও হয়েছে। পরের দিন আবার।' };
    const row = await this.db.gymSession.update({ where: { id }, data: { status: 'DONE', finishedAt: new Date(), summary: { ...sum, line, stopped: b?.stopped ?? null } as object } });
    // Tick the plan item of that weekday; its points are scaled by the share of sets done.
    const task = await this.db.userTask.findFirst({ where: { userId: uid, source: 'gym', active: true, catalogId: `gym:${dow(dstr(s.date))}` } });
    let score: unknown = null;
    if (task && sum.sets > 0) {
      score = await this.days.log(uid, task.id, dstr(s.date), 'DONE');
      if (sum.share < 1) { await this.db.taskLog.updateMany({ where: { userTaskId: task.id, date: s.date }, data: { points: Math.max(1, Math.round(task.weight * sum.share)) } }); await this.days.recompute(uid, dstr(s.date)); }
    }
    void lang;
    return { ...(await this.out(row, catalog)), score, names: Object.fromEntries(sum.bests.map((slug) => [slug, catalog.find((e) => e.slug === slug)?.name])) };
  }
}

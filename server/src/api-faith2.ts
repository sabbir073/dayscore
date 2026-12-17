import { Body, Controller, Delete, Get, NotFoundException, Param, Post, Query } from '@nestjs/common';
import { Uid, addDays, dstr, toDate } from './common';
import { Feature } from './features';
import { DayService } from './days';
import { Db } from './db';
import { P2 } from './p2';
import { anchorsOf, place, timeOfDay } from './anchors';
import { PlanUnits, planFinished, plansFor, portionFor } from './reading-plans';

@Controller()
export class FaithController2 {
  constructor(private db: Db, private days: DayService, private p2: P2) {}

  // Quran reader, bookmarks, hifz and admin moved to api-quran.ts (M29).

  @Feature('faith.quran.plans') @Get('reading-plans') async plans(@Uid() uid: string) {
    const { profile, today } = await this.days.ctx(uid);
    const [plans, mine] = await Promise.all([this.db.readingPlan.findMany({ orderBy: { sortOrder: 'asc' } }), this.db.userReadingPlan.findMany({ where: { userId: uid } })]);
    const by = new Map(mine.map((m) => [m.planId, m]));
    // Only the person's own faith is listed (a plan they started earlier stays).
    return plansFor(plans, profile.religionCode, mine.filter((m) => m.active).map((m) => m.planId)).map((p) => {
      const m = by.get(p.id) ?? null;
      return { ...p, units: { ...(p.units as object), list: undefined }, mine: m, forYou: p.religionCode === profile.religionCode,
        portion: m ? portionFor(p.units as PlanUnits, m.dayIndex) : portionFor(p.units as PlanUnits, 0),
        readToday: !!m?.lastAt && dstr(m.lastAt) === today, finished: !!m && planFinished(p.days, m.dayIndex) };
    });
  }
  /** The plan's daily task on Home: "today's reading", placed after dinner. Tapping it opens the plan. */
  private async planTask(uid: string, plan: { id: string; title: unknown }, on: boolean) {
    const catalogId = `readplan:${plan.id}`;
    const old = await this.db.userTask.findFirst({ where: { userId: uid, catalogId } });
    if (!on) { if (old) await this.db.userTask.update({ where: { id: old.id }, data: { active: false } }); return null; }
    const { profile, today } = await this.days.ctx(uid);
    const time = place('DINNER', 30, anchorsOf(profile));
    const data = { title: plan.title as any, category: 'FAITH' as const, anchor: 'DINNER', offsetMin: 30, time, timeOfDay: timeOfDay(time), weight: 3, icon: 'book-open', rrule: 'FREQ=DAILY', link: '/reading-plans', active: true };
    if (old) return this.db.userTask.update({ where: { id: old.id }, data: data as any });
    return this.db.userTask.create({ data: { userId: uid, source: 'readplan', catalogId, startDate: toDate(today), ...data } as any });
  }
  @Feature('faith.quran.plans') @Post('reading-plans/:id/start') async startPlan(@Uid() uid: string, @Param('id') id: string) {
    const plan = await this.db.readingPlan.findUnique({ where: { id } });
    if (!plan) throw new NotFoundException('Plan not found');
    const { profile } = await this.days.ctx(uid);
    if (plan.religionCode !== profile.religionCode) throw new NotFoundException('Plan not found');
    const old = await this.db.userReadingPlan.findUnique({ where: { userId_planId: { userId: uid, planId: id } } });
    // Starting again after finishing begins from day one.
    const row = await this.db.userReadingPlan.upsert({ where: { userId_planId: { userId: uid, planId: id } }, create: { userId: uid, planId: id }, update: { active: true, ...(old && planFinished(plan.days, old.dayIndex) ? { dayIndex: 0, lastAt: null, startedAt: new Date() } : {}) } });
    await this.planTask(uid, plan, true);
    return row;
  }
  /** Marks today's portion read. Seven days read earns a badge. The last day closes the plan and its daily task. */
  @Feature('faith.quran.plans') @Post('reading-plans/:id/read') async read(@Uid() uid: string, @Param('id') id: string) {
    const p = await this.db.userReadingPlan.findUnique({ where: { userId_planId: { userId: uid, planId: id } } });
    if (!p) throw new NotFoundException('Start the plan first');
    const plan = await this.db.readingPlan.findUnique({ where: { id } });
    const today = await this.p2.today(uid);
    if ((p.lastAt && dstr(p.lastAt) === today) || !plan || planFinished(plan.days, p.dayIndex)) return p;
    const row = await this.db.userReadingPlan.update({ where: { id: p.id }, data: { dayIndex: { increment: 1 }, lastAt: toDate(today) } });
    const task = await this.db.userTask.findFirst({ where: { userId: uid, catalogId: `readplan:${id}`, active: true } });
    if (task) await this.days.log(uid, task.id, today, 'DONE').catch(() => undefined);
    const finished = planFinished(plan.days, row.dayIndex);
    if (finished) { await this.db.userReadingPlan.update({ where: { id: p.id }, data: { active: false } }); await this.planTask(uid, plan, false); }
    const earned = row.dayIndex >= 7 ? await this.p2.award(uid, ['QURAN_PLAN_7']) : [];
    return { ...row, earned, finished, next: finished ? null : portionFor(plan.units as PlanUnits, row.dayIndex) };
  }
  @Feature('faith.quran.plans') @Delete('reading-plans/:id') async stopPlan(@Uid() uid: string, @Param('id') id: string) {
    await this.db.userReadingPlan.updateMany({ where: { userId: uid, planId: id }, data: { active: false } });
    await this.planTask(uid, { id, title: {} }, false);
    return { ok: true };
  }

  @Feature('faith.duas') @Get('duas') duas(@Query('situation') situation?: string, @Query('religion') religion = 'ISLAM') {
    return this.db.dua.findMany({ where: { religionCode: religion, status: 'PUBLISHED', ...(situation ? { situation } : {}) }, orderBy: { sortOrder: 'asc' } });
  }

  @Feature('faith.hijri') @Get('festivals') async festivals(@Uid() uid: string, @Query('all') all?: string) {
    const { profile, today } = await this.days.ctx(uid);
    const rows = await this.db.festival.findMany({
      where: { OR: [{ endDate: { gte: toDate(today) } }, { date: { gte: toDate(addDays(today, -1)) } }], ...(all ? {} : { AND: [{ OR: [{ religionCode: null }, { religionCode: profile.religionCode ?? 'ISLAM' }] }] }) },
      orderBy: { date: 'asc' }, take: 30,
    });
    return rows.map((f) => ({ ...f, date: dstr(f.date), endDate: f.endDate ? dstr(f.endDate) : null, inDays: Math.round((f.date.getTime() - toDate(today).getTime()) / 86_400_000) }));
  }

  /** Ramadan mode: on during the Ramadan season (dates from the festival calendar), lighter routines and suhoor/iftar tasks. */
  @Feature('faith.ramadan') @Get('ramadan') async ramadan(@Uid() uid: string) {
    const today = await this.p2.today(uid);
    const f = await this.db.festival.findFirst({ where: { mode: 'RAMADAN', kind: 'SEASON', endDate: { gte: toDate(today) } }, orderBy: { date: 'asc' } });
    if (!f) return { active: false };
    const day = Math.round((toDate(today).getTime() - f.date.getTime()) / 86_400_000) + 1;
    return { active: day >= 1, day: Math.max(0, day), of: Math.round((f.endDate!.getTime() - f.date.getTime()) / 86_400_000) + 1, startsIn: day < 1 ? 1 - day : 0, start: dstr(f.date), end: dstr(f.endDate!), message: day >= 1 ? await this.p2.coach(uid, 'RAMADAN') : null };
  }

  /** Dhikr counter totals (kept per person for the badge). */
  @Feature('faith.adhkar') @Post('dhikr') async dhikr(@Uid() uid: string, @Body() b: { count: number }) {
    const key = { userId_code: { userId: uid, code: 'DHIKR' } };
    const old = await this.db.userBadgeContext.findUnique({ where: key });
    const add = Math.max(0, Math.min(1000, Number(b.count) || 0));
    const ctx = (old?.context as any) ?? {};
    const day = await this.p2.today(uid);
    const total = (ctx.total ?? 0) + add, today = (ctx.day === day ? ctx.today ?? 0 : 0) + add;
    const context = { total, day, today };
    await this.db.userBadgeContext.upsert({ where: key, create: { userId: uid, code: 'DHIKR', context }, update: { context } });
    return { total, today, earned: total >= 100 ? await this.p2.award(uid, ['DHIKR_100']) : [] };
  }
}

import { BadRequestException, Body, Controller, Delete, Get, NotFoundException, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { L, Uid, addDays, dow, DOW, dstr, need, pick, toDate } from './common';
import { Feature } from './features';
import { keepFitting, whoOf } from './eligibility';
import { fromTemplate } from './anchors';
import { Integrations } from './integrations';
import { DayService } from './days';
import { Db } from './db';
import { P2 } from './p2';

const CAT_AREA: Record<string, string> = { FAITH: 'FAITH', FITNESS: 'FITNESS', FOOD: 'FOOD', SLEEP: 'HEALTH', PHONE: 'MIND', STUDY: 'WORK', WORK: 'WORK', MIND: 'MIND', FAMILY: 'PEOPLE', FINANCE: 'MONEY', CUSTOM: 'HOME' };
const CATS = ['FAITH', 'FITNESS', 'FOOD', 'SLEEP', 'PHONE', 'STUDY', 'WORK', 'MIND', 'FAMILY', 'FINANCE', 'CUSTOM'];
const avg = (xs: number[]) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : 0);

@Controller()
export class LifeOsController {
  constructor(private db: Db, private days: DayService, private p2: P2, private ints: Integrations) {}

  private async addTasks(uid: string, rows: { time?: string; title: L; category: string; weight: number; icon: string; area?: string; rrule?: string }[], today: string) {
    const existing = await this.db.userTask.findMany({ where: { userId: uid, active: true } });
    const have = new Set(existing.map((t) => (t.title as L).en.toLowerCase()));
    const fresh = rows.filter((r) => !have.has(r.title.en.toLowerCase()));
    const prof = await this.db.profile.findUnique({ where: { userId: uid } });
    // K.2: preset times were written for a 06:00-23:00 day; they move with this person's own anchors.
    await this.db.userTask.createMany({ data: fresh.map((r) => ({ userId: uid, title: r.title as object, category: (CATS.includes(r.category) ? r.category : 'CUSTOM') as any, ...(r.time ? fromTemplate({ time: r.time }, prof ?? {}) : { time: null, timeOfDay: 'ANY' as any }), weight: r.weight, icon: r.icon, areaId: r.area ?? CAT_AREA[r.category] ?? 'HOME', rrule: r.rrule ?? 'FREQ=DAILY', startDate: toDate(today) })) });
    await this.days.recompute(uid, today);
    return fresh.length;
  }

  // ---- Areas, easy mode, coach style (20.1, 20.2, Part 11) --------------------------------------------------------------
  @Feature('core.settings') @Get('areas') async areas(@Uid() uid: string) {
    const today = await this.p2.today(uid);
    const [areas, user, tasks] = await Promise.all([this.db.area.findMany({ orderBy: { sortOrder: 'asc' } }), this.db.user.findUniqueOrThrow({ where: { id: uid } }), this.days.tasks(uid, today)]);
    const on = (user.areasOn as string[]).length ? (user.areasOn as string[]) : areas.map((a) => a.code);
    return { easyMode: user.easyMode, coachStyle: user.coachStyle, personaCode: user.personaCode, areas: areas.map((a) => {
      const mine = tasks.filter((t) => (t.areaId ?? CAT_AREA[t.category]) === a.code);
      return { ...a, on: on.includes(a.code), tasks: mine.length, done: mine.filter((t) => t.status === 'DONE').length };
    }) };
  }
  @Feature('core.settings') @Patch('me/life') async life(@Uid() uid: string, @Body() b: Record<string, unknown>) {
    const d = pick(b, ['areasOn', 'easyMode', 'coachStyle', 'personaCode', 'country', 'district']);
    if (d.coachStyle && !['GENTLE', 'DIRECT', 'FIRM'].includes(d.coachStyle as string)) throw new BadRequestException('Unknown coach style');
    await this.db.user.update({ where: { id: uid }, data: d });
    return this.areas(uid);
  }

  // ---- Personas (20.3) -------------------------------------------------------------------------------------------------
  @Feature('onboarding.persona') @Get('personas') personas() { return this.db.personaTemplate.findMany({ orderBy: { sortOrder: 'asc' } }); }
  /** Sets up a starter plan: day skeleton tasks, life areas, people to call, a reading plan and a program. Nothing is removed. */
  @Feature('onboarding.persona') @Post('personas/:code/apply') async persona(@Uid() uid: string, @Param('code') code: string, @Body() b: { programs?: boolean } = {}) {
    const p = await this.db.personaTemplate.findUnique({ where: { code } });
    if (!p) throw new NotFoundException('Persona not found');
    const today = await this.p2.today(uid);
    const added = await this.addTasks(uid, (p.skeleton as any[]), today);
    await this.db.user.update({ where: { id: uid }, data: { personaCode: code, areasOn: p.areas } });
    const s = p.starter as any;
    for (const person of s.people ?? []) if (!(await this.db.person.findFirst({ where: { userId: uid, name: person.name } }))) await this.db.person.create({ data: { userId: uid, name: person.name, relation: person.relation, callEvery: person.callEvery } });
    if (s.readingPlan) await this.db.userReadingPlan.upsert({ where: { userId_planId: { userId: uid, planId: s.readingPlan } }, create: { userId: uid, planId: s.readingPlan }, update: {} }).catch(() => undefined);
    for (const kind of s.reminders ?? []) if (!(await this.db.reminder.findFirst({ where: { userId: uid, kind } }))) await this.db.reminder.create({ data: { userId: uid, kind, area: 'HEALTH', title: kind === 'WATER' ? 'Drink water' : kind === 'MEDICINE' ? 'Medicine' : kind } });
    if (s.savings && !(await this.db.savingsGoal.findFirst({ where: { userId: uid, title: s.savings.title } }))) await this.db.savingsGoal.create({ data: { userId: uid, title: s.savings.title, target: String(s.savings.target) } });
    return { added, areas: p.areas, programs: s.programs ?? [], coachScript: p.coachScript };
  }

  // ---- Routine templates, quiz, articles, identity, quotes (Part 8, 11) ----------------------------------------------------
  @Feature('tasks.routineBuilder') @Get('routine-templates') async templates(@Uid() uid: string) { return this.db.routineTemplate.findMany({ where: { isActive: true, OR: [{ userId: null, orgId: null }, { userId: uid }, { orgId: { in: await this.orgIds(uid) } }] }, orderBy: { sortOrder: 'asc' } }); }
  /** Institutions whose own templates this person may use (M33). */
  private async orgIds(uid: string) { return (await this.db.orgSeat.findMany({ where: { userId: uid, status: 'ACTIVE' }, select: { orgId: true } })).map((s) => s.orgId); }
  @Feature('tasks.routineBuilder') @Post('routine-templates/:id/apply') async applyTemplate(@Uid() uid: string, @Param('id') id: string, @Body() b: { days?: string[] } = {}) {
    const t = await this.db.routineTemplate.findFirst({ where: { id, isActive: true, OR: [{ userId: null, orgId: null }, { userId: uid }, { orgId: { in: await this.orgIds(uid) } }] } });
    if (!t) throw new NotFoundException('Template not found');
    const rrule = b.days?.length ? `FREQ=WEEKLY;BYDAY=${b.days.join(',')}` : t.scope === 'WEEKEND' ? 'FREQ=WEEKLY;BYDAY=FR,SA' : 'FREQ=DAILY';
    return { added: await this.addTasks(uid, (t.items as any[]).map((i) => ({ ...i, rrule })), await this.p2.today(uid)) };
  }
  /** Saves the person's own routine (the builder) as a private template. */
  @Feature('tasks.routineBuilder') @Post('routine-templates') saveTemplate(@Uid() uid: string, @Body() b: { name: string; scope?: string; items: any[] }) {
    need(b, 'name', 'items');
    return this.db.routineTemplate.create({ data: { userId: uid, scope: b.scope ?? 'DAY', name: { en: b.name, bn: b.name }, items: b.items } });
  }
  @Feature('tasks.routineBuilder') @Delete('routine-templates/:id') async delTemplate(@Uid() uid: string, @Param('id') id: string) { await this.db.routineTemplate.deleteMany({ where: { id, userId: uid } }); return { ok: true }; }
  @Feature('onboarding.routineQuiz') @Post('routine-quiz') async quiz(@Body() b: { answers: string[] }) {
    const score = new Map<string, number>();
    for (const a of b.answers ?? []) score.set(a, (score.get(a) ?? 0) + 1);
    const best = [...score.entries()].sort((x, y) => y[1] - x[1]).map(([id]) => id);
    return { recommended: best.slice(0, 2), templates: await this.db.routineTemplate.findMany({ where: { id: { in: best.slice(0, 2) } } }) };
  }

  @Feature('mind.articles') @Get('articles') async articles(@Uid() uid: string, @Query('area') area?: string) {
    const rows = await this.db.selfCareArticle.findMany({ where: { status: 'PUBLISHED', ...(area ? { area } : {}) }, orderBy: { sortOrder: 'asc' } });
    return keepFitting(await whoOf(this.db, uid), rows, (a) => JSON.stringify(a.title));
  }
  @Feature('mind.articles') @Get('articles/:id') async article(@Param('id') id: string) { const a = await this.db.selfCareArticle.findUnique({ where: { id } }); if (!a) throw new NotFoundException('Not found'); return a; }

  @Feature('mind.quotes') @Get('motivation') async motivation(@Uid() uid: string) {
    const { profile, today, user } = await this.days.ctx(uid);
    const [identity, quotes, sums] = await Promise.all([
      this.db.identityStatement.findMany({ where: { userId: uid }, orderBy: { order: 'asc' } }),
      this.db.quote.findMany({ where: { isActive: true, OR: [{ religionScope: { isEmpty: true } }, { religionScope: { has: profile.religionCode ?? 'NONE' } }] } }),
      this.db.daySummary.findMany({ where: { userId: uid, date: { gte: toDate(addDays(today, -13)), lte: toDate(today) } } }),
    ]);
    const dayIdx = Math.floor(toDate(today).getTime() / 86_400_000);
    const active = sums.filter((s) => s.done > 0).length;
    // Discipline: showing up (60%) plus how full the days were (40%), over 14 days.
    const discipline = Math.round(0.6 * ((active / 14) * 100) + 0.4 * (sums.reduce((s, x) => s + x.score, 0) / 14));
    const recovery = user.recoveryUntil && dstr(user.recoveryUntil) >= today ? { until: dstr(user.recoveryUntil) } : null;
    const cfg = (await this.db.appConfig.findUnique({ where: { key: 'identitySuggestions' } }))?.value ?? [];
    return { coachStyle: user.coachStyle, identity, suggestions: cfg, quote: quotes.length ? quotes[dayIdx % quotes.length] : null, discipline, activeDays14: active, recovery, intention: await this.p2.coach(uid, 'MORNING_INTENTION') };
  }
  @Feature('tasks.identity') @Post('identity') async addIdentity(@Uid() uid: string, @Body() b: { text: string; area?: string }) {
    need(b, 'text');
    if ((await this.db.identityStatement.count({ where: { userId: uid } })) >= 5) throw new BadRequestException('Keep it to five statements');
    return this.db.identityStatement.create({ data: { userId: uid, text: String(b.text).slice(0, 120), area: b.area, order: Date.now() % 100000 } });
  }
  @Feature('tasks.identity') @Delete('identity/:id') async delIdentity(@Uid() uid: string, @Param('id') id: string) { await this.db.identityStatement.deleteMany({ where: { id, userId: uid } }); return { ok: true }; }

  /** Recovery mode: for three days only the three most important tasks count; the rest rest, so the score stays fair. */
  @Feature('mind.recovery') @Post('recovery/start') async recovery(@Uid() uid: string) {
    const today = await this.p2.today(uid);
    await this.db.user.update({ where: { id: uid }, data: { recoveryUntil: toDate(addDays(today, 2)) } });
    await this.applyRecovery(uid, today);
    return { ok: true, until: addDays(today, 2), message: await this.p2.coach(uid, 'RECOVERY_START') };
  }
  @Feature('mind.recovery') @Post('recovery/stop') async stopRecovery(@Uid() uid: string) { await this.db.user.update({ where: { id: uid }, data: { recoveryUntil: null } }); return { ok: true }; }
  private async applyRecovery(uid: string, date: string) {
    const tasks = await this.days.tasks(uid, date);
    const focus = [...tasks].sort((a, b) => b.weight - a.weight).slice(0, 3).map((t) => t.id);
    for (const t of tasks) if (!focus.includes(t.id) && t.status === 'PENDING') await this.days.log(uid, t.id, date, 'RESTED');
    return focus;
  }

  /** Called when Home opens: works out how active the person has been and returns one kind message at most once a day. */
  @Feature('ai.reengagement') @Get('reengage') async reengage(@Uid() uid: string) {
    const { user, today } = await this.days.ctx(uid);
    const last = await this.db.daySummary.findFirst({ where: { userId: uid, done: { gt: 0 } }, orderBy: { date: 'desc' } });
    const gap = last ? Math.round((toDate(today).getTime() - last.date.getTime()) / 86_400_000) : 99;
    const state = gap <= 1 ? 'ACTIVE' : gap < 7 ? 'COOLING' : gap < 30 ? 'LAPSED' : 'DORMANT';
    if (user.recoveryUntil && dstr(user.recoveryUntil) >= today) await this.applyRecovery(uid, today);
    let message = null;
    const fresh = !user.lastReengageAt || dstr(user.lastReengageAt) !== today;
    if (state !== 'ACTIVE' && fresh) {
      const month = await this.db.daySummary.count({ where: { userId: uid, done: { gt: 0 }, date: { gte: toDate(addDays(today, -60)) } } });
      message = await this.p2.coach(uid, state === 'COOLING' ? 'COOLING' : state === 'LAPSED' ? 'LAPSED_7' : 'DORMANT', { days: month });
    }
    await this.db.user.update({ where: { id: uid }, data: { activityState: state, ...(message ? { lastReengageAt: new Date() } : {}) } });
    return { state, gap, message, offerRecovery: state !== 'ACTIVE' };
  }

  // ---- People (20.4) ------------------------------------------------------------------------------------------------------
  @Feature('people.list') @Get('people') async people(@Uid() uid: string) {
    const today = await this.p2.today(uid);
    const [rows, dates] = await Promise.all([this.db.person.findMany({ where: { userId: uid }, orderBy: { name: 'asc' } }), this.db.importantDate.findMany({ where: { userId: uid, personId: { not: null } } })]);
    return rows.map((p) => {
      const since = p.lastContact ? Math.round((toDate(today).getTime() - p.lastContact.getTime()) / 86_400_000) : null;
      return { ...p, userId: undefined, birthday: p.birthday ? dstr(p.birthday) : null, anniversary: p.anniversary ? dstr(p.anniversary) : null, lastContact: p.lastContact ? dstr(p.lastContact) : null, daysSince: since, due: !!p.callEvery && (since === null || since >= p.callEvery), dates: dates.filter((d) => d.personId === p.id).map((d) => ({ ...d, date: dstr(d.date) })) };
    });
  }
  @Feature('people.list') @Post('people') addPerson(@Uid() uid: string, @Body() b: Record<string, any>) {
    need(b, 'name');
    const d: any = pick(b, ['name', 'relation', 'phone', 'city', 'notes', 'callEvery']);
    for (const k of ['birthday', 'anniversary']) if (b[k]) d[k] = toDate(b[k]);
    return this.db.person.create({ data: { ...d, userId: uid } });
  }
  @Feature('people.list') @Patch('people/:id') async editPerson(@Uid() uid: string, @Param('id') id: string, @Body() b: Record<string, any>) {
    const d: any = pick(b, ['name', 'relation', 'phone', 'city', 'notes', 'callEvery']);
    for (const k of ['birthday', 'anniversary']) if (b[k] !== undefined) d[k] = b[k] ? toDate(b[k]) : null;
    const r = await this.db.person.updateMany({ where: { id, userId: uid }, data: d });
    if (!r.count) throw new NotFoundException('Not found');
    return { ok: true };
  }
  @Feature('people.list') @Post('people/:id/contacted') async contacted(@Uid() uid: string, @Param('id') id: string) {
    await this.db.person.updateMany({ where: { id, userId: uid }, data: { lastContact: toDate(await this.p2.today(uid)) } });
    return { ok: true };
  }
  @Feature('people.list') @Delete('people/:id') async delPerson(@Uid() uid: string, @Param('id') id: string) { await this.db.person.deleteMany({ where: { id, userId: uid } }); return { ok: true }; }

  // ---- Trips (20.5) ---------------------------------------------------------------------------------------------------------
  @Feature('home.trips') @Get('trips') async trips(@Uid() uid: string) {
    const rows = await this.db.trip.findMany({ where: { userId: uid }, include: { items: true }, orderBy: { startDate: 'asc' } });
    return rows.map((t) => ({ ...t, userId: undefined, startDate: dstr(t.startDate), endDate: dstr(t.endDate), items: undefined, total: t.items.length, done: t.items.filter((i) => i.done).length }));
  }
  @Feature('home.trips') @Post('trips') async addTrip(@Uid() uid: string, @Body() b: { destination: string; purpose?: string; startDate: string; endDate: string; budget?: number; template?: string }) {
    need(b, 'destination', 'startDate', 'endDate');
    if (b.endDate < b.startDate) throw new BadRequestException('The trip ends before it starts');
    const t = await this.db.trip.create({ data: { userId: uid, destination: b.destination, purpose: b.purpose ?? 'FAMILY', startDate: toDate(b.startDate), endDate: toDate(b.endDate), budget: b.budget ? String(b.budget) : null } });
    const tpl = await this.db.listTemplate.findUnique({ where: { id: b.template ?? (b.purpose === 'UMRAH' ? 'pack-umrah' : b.purpose === 'WORK' ? 'pack-work' : b.purpose === 'HOLIDAY' ? 'pack-holiday' : 'pack-family') } });
    if (tpl) await this.db.tripItem.createMany({ data: (tpl.items as any[]).map((i, n) => ({ tripId: t.id, title: (i.title as L).en, sortOrder: n })) });
    return this.trip(uid, t.id);
  }
  @Feature('home.trips') @Get('trips/:id') async trip(@Uid() uid: string, @Param('id') id: string) {
    const t = await this.db.trip.findFirst({ where: { id, userId: uid }, include: { items: { orderBy: [{ group: 'asc' }, { sortOrder: 'asc' }] } } });
    if (!t) throw new NotFoundException('Trip not found');
    return { ...t, startDate: dstr(t.startDate), endDate: dstr(t.endDate) };
  }
  @Feature('home.trips') @Post('trips/:id/items') async tripItem(@Uid() uid: string, @Param('id') id: string, @Body() b: { title: string; group?: string; day?: number }) {
    await this.trip(uid, id); need(b, 'title');
    return this.db.tripItem.create({ data: { tripId: id, title: b.title, group: b.group ?? 'PACK', day: b.day ?? null, sortOrder: 999 } });
  }
  @Feature('home.trips') @Patch('trip-items/:id') async tickItem(@Uid() uid: string, @Param('id') id: string, @Body() b: { done?: boolean; title?: string }) {
    const it = await this.db.tripItem.findFirst({ where: { id, trip: { userId: uid } } });
    if (!it) throw new NotFoundException('Not found');
    return this.db.tripItem.update({ where: { id }, data: pick(b, ['done', 'title']) });
  }
  @Feature('home.trips') @Delete('trips/:id') async delTrip(@Uid() uid: string, @Param('id') id: string) { await this.db.trip.deleteMany({ where: { id, userId: uid } }); return { ok: true }; }

  // ---- Bazar planner and chores (20.5, 20.7) --------------------------------------------------------------------------------
  @Feature('home.bazarPlanner') @Get('bazar') async bazar(@Uid() uid: string, @Query('month') month?: string) {
    const m = month ?? (await this.p2.today(uid)).slice(0, 7);
    let plan = await this.db.bazarPlan.findUnique({ where: { userId_month: { userId: uid, month: m } }, include: { items: { orderBy: [{ run: 'asc' }, { sortOrder: 'asc' }] } } });
    if (!plan) { await this.makeBazar(uid, m, 4, 0); plan = await this.db.bazarPlan.findUnique({ where: { userId_month: { userId: uid, month: m } }, include: { items: { orderBy: [{ run: 'asc' }, { sortOrder: 'asc' }] } } }); }
    const est = plan!.items.reduce((s, i) => s + (i.run === 'WEEKLY' ? i.price * 4 : i.price), 0);
    return { ...plan, estimate: est, bought: plan!.items.filter((i) => i.done).reduce((s, i) => s + (i.run === 'WEEKLY' ? i.price * 4 : i.price), 0) };
  }
  /** Quantities scale with family size; prices use the person's last paid price when we have one. */
  private async makeBazar(uid: string, month: string, size: number, budget: number) {
    const [staples, prices] = await Promise.all([this.db.bazarStaple.findMany({ orderBy: { sortOrder: 'asc' } }), this.db.priceMemory.findMany({ where: { userId: uid } })]);
    const pm = new Map(prices.map((p) => [p.item, p.unitPrice]));
    const plan = await this.db.bazarPlan.upsert({ where: { userId_month: { userId: uid, month } }, create: { userId: uid, month, familySize: size, budget: String(budget) }, update: { familySize: size, budget: String(budget) } });
    await this.db.bazarItem.deleteMany({ where: { planId: plan.id, stapleId: { not: null } } });
    await this.db.bazarItem.createMany({ data: staples.map((s, i) => {
      const qty = Math.round(s.perPerson * size * 100) / 100;
      return { planId: plan.id, stapleId: s.id, name: (s.name as L).en, qty, unit: s.unit, run: s.run, price: Math.round((pm.get(s.id) ?? s.pricePerUnit) * qty), sortOrder: i };
    }) });
  }
  @Feature('home.bazarPlanner') @Put('bazar') async setBazar(@Uid() uid: string, @Body() b: { month?: string; familySize: number; budget?: number }) {
    const m = b.month ?? (await this.p2.today(uid)).slice(0, 7);
    await this.makeBazar(uid, m, Math.max(1, Math.min(20, Number(b.familySize))), Number(b.budget ?? 0));
    return this.bazar(uid, m);
  }
  @Feature('home.bazarPlanner') @Patch('bazar/items/:id') async bazarItem(@Uid() uid: string, @Param('id') id: string, @Body() b: { done?: boolean; price?: number; qty?: number; unit?: string }) {
    const it = await this.db.bazarItem.findFirst({ where: { id, plan: { userId: uid } } });
    if (!it) throw new NotFoundException('Not found');
    const row = await this.db.bazarItem.update({ where: { id }, data: { ...pick(b, ['done', 'price', 'qty']), ...(typeof b.unit === 'string' && b.unit.trim() ? { unit: b.unit.trim().slice(0, 12) } : {}) } });
    if (b.price && it.stapleId && row.qty > 0) await this.db.priceMemory.upsert({ where: { userId_item: { userId: uid, item: it.stapleId } }, create: { userId: uid, item: it.stapleId, unitPrice: Math.round(b.price / row.qty) }, update: { unitPrice: Math.round(b.price / row.qty) } });
    return row;
  }
  @Feature('home.bazarPlanner') @Post('bazar/items') async addBazar(@Uid() uid: string, @Body() b: { name: string; qty?: number; unit?: string; price?: number; month?: string }) {
    need(b, 'name');
    const m = b.month ?? (await this.p2.today(uid)).slice(0, 7);
    const plan = await this.db.bazarPlan.upsert({ where: { userId_month: { userId: uid, month: m } }, create: { userId: uid, month: m }, update: {} });
    return this.db.bazarItem.create({ data: { planId: plan.id, name: b.name, qty: Number(b.qty ?? 1), unit: b.unit ?? 'piece', price: Number(b.price ?? 0), sortOrder: 999 } });
  }
  @Feature('home.bazarPlanner') @Post('bazar/to-shopping') async toShopping(@Uid() uid: string, @Body() b: { run?: string }) {
    const m = (await this.p2.today(uid)).slice(0, 7);
    const plan = await this.db.bazarPlan.findUnique({ where: { userId_month: { userId: uid, month: m } }, include: { items: { where: { done: false, ...(b.run ? { run: b.run } : {}) } } } });
    if (!plan) return { added: 0 };
    await this.db.shoppingItem.createMany({ data: plan.items.map((i) => ({ userId: uid, title: i.name, qty: String(i.qty), group: i.run === 'WEEKLY' ? 'bz_veg' : 'bz_rice', unit: i.unit, price: i.price ? String(i.price) : null })) });
    return { added: plan.items.length };
  }

  @Feature('home.chores') @Get('list-templates') lists(@Query('kind') kind?: string) { return this.db.listTemplate.findMany({ where: kind ? { kind } : {}, orderBy: { sortOrder: 'asc' } }); }
  @Feature('home.chores') @Post('chores/apply') async chores(@Uid() uid: string, @Body() b: { ids: string[] }) {
    const rows = await this.db.listTemplate.findMany({ where: { id: { in: b.ids ?? [] }, kind: 'CHORE' } });
    const tasks = rows.flatMap((r) => (r.items as any[]).map((i) => ({ title: i.title as L, category: 'CUSTOM', weight: 3, icon: 'home', area: 'HOME', rrule: i.days?.length ? `FREQ=WEEKLY;BYDAY=${i.days.join(',')}` : 'FREQ=WEEKLY' })));
    return { added: await this.addTasks(uid, tasks, await this.p2.today(uid)) };
  }

  // ---- Progress, weekly review, search (20.8, 20.9, 20.11) ---------------------------------------------------------------------
  @Feature('core.history') @Get('progress') async progress(@Uid() uid: string, @Query('days') n = '30') {
    const today = await this.p2.today(uid);
    const len = Math.min(90, Number(n));
    const from = addDays(today, -(len - 1));
    const [sums, tasks, logs, sessions, steps, badges, stats, areas] = await Promise.all([
      this.days.range(uid, from, today), this.db.userTask.findMany({ where: { userId: uid } }),
      this.db.taskLog.findMany({ where: { userId: uid, date: { gte: toDate(from) }, status: 'DONE' } }),
      this.db.activitySession.count({ where: { userId: uid, endedAt: { not: null }, date: { gte: toDate(from) } } }),
      this.db.stepDay.findMany({ where: { userId: uid, date: { gte: toDate(from) } } }), this.db.userAchievement.count({ where: { userId: uid } }),
      this.days.stats(uid, today), this.db.area.findMany({ orderBy: { sortOrder: 'asc' } }),
    ]);
    const area = new Map(tasks.map((t) => [t.id, t.areaId ?? CAT_AREA[t.category] ?? 'HOME']));
    const byArea = areas.map((a) => ({ code: a.code, name: a.name, icon: a.icon, done: logs.filter((l) => area.get(l.userTaskId) === a.code).length })).filter((a) => a.done > 0);
    return { days: sums, streak: stats.streak, consistency: Math.round((sums.filter((s) => s.done > 0).length / len) * 100), avgScore: avg(sums.map((s) => s.score)), sessions, steps: avg(steps.map((s) => s.steps)), badges, byArea };
  }

  @Feature('ai.weeklyReflection') @Get('review/week') async week(@Uid() uid: string) {
    const today = await this.p2.today(uid);
    const [now, then] = await Promise.all([this.days.range(uid, addDays(today, -6), today), this.days.range(uid, addDays(today, -13), addDays(today, -7))]);
    const a = avg(now.map((s) => s.score)); const b = avg(then.map((s) => s.score));
    const best = [...now].sort((x, y) => y.score - x.score)[0] ?? null;
    const [badges, sessions, spent] = await Promise.all([
      this.db.userAchievement.findMany({ where: { userId: uid, earnedAt: { gte: toDate(addDays(today, -6)) } } }),
      this.db.activitySession.count({ where: { userId: uid, endedAt: { not: null }, date: { gte: toDate(addDays(today, -6)) } } }),
      this.db.transaction.aggregate({ where: { userId: uid, type: 'EXPENSE', date: { gte: toDate(addDays(today, -6)) } }, _sum: { amount: true } }),
    ]);
    // Figma 46: best and weakest area this week (done / due, tasks × 7 days), and whether this is the best week of the last five.
    const [tasks, done, older] = await Promise.all([
      this.db.userTask.findMany({ where: { userId: uid, active: true }, select: { id: true, category: true, createdAt: true } }),
      this.db.taskLog.findMany({ where: { userId: uid, status: 'DONE', date: { gte: toDate(addDays(today, -6)), lte: toDate(today) } }, select: { userTaskId: true } }),
      Promise.all([1, 2, 3, 4].map((w) => this.days.range(uid, addDays(today, -6 - 7 * w), addDays(today, -7 * w)))),
    ]);
    const cat = new Map(tasks.map((t) => [t.id, t.category]));
    const by = new Map<string, { done: number; due: number }>();
    for (const t of tasks) { const c = by.get(t.category) ?? { done: 0, due: 0 }; c.due += 7; by.set(t.category, c); }
    for (const l of done) { const c = by.get(cat.get(l.userTaskId) ?? ''); if (c) c.done++; }
    const areas = [...by.entries()].map(([category, v]) => ({ category, done: Math.min(v.done, v.due), due: v.due, rate: v.due ? Math.min(v.done, v.due) / v.due : 0 })).filter((x) => x.due > 0);
    const top = [...areas].sort((x, y) => y.rate - x.rate || y.done - x.done)[0] ?? null;
    const weak = areas.length > 1 ? [...areas].sort((x, y) => x.rate - y.rate)[0] : null;
    const bestWeek = now.some((d) => d.total > 0) && older.every((w) => avg(w.map((s) => s.score)) <= a);
    const questions = [
      { en: 'Which task did you enjoy most this week?', bn: 'এই সপ্তাহে কোন কাজটা করতে সবচেয়ে ভালো লেগেছে?' },
      { en: 'What made a day go well this week?', bn: 'এই সপ্তাহে কোন জিনিসটা দিন ভালো করেছে?' },
      { en: 'What is one thing you want to try next week?', bn: 'আগামী সপ্তাহে কোন একটা জিনিস চেষ্টা করতে চান?' },
      { en: 'When did you feel proud of yourself this week?', bn: 'এই সপ্তাহে কখন নিজেকে নিয়ে গর্ব হয়েছে?' },
    ];
    const question = questions[Math.floor(toDate(today).getTime() / (7 * 86_400_000)) % questions.length];
    return { from: addDays(today, -6), to: today, now: a, then: b, change: a - b, best, bestWeek, top, weak, question, days: now, badges: badges.map((x) => x.code), sessions, spent: Number(spent._sum.amount ?? 0), message: await this.p2.coach(uid, 'SELF_COMPARE', { now: a, then: b }), intro: await this.p2.coach(uid, 'WEEKLY_REVIEW') };
  }

  /** One search over the person's own things and the shared libraries. Small tables, so matching happens here (any case, both languages). */
  @Feature('tasks.search') @Get('search') async search(@Uid() uid: string, @Query('q') q = '') {
    const s = q.trim().toLowerCase();
    if (s.length < 2) return { q: s, groups: [] };
    const hit = (...v: unknown[]) => v.some((x) => (typeof x === 'string' ? x : x && typeof x === 'object' ? Object.values(x).join(' ') : '').toLowerCase().includes(s));
    const ci = { contains: s, mode: 'insensitive' as const };
    const [tasks, notes, todos, people, foods, routines, duas, articles] = await Promise.all([
      this.db.userTask.findMany({ where: { userId: uid, active: true } }), this.db.note.findMany({ where: { userId: uid, OR: [{ title: ci }, { body: ci }] }, take: 5 }),
      this.db.todo.findMany({ where: { userId: uid, title: ci }, take: 5 }), this.db.person.findMany({ where: { userId: uid, name: ci }, take: 5 }),
      this.db.foodItem.findMany({ select: { id: true, name: true, synonyms: true } }), this.db.guidedRoutine.findMany({ where: { status: 'PUBLISHED' }, select: { id: true, slug: true, title: true } }),
      this.db.dua.findMany({ select: { id: true, title: true, situation: true } }), this.db.selfCareArticle.findMany({ select: { id: true, title: true } }),
    ]);
    // K.4: search never shows another sex's or life stage's items.
    const who = await whoOf(this.db, uid);
    const g = (kind: string, all: any[], title: (r: any) => unknown, link: (r: any) => string, rows = keepFitting(who, all, (r) => `${r.slug ?? ''} ${JSON.stringify(title(r))}`)) => ({ kind, items: rows.slice(0, 5).map((r) => ({ id: r.id ?? r.slug, title: title(r), link: link(r) })) });
    return { q: s, groups: [
      g('TASK', tasks.filter((r) => hit(r.title)), (r) => r.title, () => '/home'), g('NOTE', notes, (r) => r.title, () => '/notes'), g('TODO', todos, (r) => r.title, () => '/todos'),
      g('PERSON', people, (r) => r.name, () => '/people'), g('FOOD', foods.filter((r) => hit(r.name, r.id, r.synonyms.join(' '))), (r) => r.name, (r) => `/food/item/${r.id}`),
      g('ROUTINE', routines.filter((r) => hit(r.title, r.slug)), (r) => r.title, (r) => `/play/${r.slug}`), g('DUA', duas.filter((r) => hit(r.title, r.situation)), (r) => r.title, () => '/dua-book'),
      g('ARTICLE', articles.filter((r) => hit(r.title)), (r) => r.title, (r) => `/articles/${r.id}`),
    ].filter((x) => x.items.length) };
  }

  // ---- Ads rules (Part 12): only free users, never in faith, health, chat or the first week; capped per day. ------------------
  @Feature('monetization.ads') @Get('ads/can-show') async canShow(@Uid() uid: string, @Query('placement') placement = 'HOME_BANNER') {
    const [cfgRow, user, hp, admob] = await Promise.all([this.db.appConfig.findUnique({ where: { key: 'ads' } }), this.db.user.findUniqueOrThrow({ where: { id: uid } }), this.db.healthProfile.findUnique({ where: { userId: uid } }), this.ints.get('admob')]);
    const cfg = (cfgRow?.value ?? {}) as any;
    // Real AdMob ids from Admin > Integrations replace Google's test units once saved.
    const a = admob?.ready ? admob.values : null;
    const units = a ? { test: false, android: { banner: a.androidBanner, rewarded: a.androidRewarded || cfg.units?.android?.rewarded, interstitial: a.androidInterstitial || undefined }, ios: { banner: a.iosBanner || cfg.units?.ios?.banner, rewarded: a.iosRewarded || cfg.units?.ios?.rewarded } } : cfg.units ?? null;
    const today = await this.p2.today(uid);
    const shown = await this.db.adImpression.count({ where: { userId: uid, date: toDate(today) } });
    const no = (reason: string) => ({ show: false, reason });
    if (user.plan !== 'FREE' || (user.premiumUntil && user.premiumUntil > new Date())) return no('PREMIUM');
    if (!(cfg.placements ?? []).includes(placement)) return no('PLACEMENT');
    if (Date.now() - user.createdAt.getTime() < (cfg.firstDays ?? 7) * 86_400_000) return no('NEW_USER');
    if (hp?.ageBand === 'UNDER_18') return no('MINOR');
    if (shown >= (cfg.maxPerDay ?? 3)) return no('CAP');
    return { show: true, unit: placement, units };
  }
  @Feature('monetization.ads') @Post('ads/impression') async impression(@Uid() uid: string, @Body() b: { placement: string; rewarded?: boolean }) {
    return this.db.adImpression.create({ data: { userId: uid, placement: b.placement, rewarded: !!b.rewarded, date: toDate(await this.p2.today(uid)) } });
  }
  @Feature('monetization.ads') @Post('ads/reward') async reward(@Uid() uid: string, @Body() b: { impressionId: string }) {
    const today = await this.p2.today(uid);
    const cfg = ((await this.db.appConfig.findUnique({ where: { key: 'ads' } }))?.value ?? {}) as any;
    if ((await this.db.adImpression.count({ where: { userId: uid, date: toDate(today), rewardGranted: true } })) >= (cfg.rewardedMax ?? 2)) throw new BadRequestException('No more rewards today');
    const r = await this.db.adImpression.updateMany({ where: { id: b.impressionId, userId: uid, rewarded: true, rewardGranted: false }, data: { rewardGranted: true, reward: 'REST_DAY' } });
    if (!r.count) throw new NotFoundException('Not found');
    // Reward: today's open tasks become rest, so the streak is protected for one day.
    for (const t of await this.days.tasks(uid, today)) if (t.status === 'PENDING') await this.days.log(uid, t.id, today, 'RESTED');
    return { ok: true, reward: 'REST_DAY' };
  }
}

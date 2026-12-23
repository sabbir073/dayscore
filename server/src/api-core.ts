import { followsFaith } from './faith-follow';
import { Accent, FESTIVAL_ACCENTS, FestRow, festivalToday } from './festival-accents';
import { tripFor } from './travel';
import { applyFaith } from './faith-switch';
import { BadRequestException, Body, Controller, Delete, Get, NotFoundException, Param, Patch, Post, Query } from '@nestjs/common';
import { AuthUser, DATE_RE, L, Me, Public, Uid, addDays, dow, dstr, l, need, pick, ruleMatches, toDate, todayStr } from './common';
import { Feature, Features } from './features';
import { ANCHOR_FIELDS, fromTemplate, rebuildPlan } from './anchors';
import { Integrations } from './integrations';
import { DayService, DayTask } from './days';
import { PREVIEW_ROLES } from './settings-registry';
import { mergeSettings } from './settings-merge';
import { Db } from './db';

export const bn = (v: number | string) => String(v).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[Number(d)]);
const fill = (t: L, vars: Record<string, string>): L => {
  const f = (s: string) => s.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
  return { en: f(t.en), bn: f(t.bn) };
};
const GROUP: Record<string, 'MORNING' | 'AFTERNOON' | 'EVENING'> = { MORNING: 'MORNING', ANY: 'MORNING', MIDDAY: 'AFTERNOON', AFTERNOON: 'AFTERNOON', EVENING: 'EVENING', NIGHT: 'EVENING' };

@Controller()
export class CoreController {
  constructor(private db: Db, private days: DayService, private features: Features, private ints: Integrations) {}

  /** Everything the app shows that is not user data: texts, theme, limits, flags, plans and pick lists. */
  @Public() @Feature('core.settings') @Get('config') async config(@Me() me?: AuthUser) {
    const [cfg, flags, plans, religions, professions, help, achievements, categories] = await Promise.all([
      this.db.appConfig.findMany(), this.db.featureFlag.findMany(), this.db.planDef.findMany(),
      this.db.religion.findMany({ orderBy: { sortOrder: 'asc' } }), this.db.profession.findMany({ orderBy: { sortOrder: 'asc' } }),
      this.db.helpResource.findMany({ orderBy: { sortOrder: 'asc' } }), this.db.achievement.findMany({ orderBy: { sortOrder: 'asc' } }),
      this.db.finCategory.findMany({ where: { userId: null }, orderBy: { sortOrder: 'asc' } }),
    ]);
    // L.2 preview: staff and QA accounts get unpublished setting drafts on top of the live values.
    const drafts = me && PREVIEW_ROLES.includes(me.role) ? await this.db.settingDraft.findMany() : [];
    return {
      ...Object.fromEntries(cfg.map((c) => [c.key, c.value])),
      ...Object.fromEntries(drafts.map((d) => [d.key, d.value])),
      ...(drafts.length ? { previewing: drafts.map((d) => d.key) } : {}),
      // Phase 1-2 flag names stay for older app builds; each mirrors its key in the Control Center registry.
      flags: { ...Object.fromEntries(flags.filter((f) => !f.level).map((f) => [f.key, f.enabled])), ...(await this.features.legacy(me?.id ?? null)) },
      plans, religions, professions, help, achievements, finCategories: categories,
      // Public OAuth client ids (not secrets) for the app's Google button; only once the admin has saved them.
      google: await this.ints.get('google').then((g) => g?.ready ? { webClientId: g.values.webClientId, iosClientId: g.values.iosClientId ?? null } : null),
    };
  }

  @Feature('core.settings') @Get('me') async me(@Uid() uid: string) {
    const { user, profile } = await this.days.ctx(uid);
    const { passwordHash: _p, profile: _pr, googleSub, ...u } = user;
    return { ...u, emailVerified: !!user.emailVerifiedAt || user.email.endsWith('@phone.dayscore.app'), google: !!googleSub, profile };
  }

  @Feature('core.settings') @Patch('me') async patchMe(@Uid() uid: string, @Body() b: Record<string, any>) {
    const u = pick(b, ['name', 'nickname', 'avatarUrl', 'locale', 'phone']);
    const p = pick(b.profile, ['religionCode', 'professionCode', 'wakeTime', 'sleepTime', 'workStart', 'workEnd', 'breakfastTime', 'lunchTime', 'dinnerTime', 'goals', 'timezone', 'city', 'settings']);
    if (Object.keys(u).length) await this.db.user.update({ where: { id: uid }, data: u });
    const before = 'religionCode' in p ? (await this.db.profile.findUnique({ where: { userId: uid }, select: { religionCode: true } }))?.religionCode ?? null : undefined;
    if (Object.keys(p).length) await this.db.profile.upsert({ where: { userId: uid }, create: { userId: uid, ...p }, update: p });
    // Faith switch: hide the old faith's plan items and programs (kept, not deleted); switching back brings them back.
    if (before !== undefined && before !== (p.religionCode ?? null)) await applyFaith(this.db, uid, before, (p.religionCode as string) ?? null);
    // K.2: a new wake, sleep, work or meal time moves today's plan at once.
    if (ANCHOR_FIELDS.some((k) => k in p)) await this.replan(uid);
    if (p.settings || p.religionCode) this.features.forget(uid);
    return this.me(uid);
  }

  @Feature('core.settings') @Delete('me') async deleteMe(@Uid() uid: string) {
    const deleteAfter = new Date(Date.now() + 30 * 86_400_000);
    await this.db.user.update({ where: { id: uid }, data: { deleteAfter } });
    await this.db.session.updateMany({ where: { userId: uid }, data: { revokedAt: new Date() } });
    return { ok: true, deleteAfter };
  }

  @Feature('core.data') @Get('me/export') async export(@Uid() uid: string) {
    const w = { where: { userId: uid } };
    const [me, tasks, logs, days, notes, todos, goals, tx, moods] = await Promise.all([
      this.me(uid), this.db.userTask.findMany(w), this.db.taskLog.findMany(w), this.db.daySummary.findMany(w), this.db.note.findMany(w),
      this.db.todo.findMany(w), this.db.goal.findMany(w), this.db.transaction.findMany(w), this.db.moodLog.findMany(w),
    ]);
    return { exportedAt: new Date(), me, tasks, logs, days, notes, todos, goals, transactions: tx, moods };
  }

  @Feature('core.onboarding') @Get('onboarding/starter') async starter(@Query('religion') religion?: string, @Query('profession') profession?: string) {
    const rows = await this.db.taskTemplate.findMany({ where: { isPublished: true }, orderBy: { sortOrder: 'asc' } });
    const fits = (t: (typeof rows)[number]) => (!t.religionCode || t.religionCode === religion) && (!t.professionCode || t.professionCode === profession);
    return rows.filter(fits).map((t) => ({ ...t, preselected: t.isCore || (!!t.religionCode && t.religionCode === religion) }));
  }

  @Feature('core.onboarding') @Post('me/onboarding') async onboarding(@Uid() uid: string, @Body() b: Record<string, any>) {
    const p = pick(b, ['religionCode', 'professionCode', 'wakeTime', 'sleepTime', 'workStart', 'workEnd', 'breakfastTime', 'lunchTime', 'dinnerTime', 'goals']);
    const u = pick(b, ['name', 'nickname', 'locale', 'avatarUrl']);
    if (Object.keys(u).length) await this.db.user.update({ where: { id: uid }, data: u });
    const before = (await this.db.profile.findUnique({ where: { userId: uid }, select: { religionCode: true } }))?.religionCode ?? null;
    await this.db.profile.upsert({ where: { userId: uid }, create: { userId: uid, ...p, onboardingDone: true }, update: { ...p, onboardingDone: true } });
    if ('religionCode' in p && before !== (p.religionCode ?? null)) await applyFaith(this.db, uid, before, (p.religionCode as string) ?? null);
    const ids: string[] = Array.isArray(b.templateIds) ? b.templateIds : [];
    if (ids.length && (await this.db.userTask.count({ where: { userId: uid } })) === 0) {
      const { today } = await this.days.ctx(uid);
      const templates = await this.db.taskTemplate.findMany({ where: { id: { in: ids } } });
      const prof = await this.db.profile.findUniqueOrThrow({ where: { userId: uid } });
      await this.db.userTask.createMany({
        data: templates.map((t) => ({
          userId: uid, templateId: t.id, title: t.title as object, category: t.category,
          weight: t.defaultWeight, icon: t.icon, startDate: toDate(today), ...fromTemplate(t, prof),
        })),
      });
    }
    await this.replan(uid);
    return this.me(uid);
  }

  // ---- Tasks and days -------------------------------------------------------------------------------------------

  /** The person's tasks; `all=1` also lists paused ones (Manage tasks, Figma 15). */
  @Feature('core.today') @Get('tasks') tasks(@Uid() uid: string, @Query('all') all?: string) {
    return this.db.userTask.findMany({ where: { userId: uid, OR: [{ active: true }, ...(all ? [{ paused: true }] : [])] }, orderBy: [{ time: 'asc' }, { createdAt: 'asc' }] });
  }
  @Feature('tasks.library') @Get('tasks/templates') templates() {
    return this.db.taskTemplate.findMany({ where: { isPublished: true }, orderBy: { sortOrder: 'asc' } });
  }
  /** One habit over time: current and best streak, the last 30 days and the last 7 days. */
  @Feature('core.today') @Get('tasks/:id/stats') async taskStats(@Uid() uid: string, @Param('id') id: string) {
    const task = await this.db.userTask.findFirst({ where: { id, userId: uid } });
    if (!task) throw new NotFoundException('Task not found');
    const { today } = await this.days.ctx(uid);
    const from = addDays(today, -89);
    const logs = await this.db.taskLog.findMany({ where: { userTaskId: id, date: { gte: toDate(from), lte: toDate(today) } } });
    const byDate = new Map(logs.map((x) => [dstr(x.date), x.status as string]));
    const start = dstr(task.startDate);
    const days: { date: string; status: string | null }[] = [];
    for (let d = from; d <= today; d = addDays(d, 1)) {
      const planned = d >= start && ruleMatches(task.rrule, start, d);
      days.push({ date: d, status: byDate.get(d) ?? (planned ? 'PENDING' : null) });
    }
    let run = 0, best = 0;
    for (const d of days) {
      if (d.status === 'DONE') { run++; best = Math.max(best, run); }
      else if (d.status === 'PENDING' && d.date !== today) run = 0;
    }
    const last30 = days.slice(-30).filter((d) => d.status === 'DONE' || d.status === 'PENDING');
    const prog = await this.db.taskProgress.findUnique({ where: { userTaskId_date: { userTaskId: id, date: toDate(today) } } });
    return {
      task, streak: run, best, date: today, today: { status: days[days.length - 1]?.status ?? null, progress: prog?.count ?? 0 },
      monthPercent: last30.length ? Math.round((last30.filter((d) => d.status === 'DONE').length / last30.length) * 100) : 0,
      week: days.slice(-7),
    };
  }
  /** K.2: re-times every anchored task and refreshes today's score. */
  private async replan(uid: string) {
    await rebuildPlan(this.db, uid);
    const { today } = await this.days.ctx(uid);
    await this.days.recompute(uid, today);
  }

  @Feature('core.today') @Post('tasks') async addTask(@Uid() uid: string, @Body() b: Record<string, any>) {
    need(b, 'title');
    const { today } = await this.days.ctx(uid);
    const title = typeof b.title === 'string' ? { en: b.title, bn: b.title } : b.title;
    const row = await this.db.userTask.create({
      data: {
        userId: uid, title, category: b.category ?? 'CUSTOM', timeOfDay: b.timeOfDay ?? 'ANY', time: b.time ?? null, anchor: b.time ? 'CLOCK' : null,
        weight: Math.min(10, Math.max(1, Number(b.weight ?? 5))), icon: b.icon ?? 'check', rrule: b.rrule ?? 'FREQ=DAILY',
        startDate: toDate(b.startDate ?? today), ...CoreController.modeOf(b), remind: b.remind !== false,
      },
    });
    await this.days.recompute(uid, today);
    return row;
  }
  @Feature('core.today') @Patch('tasks/:id') async patchTask(@Uid() uid: string, @Param('id') id: string, @Body() b: Record<string, any>) {
    const d: Record<string, any> = pick(b, ['title', 'category', 'timeOfDay', 'time', 'weight', 'icon', 'rrule', 'active', 'remind']);
    if (typeof d.title === 'string') d.title = { en: d.title, bn: d.title };
    if (b.mode !== undefined) Object.assign(d, CoreController.modeOf(b));
    // A time picked by hand stays where the person put it (K.2).
    if (d.time !== undefined) Object.assign(d, { anchor: 'CLOCK', offsetMin: 0 });
    // Pausing switches a task off without removing it; it comes back unchanged when switched on.
    if (b.paused !== undefined) Object.assign(d, { paused: !!b.paused, active: !b.paused });
    const r = await this.db.userTask.updateMany({ where: { id, userId: uid }, data: d });
    if (!r.count) throw new NotFoundException('Task not found');
    return this.db.userTask.findUnique({ where: { id } });
  }
  static modeOf(b: Record<string, any>) {
    const mode = ['TAP', 'TIMER', 'COUNT'].includes(b.mode) ? b.mode : 'TAP';
    const target = mode === 'TAP' ? null : Math.min(mode === 'TIMER' ? 600 : 100, Math.max(1, Math.round(Number(b.target) || (mode === 'TIMER' ? 10 : 8))));
    return { mode, target };
  }
  /** COUNT tasks (Figma 14, "8 glasses"): add to today's count; it is marked done when the target is reached. */
  @Feature('core.today') @Post('tasks/:id/progress') async progress(@Uid() uid: string, @Param('id') id: string, @Body() b: Record<string, any>) {
    const { today } = await this.days.ctx(uid);
    const date = DATE_RE.test(b?.date ?? '') && b.date <= today ? b.date : today;
    const task = await this.db.userTask.findFirst({ where: { id, userId: uid } });
    if (!task) throw new NotFoundException('Task not found');
    const key = { userTaskId_date: { userTaskId: id, date: toDate(date) } };
    const old = await this.db.taskProgress.findUnique({ where: key });
    const target = task.target ?? 1;
    const progress = Math.max(0, Math.min(target, (old?.count ?? 0) + Math.round(Number(b?.add ?? 1))));
    await this.db.taskProgress.upsert({ where: key, create: { userId: uid, userTaskId: id, date: toDate(date), count: progress }, update: { count: progress } });
    const done = (await this.db.taskLog.findUnique({ where: key }))?.status === 'DONE';
    const out = progress >= target ? (done ? null : await this.days.log(uid, id, date, 'DONE')) : done ? await this.days.log(uid, id, date, 'PENDING') : null;
    return { ...(out ?? {}), progress, target };
  }
  @Feature('core.today') @Delete('tasks/:id') async removeTask(@Uid() uid: string, @Param('id') id: string) {
    await this.db.userTask.updateMany({ where: { id, userId: uid }, data: { active: false, paused: false } });
    return { ok: true };
  }
  /** Tick, rest, move or undo a task. Safe to send again: the phone replays these after being offline. */
  @Feature('core.today') @Post('tasks/:id/log') async log(@Uid() uid: string, @Param('id') id: string, @Body() b: Record<string, any>) {
    const { today } = await this.days.ctx(uid);
    const date = b?.date ?? today;
    if (!DATE_RE.test(date) || date > addDays(today, 1)) throw new BadRequestException('Bad date');
    const status = ['DONE', 'RESTED', 'MOVED', 'PENDING'].includes(b?.status) ? b.status : 'DONE';
    const out = await this.days.log(uid, id, date, status);
    if (status === 'MOVED') {
      const t = await this.db.userTask.findUnique({ where: { id } });
      if (t) await this.db.todo.create({ data: { userId: uid, title: (t.title as L).en, dueDate: toDate(addDays(date, 1)), countsToScore: true } });
    }
    return out;
  }

  /** Figma P02: rest today with a streak freeze, so the streak does not break. Uses one of this month's freezes. */
  @Feature('core.history') @Post('streak/freeze') async useFreeze(@Uid() uid: string) {
    const { today } = await this.days.ctx(uid);
    const st = await this.days.stats(uid, today);
    if (st.frozenToday) return st;
    if (st.freezesLeft <= 0) throw new BadRequestException('No freeze days left this month');
    const prof = await this.db.profile.findUnique({ where: { userId: uid }, select: { settings: true } });
    const settings = { ...((prof?.settings as Record<string, unknown>) ?? {}) };
    const list = ((settings.freezeDays as string[]) ?? []).filter((d) => d >= addDays(today, -62));
    settings.freezeDays = [...list, today];
    if (prof) await mergeSettings(this.db, uid, { freezeDays: settings.freezeDays });
    else await this.db.profile.create({ data: { userId: uid, settings: settings as object } });
    return this.days.stats(uid, today);
  }
  @Feature('core.history') @Get('days') async history(@Uid() uid: string, @Query('from') from?: string, @Query('to') to?: string) {
    const { today } = await this.days.ctx(uid);
    const end = to ?? today;
    return { days: await this.days.range(uid, from ?? addDays(end, -29), end), ...(await this.days.stats(uid, today)) };
  }
  /** Report tab (Figma 48): average score, best streak, share of planned tasks done, score trend and per-module completion. */
  @Feature('core.history') @Get('insights') async insights(@Uid() uid: string, @Query('range') range = 'month') {
    const { today } = await this.days.ctx(uid);
    const span = range === 'week' ? 7 : range === 'year' ? 365 : 30;
    const from = addDays(today, -(span - 1));
    const prevFrom = addDays(from, -span);
    const [rows, prev, tasks, logs] = await Promise.all([
      this.days.range(uid, from, today), this.days.range(uid, prevFrom, addDays(from, -1)),
      this.db.userTask.findMany({ where: { userId: uid, active: true }, select: { id: true, category: true, rrule: true, startDate: true } }),
      this.db.taskLog.findMany({ where: { userId: uid, date: { gte: toDate(from), lte: toDate(today) }, status: 'DONE' }, select: { userTaskId: true } }),
    ]);
    const avg = (xs: { score: number }[]) => (xs.length ? Math.round(xs.reduce((s, r) => s + r.score, 0) / xs.length) : 0);
    // Best run of days with at least one task done inside the range.
    const byDate = new Map(rows.map((r) => [r.date, r]));
    let best = 0, run = 0;
    for (let i = 0; i < span; i++) { if ((byDate.get(addDays(from, i))?.done ?? 0) > 0) best = Math.max(best, ++run); else run = 0; }
    const done = rows.reduce((s, r) => s + r.done, 0), total = rows.reduce((s, r) => s + r.total, 0);
    // Trend: one point per day (week, month) or per week (year).
    const bucket = range === 'year' ? 7 : 1;
    const trend: { date: string; score: number }[] = [];
    for (let i = 0; i < span; i += bucket) {
      const part = Array.from({ length: bucket }, (_, k) => byDate.get(addDays(from, i + k))).filter((x): x is NonNullable<typeof x> => !!x);
      if (part.length) trend.push({ date: addDays(from, i), score: avg(part) });
    }
    // Per module: done logs over planned occurrences of each category's tasks.
    const cat = new Map(tasks.map((t) => [t.id, t.category as string]));
    const planned = new Map<string, number>(), got = new Map<string, number>();
    for (const t of tasks) {
      const start = dstr(t.startDate);
      for (let i = 0; i < span; i++) { const d = addDays(from, i); if (ruleMatches(t.rrule, start, d)) planned.set(t.category, (planned.get(t.category) ?? 0) + 1); }
    }
    for (const g of logs) { const c = cat.get(g.userTaskId); if (c) got.set(c, (got.get(c) ?? 0) + 1); }
    const modules = [...planned.entries()].filter(([, p]) => p > 0)
      .map(([k, p]) => ({ key: k, percent: Math.min(100, Math.round(((got.get(k) ?? 0) / p) * 100)) }))
      .sort((a, b) => b.percent - a.percent);
    return { range, from, to: today, avgScore: avg(rows), prevAvg: avg(prev), change: avg(rows) - avg(prev), bestStreak: best, donePercent: total ? Math.round((done / total) * 100) : 0, trend, modules };
  }
  @Feature('core.history') @Get('days/:date') async day(@Uid() uid: string, @Param('date') date: string) {
    const tasks = await this.days.tasks(uid, date);
    const sum = await this.db.daySummary.findUnique({ where: { userId_date: { userId: uid, date: toDate(date) } } });
    return { date, tasks, ...DayService.score(tasks), closed: sum?.closed ?? false, feel: sum?.feel ?? null, note: sum?.note ?? null };
  }
  @Feature('core.score') @Post('days/:date/close') async close(@Uid() uid: string, @Param('date') date: string, @Body() b: Record<string, any>) {
    await this.days.recompute(uid, date);
    const row = await this.db.daySummary.update({
      where: { userId_date: { userId: uid, date: toDate(date) } }, data: { closed: true, feel: b?.feel ?? null, note: b?.note ?? null },
    });
    return { ...row, date };
  }

  // ---- Home -----------------------------------------------------------------------------------------------------

  @Feature('core.today') @Get('home') async home(@Uid() uid: string) {
    const { user, profile, today } = await this.days.ctx(uid);
    const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: profile.timezone, hour: '2-digit', hour12: false }).format(new Date()));
    const nowHm = new Intl.DateTimeFormat('en-GB', { timeZone: profile.timezone, hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date());
    const weekStart = addDays(today, -((dow(today) + 1) % 7)); // weeks start on Saturday
    const [tasks, stats, week, water, study, spent, mood, enrollment, unread, summary, weather, survey] = await Promise.all([
      this.days.tasks(uid, today), this.days.stats(uid, today), this.days.range(uid, addDays(today, -6), addDays(weekStart, 6)),
      this.db.waterLog.findUnique({ where: { userId_date: { userId: uid, date: toDate(today) } } }),
      this.db.studySession.aggregate({ where: { userId: uid, date: toDate(today) }, _sum: { minutes: true } }),
      this.db.transaction.aggregate({ where: { userId: uid, date: toDate(today), type: 'EXPENSE' }, _sum: { amount: true } }),
      this.db.moodLog.findFirst({ where: { userId: uid, date: toDate(today) }, orderBy: { createdAt: 'desc' } }),
      this.db.programEnrollment.findFirst({ where: { userId: uid, status: 'ACTIVE' }, orderBy: { createdAt: 'desc' } }),
      this.db.notification.count({ where: { userId: uid, readAt: null } }),
      this.db.daySummary.findUnique({ where: { userId_date: { userId: uid, date: toDate(today) } } }),
      this.db.appConfig.findUnique({ where: { key: 'weather' } }),
      this.db.surveyAnswer.count({ where: { userId: uid } }),
    ]);
    const dhikr = (await this.db.userBadgeContext.findUnique({ where: { userId_code: { userId: uid, code: 'DHIKR' } } }))?.context as any;
    const score = DayService.score(tasks);
    const pending = tasks.filter((t) => t.status === 'PENDING');
    const nextUp = pending.find((t) => (t.time ?? '99:99') >= nowHm) ?? pending[0] ?? null;
    const groups: Record<string, DayTask[]> = { MORNING: [], AFTERNOON: [], EVENING: [] };
    for (const t of tasks) groups[GROUP[t.timeOfDay] ?? 'MORNING'].push(t);
    const faith = tasks.filter((t) => t.category === 'FAITH');
    const faithDone = faith.filter((t) => t.status === 'DONE').length;
    const dayNo = enrollment ? Math.max(1, Math.round((toDate(today).getTime() - enrollment.startDate.getTime()) / 86_400_000) + 1) : 0;
    const taka = Number(spent._sum.amount ?? 0);
    const mins = study._sum.minutes ?? 0;
    const glasses = water?.glasses ?? 0; const goal = water?.goal ?? 8;
    const byDate = new Map(week.map((r) => [r.date, r]));
    const past7 = week.filter((r) => r.date <= today);
    return {
      date: today, name: user.nickname || user.name.split(' ')[0], partOfDay: hour < 4 ? 'NIGHT' : hour < 12 ? 'MORNING' : hour < 17 ? 'AFTERNOON' : hour < 20 ? 'EVENING' : 'NIGHT',
      ...score, closed: summary?.closed ?? false, ...stats, unread,
      weather: weather?.value ?? null, mood: mood?.mood ?? null,
      water: { glasses, goal }, faith: { done: faithDone, total: faith.length, follow: followsFaith(profile.religionCode, profile.settings) }, dhikrToday: dhikr?.day === today ? dhikr.today ?? 0 : 0,
      // The last 7 days that have a score, the same figure the Report tab shows.
      avg7: past7.length ? Math.round(past7.reduce((s, r) => s + r.score, 0) / past7.length) : null,
      week: Array.from({ length: 7 }, (_, i) => { const d = addDays(weekStart, i); return { date: d, score: d <= today ? byDate.get(d)?.score ?? (d === today ? score.score : null) : null, today: d === today }; }),
      nextUp, companion: await this.pickMessage(uid, hour < 17 ? 'MORNING' : 'NIGHT', user.name, score.score, stats.streak, nextUp, profile.religionCode),
      groups,
      tiles: [
        { key: 'FAITH', route: '/faith', image: 'mosque', sub: l(`${faithDone} of ${faith.length} done`, `${bn(faith.length)}টির মধ্যে ${bn(faithDone)}টি`) },
        { key: 'FITNESS', route: '/fitness', image: 'art-plank', sub: enrollment ? l(`Day ${dayNo} · ${enrollment.minutes} min`, `দিন ${bn(dayNo)} · ${bn(enrollment.minutes)} মিনিট`) : l('Start a program', 'একটি প্রোগ্রাম শুরু করুন') },
        { key: 'FOOD', route: '/food', image: 'riceveg', sub: l(`${glasses} of ${goal} glasses`, `${bn(goal)} গ্লাসের ${bn(glasses)}টি`) },
        { key: 'STUDY', route: '/study', image: 'art-study', sub: l(`${mins} min today`, `আজ ${bn(mins)} মিনিট`) },
        { key: 'MONEY', route: '/finance', image: 'money', sub: l(`৳ ${taka.toLocaleString('en-US')} spent`, `৳ ${bn(taka.toLocaleString('en-US'))} খরচ`) },
        { key: 'MIND', route: '/mind', image: 'art-calm', sub: mood ? l('Checked in today', 'আজ জানানো হয়েছে') : l('Check in', 'মন কেমন?') },
      ],
      survey: { day: Math.min(14, survey + 1), total: 14, done: survey >= 14 },
      ...(await this.phase2(uid, today, user)),
    };
  }

  /** The festival that colours today (own faith or a national day), with the admin's greeting and accent. */
  private async festival(uid: string, today: string) {
    if (!(await this.features.isOn(uid, 'home.festival'))) return null;
    const day = toDate(today);
    const [rows, profile, cfg] = await Promise.all([
      this.db.festival.findMany({ where: { date: { lte: day }, OR: [{ endDate: { gte: day } }, { endDate: null, date: day }] } }),
      this.db.profile.findUnique({ where: { userId: uid }, select: { religionCode: true } }),
      this.db.appConfig.findUnique({ where: { key: 'festival.accents' } }),
    ]);
    return festivalToday(rows as FestRow[], profile?.religionCode, today, (cfg?.value as Record<string, Accent>) ?? FESTIVAL_ACCENTS);
  }

  /** Phase 2 bits for Home: identity line, circles, Ramadan banner, recovery mode and the day's safety level. */
  private async phase2(uid: string, today: string, user: { recoveryUntil: Date | null; easyMode: boolean; coachStyle: string }) {
    const [identity, circles, ramadan, decision, hp, life] = await Promise.all([
      this.db.identityStatement.findFirst({ where: { userId: uid }, orderBy: { order: 'asc' } }),
      this.db.circleMember.findMany({ where: { userId: uid, status: 'ACTIVE' }, include: { circle: { select: { id: true, name: true, emoji: true } } } }),
      this.db.festival.findFirst({ where: { mode: 'RAMADAN', kind: 'SEASON', date: { lte: toDate(today) }, endDate: { gte: toDate(today) } } }),
      this.db.planDecision.findUnique({ where: { userId_date: { userId: uid, date: toDate(today) } } }),
      this.db.healthProfile.findUnique({ where: { userId: uid }, select: { sick: true } }),
      this.db.lifeAnalysis.findFirst({ where: { userId: uid, approvedAt: { not: null } }, select: { id: true } }),
    ]);
    return {
      // M46: false until the person has approved a life-analysis routine (Home offers to finish the life questions).
      lifePlan: !!life,
      identity: identity?.text ?? null, circles: circles.map((c) => c.circle), easyMode: user.easyMode, coachStyle: user.coachStyle,
      ramadan: ramadan ? { day: Math.round((toDate(today).getTime() - ramadan.date.getTime()) / 86_400_000) + 1 } : null,
      recoveryUntil: user.recoveryUntil && dstr(user.recoveryUntil) >= today ? dstr(user.recoveryUntil) : null,
      safety: decision?.safetyLevel ?? null, sick: hp?.sick ?? false,
      // M52 H.4: the trip day, for the travel-mode banner on Home.
      festival: await this.festival(uid, today),
      trip: await tripFor(this.db, uid, today).then((t) => (t ? { id: t.id, title: t.title, destination: t.destination, day: t.day, days: t.days, tz: t.tz ?? null } : null)),
    };
  }

  async pickMessage(uid: string, moment: string, name: string, score: number, streak: number, next: DayTask | null, religion: string | null) {
    const rows = await this.db.messageTemplate.findMany({ where: { moment, isActive: true, OR: [{ religionCode: null }, { religionCode: religion ?? '-' }] } });
    if (!rows.length) return null;
    // Stable for the day: the same message is shown each time Home opens on that date.
    const seed = [...`${uid}${todayStr()}${moment}`].reduce((s, c) => (s * 31 + c.charCodeAt(0)) >>> 0, 7);
    const pool = rows.flatMap((r) => Array(Math.max(1, r.weight)).fill(r));
    const m = pool[seed % pool.length];
    const nextTitle = (next?.title ?? { en: '', bn: '' }) as L;
    const first = name.split(' ')[0];
    return {
      id: m.id, moment, tone: m.tone,
      body: { en: fill(m.body as L, { name: first, score: String(score), streak: String(streak), nextTask: nextTitle.en }).en, bn: fill(m.body as L, { name: first, score: bn(score), streak: bn(streak), nextTask: nextTitle.bn }).bn },
    };
  }

  // ---- Inbox, achievements, lessons, survey ---------------------------------------------------------------------

  @Feature('core.notifications') @Get('notifications') notifications(@Uid() uid: string) {
    return this.db.notification.findMany({ where: { userId: uid }, orderBy: { createdAt: 'desc' }, take: 60 });
  }
  @Feature('core.notifications') @Post('notifications/read') async read(@Uid() uid: string, @Body() b: Record<string, any>) {
    await this.db.notification.updateMany({ where: { userId: uid, readAt: null, ...(b?.id ? { id: b.id } : {}) }, data: { readAt: new Date() } });
    return { ok: true };
  }

  @Feature('social.badges') @Get('achievements') async achievements(@Uid() uid: string) {
    const [all, mine] = await Promise.all([this.db.achievement.findMany({ orderBy: { sortOrder: 'asc' } }), this.db.userAchievement.findMany({ where: { userId: uid } })]);
    const got = new Map(mine.map((m) => [m.code, m.earnedAt]));
    return all.map((a) => ({ ...a, earned: got.has(a.code), earnedAt: got.get(a.code) ?? null }));
  }

  @Feature('onboarding.firstWeek') @Get('lessons/today') async lesson(@Uid() uid: string) {
    const all = await this.db.dailyLesson.findMany({ where: { status: 'PUBLISHED' }, orderBy: { day: 'asc' } });
    if (!all.length) return null;
    const { today } = await this.days.ctx(uid);
    const idx = Math.floor(toDate(today).getTime() / 86_400_000) % all.length;
    const done = await this.db.lessonDone.findUnique({ where: { userId_lessonId: { userId: uid, lessonId: all[idx].id } } });
    return { ...all[idx], done: !!done };
  }
  @Feature('onboarding.firstWeek') @Post('lessons/:id/done') async lessonDone(@Uid() uid: string, @Param('id') id: string) {
    await this.db.lessonDone.upsert({ where: { userId_lessonId: { userId: uid, lessonId: id } }, create: { userId: uid, lessonId: id }, update: {} });
    return { ok: true, points: 5 };
  }

  @Feature('onboarding.survey') @Get('survey/today') async survey(@Uid() uid: string) {
    const answered = await this.db.surveyAnswer.findMany({ where: { userId: uid } });
    const q = await this.db.surveyQuestion.findFirst({ where: { id: { notIn: answered.map((a) => a.questionId) } }, orderBy: { day: 'asc' } });
    return { day: Math.min(14, answered.length + 1), total: 14, done: !q, question: q };
  }
  @Feature('onboarding.survey') @Post('survey/:id') async answer(@Uid() uid: string, @Param('id') id: string, @Body() b: Record<string, any>) {
    need(b, 'value');
    await this.db.surveyAnswer.upsert({ where: { userId_questionId: { userId: uid, questionId: id } }, create: { userId: uid, questionId: id, value: b.value }, update: { value: b.value } });
    const n = await this.db.surveyAnswer.count({ where: { userId: uid } });
    await this.db.profile.update({ where: { userId: uid }, data: { surveyDay: Math.min(14, n + 1) } });
    return this.survey(uid);
  }

  /** Friday review (or the review day of the user's tradition): the last 7 days in one page. */
  @Feature('ai.weeklyReflection') @Get('review/weekly') async review(@Uid() uid: string) {
    const { today } = await this.days.ctx(uid);
    const from = addDays(today, -6);
    const [days, logs, moods, spent, stats] = await Promise.all([
      this.days.range(uid, from, today),
      this.db.taskLog.findMany({ where: { userId: uid, status: 'DONE', date: { gte: toDate(from), lte: toDate(today) } }, include: { task: true } }),
      this.db.moodLog.findMany({ where: { userId: uid, date: { gte: toDate(from), lte: toDate(today) } } }),
      this.db.transaction.aggregate({ where: { userId: uid, type: 'EXPENSE', date: { gte: toDate(from), lte: toDate(today) } }, _sum: { amount: true } }),
      this.days.stats(uid, today),
    ]);
    const byCat: Record<string, number> = {};
    for (const x of logs) byCat[x.task.category] = (byCat[x.task.category] ?? 0) + 1;
    const best = [...days].sort((a, b) => b.score - a.score)[0] ?? null;
    return {
      from, to: today, days, avgScore: days.length ? Math.round(days.reduce((s, d) => s + d.score, 0) / days.length) : 0,
      tasksDone: logs.length, byCategory: byCat, bestDay: best, avgMood: moods.length ? Number((moods.reduce((s, m) => s + m.mood, 0) / moods.length).toFixed(1)) : null,
      spent: spent._sum.amount ?? 0, ...stats,
    };
  }
}
export { dstr };

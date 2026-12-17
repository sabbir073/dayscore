/**
 * Phase 4 gap fixes (M41-M44): the "why" card, sick check, daily hadith, Islamic articles with check questions,
 * prayer alerts and extra prayers, circle helpers (who needs help, reschedule, festival light plan), friend examples.
 */
import { BadRequestException, Body, Controller, ForbiddenException, Get, Injectable, NotFoundException, OnModuleDestroy, OnModuleInit, Param, Post, Put, Query } from '@nestjs/common';
import { L, addDays, dstr, need, toDate, todayStr, Uid } from './common';
import { Db } from './db';
import { DayService } from './days';
import { Feature } from './features';

const cfg = async (db: Db, key: string) => ((await db.appConfig.findUnique({ where: { key } }))?.value ?? {}) as any;
const PRAYERS = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
const EXTRA: Record<string, string> = { tahajjud: 'tpl_tahajjud', ishraq: 'tpl_ishraq', duha: 'tpl_duha' };

@Controller()
export class P4Controller {
  constructor(private db: Db, private days: DayService) {}

  // ---- 11.3 one-tap "why" on every task --------------------------------------------------------------------------------------
  @Feature('core.today') @Get('tasks/:id/why') async why(@Uid() uid: string, @Param('id') id: string) {
    const t = await this.db.userTask.findFirst({ where: { id, userId: uid } });
    if (!t) throw new NotFoundException('Task not found');
    const lines: { kind: string; text: L }[] = [];
    const tpl = t.templateId ? await this.db.taskTemplate.findUnique({ where: { id: t.templateId } }) : null;
    if (tpl?.why) lines.push({ kind: 'TEMPLATE', text: tpl.why as L });
    if (t.circleId) {
      const c = await this.db.circle.findUnique({ where: { id: t.circleId }, select: { name: true, emoji: true } });
      if (c) lines.push({ kind: 'CIRCLE', text: { en: `Part of your circle plan: ${c.emoji} ${c.name}.`, bn: `আপনার সার্কেলের প্ল্যানের অংশ: ${c.emoji} ${c.name}।` } });
    }
    if (t.enrollmentId) {
      const e = await this.db.programEnrollment.findUnique({ where: { id: t.enrollmentId } });
      const p = e ? await this.db.program.findUnique({ where: { id: e.programId }, select: { title: true } }) : null;
      if (p) { const ti = p.title as L; lines.push({ kind: 'PROGRAM', text: { en: `From your program “${ti.en}”.`, bn: `আপনার প্রোগ্রাম “${ti.bn}” থেকে।` } }); }
    }
    if (t.routineId) {
      const r = await this.db.guidedRoutine.findUnique({ where: { id: t.routineId }, select: { summary: true } });
      if (r?.summary) lines.push({ kind: 'BENEFIT', text: r.summary as L });
    }
    if (t.adjusted) lines.push({ kind: 'ADJUSTED', text: { en: 'Adjusted for you from your health profile.', bn: 'আপনার স্বাস্থ্য প্রোফাইল অনুযায়ী আপনার জন্য বদলানো হয়েছে।' } });
    if (!lines.some((x) => x.kind === 'TEMPLATE' || x.kind === 'BENEFIT')) {
      const byCat = await cfg(this.db, 'whyByCategory');
      if (byCat[t.category]) lines.unshift({ kind: 'CATEGORY', text: byCat[t.category] });
    }
    return { taskId: id, title: t.title, category: t.category, weight: t.weight, lines };
  }

  // ---- 4.15 sick check before exercise or recovery routines --------------------------------------------------------------------
  /** Fever, pain or dizziness means rest today: exercise tasks freeze (no score lost). Chest pain or breathlessness means see a doctor now. */
  @Feature('health.sickMode') @Post('health/sick-check') async sickCheck(@Uid() uid: string, @Body() b: { fever?: boolean; pain?: boolean; dizzy?: boolean; chest?: boolean; breath?: boolean }) {
    const urgent = !!(b.chest || b.breath);
    const rest = urgent || !!(b.fever || b.pain || b.dizzy);
    if (rest) await this.db.healthProfile.upsert({ where: { userId: uid }, create: { userId: uid, sick: true, sickSince: new Date() }, update: { sick: true, sickSince: new Date() } });
    if (rest) { const { today } = await this.days.ctx(uid); await this.days.recompute(uid, today); }
    return {
      go: !rest, rest, urgent,
      message: urgent
        ? { en: 'Chest pain or trouble breathing needs a doctor now. Please stop and call for help (999).', bn: 'বুকে ব্যথা বা শ্বাসকষ্ট হলে এখনই ডাক্তার দেখান। থামুন এবং সাহায্য চান (৯৯৯)।' }
        : rest
          ? { en: 'Rest today. Exercise tasks are paused and your score is not cut. Drink water and sleep well.', bn: 'আজ বিশ্রাম নিন। ব্যায়ামের কাজ থেমে আছে, স্কোর কাটা যাবে না। পানি পান করুন, ভালো ঘুমান।' }
          : { en: 'Good to go. Stop if anything hurts.', bn: 'শুরু করতে পারেন। কোথাও ব্যথা হলে থামুন।' },
    };
  }

  // ---- 7.5 daily hadith + searchable collection ---------------------------------------------------------------------------------
  @Feature('faith.hadith') @Get('hadith/today') async hadithToday(@Uid() uid: string) {
    const { today } = await this.days.ctx(uid);
    const all = await this.db.hadith.findMany({ where: { status: { in: ['PUBLISHED', 'REVIEW'] } }, orderBy: { sortOrder: 'asc' } });
    if (!all.length) return null;
    const h = all[Math.floor(toDate(today).getTime() / 86_400_000) % all.length];
    return { ...h, pendingReview: h.status !== 'PUBLISHED' };
  }
  @Feature('faith.hadith') @Get('hadith') async hadithList(@Query('q') q?: string, @Query('topic') topic?: string) {
    const rows = await this.db.hadith.findMany({ where: { status: { in: ['PUBLISHED', 'REVIEW'] }, ...(topic ? { topic } : {}) }, orderBy: { sortOrder: 'asc' } });
    const term = (q ?? '').trim().toLowerCase();
    const hit = term ? rows.filter((h) => JSON.stringify([h.text, h.narrator, h.collection, h.number, h.topic]).toLowerCase().includes(term)) : rows;
    return { topics: [...new Set(rows.map((h) => h.topic))], rows: hit.map((h) => ({ ...h, pendingReview: h.status !== 'PUBLISHED' })) };
  }

  // ---- 7.18 Islamic articles and check questions ------------------------------------------------------------------------------
  @Feature('faith.learn') @Get('faith/articles') async faithArticles() {
    const rows = await this.db.selfCareArticle.findMany({ where: { area: 'ISLAM', status: { in: ['PUBLISHED', 'REVIEW'] } }, orderBy: { sortOrder: 'asc' } });
    return rows.map((a) => ({ ...a, pendingReview: a.status !== 'PUBLISHED' }));
  }
  @Feature('programs.player') @Get('routines/:slug/check') async check(@Param('slug') slug: string) {
    const all = await cfg(this.db, 'learnChecks');
    return (all[slug] ?? []).map((q: any, i: number) => ({ i, q: q.q, options: q.options }));
  }
  @Feature('programs.player') @Post('routines/:slug/check') async answer(@Param('slug') slug: string, @Body() b: { answers: number[] }) {
    const qs = (await cfg(this.db, 'learnChecks'))[slug] ?? [];
    const res = qs.map((q: any, i: number) => ({ i, ok: b.answers?.[i] === q.answer, answer: q.answer }));
    return { correct: res.filter((r: any) => r.ok).length, of: qs.length, results: res };
  }

  // ---- 7.1 + 7.2 prayer alerts and extra prayers ------------------------------------------------------------------------------
  @Feature('faith.adhan') @Get('me/prayer-alerts') async alerts(@Uid() uid: string) {
    const [u, c] = await Promise.all([this.db.user.findUniqueOrThrow({ where: { id: uid }, select: { prayerAlerts: true } }), cfg(this.db, 'prayerAlerts')]);
    const mine = (u.prayerAlerts ?? {}) as any;
    const tasks = await this.db.userTask.findMany({ where: { userId: uid, templateId: { in: Object.values(EXTRA) }, active: true }, select: { templateId: true } });
    const on = new Set(tasks.map((t) => t.templateId));
    return {
      prayers: Object.fromEntries(PRAYERS.map((p) => [p, { ...(c.defaults?.[p] ?? { mode: 'SOUND', sound: 'adhan', offset: 0 }), ...(mine[p] ?? {}) }])),
      extra: Object.fromEntries(Object.entries(EXTRA).map(([k, id]) => [k, on.has(id)])),
      sounds: c.sounds ?? [], modes: c.modes ?? ['SOUND', 'VIBRATE', 'SILENT'], offsets: c.offsets ?? [0], adhanAnswer: mine.adhanAnswer ?? true,
    };
  }
  @Feature('faith.adhan') @Put('me/prayer-alerts') async setAlerts(@Uid() uid: string, @Body() b: { prayers?: Record<string, { mode?: string; sound?: string; offset?: number }>; extra?: Record<string, boolean>; adhanAnswer?: boolean }) {
    const u = await this.db.user.findUniqueOrThrow({ where: { id: uid }, select: { prayerAlerts: true } });
    const next = { ...((u.prayerAlerts ?? {}) as any) };
    for (const p of PRAYERS) {
      const x = b.prayers?.[p];
      if (!x) continue;
      next[p] = { ...(next[p] ?? {}), ...(x.mode && ['SOUND', 'VIBRATE', 'SILENT'].includes(x.mode) ? { mode: x.mode } : {}), ...(x.sound ? { sound: String(x.sound).slice(0, 30) } : {}), ...(x.offset != null ? { offset: Math.max(-60, Math.min(60, Math.round(Number(x.offset)) || 0)) } : {}) };
    }
    if (b.adhanAnswer != null) next.adhanAnswer = !!b.adhanAnswer;
    await this.db.user.update({ where: { id: uid }, data: { prayerAlerts: next } });
    for (const [k, on] of Object.entries(b.extra ?? {})) {
      const tplId = EXTRA[k];
      if (!tplId) continue;
      const have = await this.db.userTask.findFirst({ where: { userId: uid, templateId: tplId } });
      if (on && !have) {
        const t = await this.db.taskTemplate.findUniqueOrThrow({ where: { id: tplId } });
        await this.db.userTask.create({ data: { userId: uid, templateId: tplId, title: t.title as any, category: t.category, timeOfDay: t.timeOfDay, time: t.time, weight: t.defaultWeight, icon: t.icon } });
      } else if (have) await this.db.userTask.update({ where: { id: have.id }, data: { active: !!on } });
    }
    return this.alerts(uid);
  }

  // ---- 2.23 circle helpers -------------------------------------------------------------------------------------------------------
  private async member(uid: string, circleId: string) {
    const m = await this.db.circleMember.findFirst({ where: { circleId, userId: uid, status: 'ACTIVE' }, include: { circle: true } });
    if (!m) throw new ForbiddenException('Not in this circle');
    return m;
  }

  /** Members who did none of their circle tasks for the last three days. Shown to everyone so they can cheer, never as a ranking. */
  @Feature('social.circles') @Get('circles/:id/help') async help(@Uid() uid: string, @Param('id') id: string) {
    await this.member(uid, id);
    const { today } = await this.days.ctx(uid);
    const from = addDays(today, -3);
    const members = await this.db.circleMember.findMany({ where: { circleId: id, status: 'ACTIVE', userId: { not: uid } } });
    const tasks = await this.db.userTask.findMany({ where: { circleId: id, active: true, userId: { in: members.map((m) => m.userId) } }, select: { id: true, userId: true } });
    const logs = await this.db.taskLog.findMany({ where: { userTaskId: { in: tasks.map((t) => t.id) }, date: { gte: toDate(from), lt: toDate(today) }, status: 'DONE' }, select: { userId: true } });
    const active = new Set(logs.map((x) => x.userId));
    const joinedLongEnough = members.filter((m) => dstr(m.joinedAt) <= from);
    const need = joinedLongEnough.filter((m) => tasks.some((t) => t.userId === m.userId) && !active.has(m.userId));
    const users = await this.db.user.findMany({ where: { id: { in: need.map((m) => m.userId) } }, select: { id: true, name: true, alias: true, avatarUrl: true } });
    return { days: 3, members: users.map((u: any) => ({ id: u.id, name: u.alias || u.name.split(' ')[0], avatarUrl: u.avatarUrl ?? null })) };
  }

  /** Leader moves one member's block to another time (night shift, exam), without changing the plan for everyone. */
  @Feature('social.circles.plan') @Post('circles/:id/reschedule') async reschedule(@Uid() uid: string, @Param('id') id: string, @Body() b: { userId: string; blockId: string; time?: string | null; skipDate?: string }) {
    need(b, 'userId', 'blockId');
    const me = await this.member(uid, id);
    if (me.role !== 'LEADER' && b.userId !== uid) throw new ForbiddenException('Only the leader can move another member’s block');
    const t = await this.db.userTask.findFirst({ where: { circleId: id, userId: b.userId, planBlockId: b.blockId, active: true } });
    if (!t) throw new NotFoundException('That member has no task for this block');
    if (b.skipDate) {
      await this.db.taskLog.upsert({ where: { userTaskId_date: { userTaskId: t.id, date: toDate(b.skipDate) } }, create: { userId: b.userId, userTaskId: t.id, date: toDate(b.skipDate), status: 'MOVED', points: 0 }, update: { status: 'MOVED', points: 0 } });
      await this.days.recompute(b.userId, b.skipDate);
    }
    if (b.time !== undefined) {
      if (b.time !== null && !/^\d{2}:\d{2}$/.test(b.time)) throw new BadRequestException('Time is HH:MM');
      await this.db.userTask.update({ where: { id: t.id }, data: { time: b.time, adjusted: { ...((t.adjusted as object) ?? {}), rescheduled: b.time, by: uid } } });
    }
    if (b.userId !== uid) await this.db.notification.create({ data: { userId: b.userId, kind: 'SOCIAL', title: { en: 'Your circle block was moved', bn: 'আপনার সার্কেলের সময় বদলানো হয়েছে' }, body: { en: `${me.circle.name}: ${b.time ? `now at ${b.time}` : 'skipped for that day'}.`, bn: `${me.circle.name}: ${b.time ? `এখন ${b.time}-এ` : 'সেদিনের জন্য বাদ'}।` } } });
    return { ok: true };
  }

  /** Festival light plan: during Eid or a holiday only the first two blocks stay; the rest pause and come back after. */
  @Feature('social.circles.plan') @Post('circles/:id/light') async light(@Uid() uid: string, @Param('id') id: string, @Body() b: { on: boolean; until?: string }) {
    const me = await this.member(uid, id);
    if (me.role !== 'LEADER') throw new ForbiddenException('Only the leader can switch the light plan');
    const plan = await this.db.circlePlan.findUnique({ where: { circleId: id }, include: { blocks: { orderBy: { order: 'asc' } } } });
    const keep = new Set((plan?.blocks ?? []).slice(0, 2).map((x) => x.id));
    const drop = (plan?.blocks ?? []).filter((x) => !keep.has(x.id)).map((x) => x.id);
    await this.db.userTask.updateMany({ where: { circleId: id, planBlockId: { in: drop } }, data: { active: !b.on } });
    const rules = { ...((me.circle.rules as object) ?? {}), light: b.on ? { until: b.until ?? null, since: dstr(new Date()) } : null };
    await this.db.circle.update({ where: { id }, data: { rules } });
    const members = await this.db.circleMember.findMany({ where: { circleId: id, status: 'ACTIVE', userId: { not: uid } } });
    if (members.length) await this.db.notification.createMany({ data: members.map((m) => ({ userId: m.userId, kind: 'SOCIAL', title: b.on ? { en: 'Light plan for the festival', bn: 'উৎসবের জন্য হালকা প্ল্যান' } : { en: 'Full plan is back', bn: 'পুরো প্ল্যান আবার চালু' }, body: { en: `${me.circle.name}: ${b.on ? 'only the first two blocks for now. Enjoy the days.' : 'all blocks are back.'}`, bn: `${me.circle.name}: ${b.on ? 'আপাতত শুধু প্রথম দুটি কাজ। দিনগুলো উপভোগ করুন।' : 'সব কাজ আবার চালু।'}` } })) });
    return { ok: true, light: rules.light, paused: drop.length };
  }

  // ---- 2.31 friend examples: the person can switch them off; after two dismissals they go anonymous for 14 days ----------------
  @Feature('core.today') @Post('me/examples/dismiss') async dismiss(@Uid() uid: string) {
    const u = await this.db.user.update({ where: { id: uid }, data: { exampleDismissals: { increment: 1 } } });
    if (u.exampleDismissals >= 2) await this.db.user.update({ where: { id: uid }, data: { exampleAnonUntil: new Date(Date.now() + 14 * 86_400_000), exampleDismissals: 0 } });
    return { ok: true };
  }
}

/**
 * 2.31 + 2.33: evening friend-example and buddy comparison messages. At most one a day per person, only names of people who
 * allowed it, wording follows the reader's coaching style. The gap is shown only inside the app (the in-app inbox), never in a push.
 */
@Injectable()
export class P4Jobs implements OnModuleInit, OnModuleDestroy {
  private timer?: NodeJS.Timeout;
  constructor(private db: Db, private days: DayService) {}
  onModuleInit() { if (process.env.NODE_ENV !== 'test') this.timer = setInterval(() => this.hourly().catch(() => undefined), 3_600_000); }
  onModuleDestroy() { if (this.timer) clearInterval(this.timer); }

  async hourly(now = new Date()) {
    const examples = await this.friendExamples(now);
    const links = now.getUTCHours() === 20 ? await this.checkLinks() : 0;
    return { examples, links };
  }

  /** Copy for one comparison message by coaching style. Exported for the rule tests. */
  static exampleCopy(style: string, o: { name: string | null; task: L; gap: number }, push = false): L {
    const t = o.task;
    if (!o.name || style === 'GENTLE' || style === 'SOFT') return { en: `Someone in your circle finished “${t.en}” today. You can too, even a short version.`, bn: `আপনার সার্কেলের একজন আজ “${t.bn}” শেষ করেছেন। আপনিও পারবেন, ছোট করে হলেও।` };
    if (style === 'DIRECT' || push) return { en: `${o.name} finished “${t.en}”. Your turn: start it now.`, bn: `${o.name} “${t.bn}” শেষ করেছেন। এবার আপনার পালা: এখনই শুরু করুন।` };
    return { en: `${o.name} finished “${t.en}”. You are ${o.gap} task${o.gap === 1 ? '' : 's'} behind today. Start it now.`, bn: `${o.name} “${t.bn}” শেষ করেছেন। আজ আপনি ${o.gap}টি কাজ পিছিয়ে। এখনই শুরু করুন।` };
  }

  async friendExamples(now = new Date()) {
    const members = await this.db.circleMember.findMany({ where: { status: 'ACTIVE' }, select: { circleId: true, userId: true, buddyId: true } });
    const byCircle = new Map<string, typeof members>();
    for (const m of members) byCircle.set(m.circleId, [...(byCircle.get(m.circleId) ?? []), m]);
    const userIds = [...new Set(members.map((m) => m.userId))];
    const users = new Map((await this.db.user.findMany({ where: { id: { in: userIds } }, select: { id: true, name: true, alias: true, coachStyle: true, allowAsExample: true, exampleAnonUntil: true, profile: { select: { timezone: true } } } })).map((u) => [u.id, u]));
    let sent = 0;
    for (const uid of userIds) {
      const u = users.get(uid)!;
      const tz = u.profile?.timezone ?? 'Asia/Dhaka';
      const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', hour12: false }).format(now));
      if (hour !== 18) continue;
      const today = todayStr(tz, now);
      if (await this.db.notification.count({ where: { userId: uid, kind: 'EXAMPLE', createdAt: { gte: new Date(now.getTime() - 20 * 3_600_000) } } })) continue;
      const mine = await this.db.userTask.findMany({ where: { userId: uid, active: true, circleId: { not: null } } });
      if (!mine.length) continue;
      const doneMine = new Set((await this.db.taskLog.findMany({ where: { userTaskId: { in: mine.map((t) => t.id) }, date: toDate(today), status: 'DONE' } })).map((l) => l.userTaskId));
      const pending = mine.filter((t) => !doneMine.has(t.id));
      if (!pending.length) continue;
      // Prefer the buddy, then anyone in the same circle who finished the same block and allowed being an example.
      let pick: { name: string | null; task: L } | null = null;
      for (const t of pending) {
        const peers = (byCircle.get(t.circleId!) ?? []).filter((m) => m.userId !== uid).sort((a, b) => (a.userId === members.find((m) => m.userId === uid && m.circleId === t.circleId)?.buddyId ? -1 : 0) - (b.userId === members.find((m) => m.userId === uid && m.circleId === t.circleId)?.buddyId ? -1 : 0));
        for (const p of peers) {
          const pt = await this.db.userTask.findFirst({ where: { userId: p.userId, circleId: t.circleId, planBlockId: t.planBlockId, active: true } });
          if (!pt || !(await this.db.taskLog.findFirst({ where: { userTaskId: pt.id, date: toDate(today), status: 'DONE' } }))) continue;
          const peer = users.get(p.userId)!;
          const anon = !peer.allowAsExample || (u.exampleAnonUntil && u.exampleAnonUntil > now);
          pick = { name: anon ? null : peer.alias || peer.name.split(' ')[0], task: t.title as L };
          break;
        }
        if (pick) break;
      }
      if (!pick) continue;
      const style = u.coachStyle ?? 'GENTLE';
      const soft = (await this.days.softToday(uid)) ? 'GENTLE' : style;
      await this.db.notification.create({ data: { userId: uid, kind: 'EXAMPLE', title: { en: 'Your circle today', bn: 'আজ আপনার সার্কেল' }, body: P4Jobs.exampleCopy(soft, { ...pick, gap: pending.length }) } });
      sent++;
    }
    return sent;
  }

  /** Nightly: check every video link still opens, so a dead link falls back to the animation. */
  async checkLinks() {
    const rows = await this.db.poseAnimation.findMany({ where: { linkUrl: { not: null } }, select: { id: true, linkUrl: true } });
    let n = 0;
    for (const r of rows) {
      let ok = false;
      try { const res = await fetch(r.linkUrl!, { method: 'HEAD', redirect: 'follow', signal: AbortSignal.timeout(8000) }); ok = res.ok || res.status === 405; } catch { ok = false; }
      await this.db.poseAnimation.update({ where: { id: r.id }, data: { linkOk: ok, linkCheckedAt: new Date() } });
      n++;
    }
    return n;
  }
}


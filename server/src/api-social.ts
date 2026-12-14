import { BadRequestException, Body, Controller, Delete, ForbiddenException, Get, NotFoundException, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { L, Uid, addDays, dstr, need, pick, toDate } from './common';
import { anchorsOf, fromTemplate, place, timeOfDay } from './anchors';
import { Feature } from './features';
import { DayService } from './days';
import { Db } from './db';
import { P2 } from './p2';

const CAT: Record<string, string> = { EXERCISE: 'FITNESS', STEPS: 'FITNESS', PRAYER: 'FAITH', WATER: 'FOOD', MEAL: 'FOOD', STUDY: 'STUDY', SLEEP: 'SLEEP', WAKE: 'SLEEP', CUSTOM: 'CUSTOM' };
const AREA: Record<string, string> = { EXERCISE: 'FITNESS', STEPS: 'FITNESS', PRAYER: 'FAITH', WATER: 'HEALTH', MEAL: 'FOOD', STUDY: 'WORK', SLEEP: 'HEALTH', WAKE: 'HEALTH', CUSTOM: 'HOME' };
const hhmm = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const code6 = () => randomBytes(5).toString('base64').replace(/[^A-Z0-9]/gi, '').toUpperCase().slice(0, 6).padEnd(6, 'X');
const who = (u: { id: string; name: string; alias: string | null; avatarUrl: string | null }) => ({ id: u.id, name: u.alias || u.name.split(' ')[0], avatarUrl: u.avatarUrl });
const USER = { id: true, name: true, alias: true, avatarUrl: true, district: true };

@Controller()
export class SocialController {
  constructor(private db: Db, private days: DayService, private p2: P2) {}

  // ---- Friends and invites (Part 2.1-2.3) ------------------------------------------------------------------------------
  private async myCode(uid: string) {
    const u = await this.db.user.findUniqueOrThrow({ where: { id: uid }, select: { inviteCode: true } });
    if (u.inviteCode) return u.inviteCode;
    for (;;) { const c = code6(); try { await this.db.user.update({ where: { id: uid }, data: { inviteCode: c } }); return c; } catch { /* taken, try again */ } }
  }

  @Feature('social.friends') @Get('friends') async friends(@Uid() uid: string) {
    const today = await this.p2.today(uid);
    const rows = await this.db.friendship.findMany({ where: { OR: [{ userId: uid }, { friendId: uid }] } });
    const ids = [...new Set(rows.map((r) => (r.userId === uid ? r.friendId : r.userId)))];
    const [users, sums] = await Promise.all([
      this.db.user.findMany({ where: { id: { in: ids } }, select: USER }),
      this.db.daySummary.findMany({ where: { userId: { in: ids }, date: toDate(today) } }),
    ]);
    const u = new Map(users.map((x) => [x.id, x]));
    const s = new Map(sums.map((x) => [x.userId, x.score]));
    const mine = rows.filter((r) => r.userId === uid);
    const accepted = mine.filter((r) => r.status === 'ACCEPTED');
    const streaks = await Promise.all(accepted.map((r) => this.days.stats(r.friendId, today)));
    return {
      code: await this.myCode(uid),
      friends: accepted.map((r, i) => ({ ...who(u.get(r.friendId)!), todayScore: s.get(r.friendId) ?? 0, streak: streaks[i].streak, buddy: r.buddy })),
      incoming: rows.filter((r) => r.friendId === uid && r.status === 'PENDING' && !mine.some((m) => m.friendId === r.userId)).map((r) => who(u.get(r.userId)!)),
      outgoing: mine.filter((r) => r.status === 'PENDING').map((r) => who(u.get(r.friendId)!)),
    };
  }

  @Feature('social.friends') @Post('friends/add') async addFriend(@Uid() uid: string, @Body() b: { code?: string; userId?: string }) {
    const other = b.userId ? await this.db.user.findUnique({ where: { id: b.userId } }) : await this.db.user.findUnique({ where: { inviteCode: String(b.code ?? '').trim().toUpperCase() } });
    if (!other) throw new NotFoundException('No one has that code');
    if (other.id === uid) throw new BadRequestException('That is your own code');
    const back = await this.db.friendship.findUnique({ where: { userId_friendId: { userId: other.id, friendId: uid } } });
    const status = back ? 'ACCEPTED' : 'PENDING';
    await this.db.friendship.upsert({ where: { userId_friendId: { userId: uid, friendId: other.id } }, create: { userId: uid, friendId: other.id, status }, update: { status } });
    if (back) await this.db.friendship.update({ where: { id: back.id }, data: { status: 'ACCEPTED' } });
    else await this.db.notification.create({ data: { userId: other.id, kind: 'SOCIAL', title: { en: 'New friend request', bn: 'নতুন বন্ধুর অনুরোধ' }, body: { en: 'Open Friends to accept.', bn: 'গ্রহণ করতে বন্ধু তালিকা খুলুন।' } } });
    if (back) await this.p2.award(uid, ['FRIEND_1']);
    return { status };
  }

  @Feature('social.friends') @Post('friends/:id/accept') async accept(@Uid() uid: string, @Param('id') id: string) {
    const r = await this.db.friendship.findUnique({ where: { userId_friendId: { userId: id, friendId: uid } } });
    if (!r) throw new NotFoundException('Request not found');
    await this.db.friendship.update({ where: { id: r.id }, data: { status: 'ACCEPTED' } });
    await this.db.friendship.upsert({ where: { userId_friendId: { userId: uid, friendId: id } }, create: { userId: uid, friendId: id, status: 'ACCEPTED' }, update: { status: 'ACCEPTED' } });
    await Promise.all([this.p2.award(uid, ['FRIEND_1']), this.p2.award(id, ['FRIEND_1'])]);
    return { ok: true };
  }
  @Feature('social.friends') @Delete('friends/:id') async unfriend(@Uid() uid: string, @Param('id') id: string) {
    await this.db.friendship.deleteMany({ where: { OR: [{ userId: uid, friendId: id }, { userId: id, friendId: uid }] } });
    return { ok: true };
  }

  /** Invite link and referral progress. Referrals qualify after the friend's 3rd active day; the inviter then gets Premium days. */
  @Feature('social.invites') @Get('invite') async invite(@Uid() uid: string) {
    const code = await this.myCode(uid);
    const cfg = ((await this.db.appConfig.findUnique({ where: { key: 'referral' } }))?.value ?? {}) as any;
    const flag = await this.db.featureFlag.findUnique({ where: { key: 'referral_rewards' } });
    const refs = await this.db.referral.findMany({ where: { inviterId: uid } });
    for (const r of refs.filter((x) => !x.qualifiedAt)) {
      const active = await this.db.daySummary.count({ where: { userId: r.inviteeId, done: { gt: 0 } } });
      if (active >= (cfg.qualifyDays ?? 3)) { r.qualifiedAt = new Date(); await this.db.referral.update({ where: { id: r.id }, data: { qualifiedAt: r.qualifiedAt } }); }
    }
    const monthStart = new Date(); monthStart.setUTCDate(1);
    let rewardedThisMonth = refs.filter((r) => r.rewardedAt && r.rewardedAt >= monthStart).length;
    for (const r of refs.filter((x) => x.qualifiedAt && !x.rewardedAt)) {
      if (!flag?.enabled || rewardedThisMonth >= (cfg.monthlyCap ?? 10)) break;
      const u = await this.db.user.findUniqueOrThrow({ where: { id: uid } });
      const from = u.premiumUntil && u.premiumUntil > new Date() ? u.premiumUntil : new Date();
      await this.db.user.update({ where: { id: uid }, data: { premiumUntil: new Date(from.getTime() + (cfg.rewardDays ?? 7) * 86_400_000) } });
      r.rewardedAt = new Date(); rewardedThisMonth++;
      await this.db.referral.update({ where: { id: r.id }, data: { rewardedAt: r.rewardedAt } });
      await this.p2.award(uid, ['REFERRAL_1']);
    }
    const base = process.env.PUBLIC_URL ?? 'https://dayscore-api.gamesyap.com';
    return { code, url: `${base}/v1/i/${code}`, invited: refs.length, qualified: refs.filter((r) => r.qualifiedAt).length, rewarded: refs.filter((r) => r.rewardedAt).length, rewardDays: cfg.rewardDays ?? 7 };
  }

  /** Called once after sign-up with the code from an invite link or typed by hand. */
  @Feature('social.invites') @Post('invite/redeem') async redeem(@Uid() uid: string, @Body() b: { code: string; source?: string; cardId?: string }) {
    need(b, 'code');
    const inviter = await this.db.user.findUnique({ where: { inviteCode: b.code.trim().toUpperCase() } });
    if (!inviter || inviter.id === uid) throw new NotFoundException('Code not found');
    const me = await this.db.user.findUniqueOrThrow({ where: { id: uid } });
    if (Date.now() - me.createdAt.getTime() < 14 * 86_400_000 && !(await this.db.referral.findUnique({ where: { inviteeId: uid } })))
      await this.db.referral.create({ data: { inviterId: inviter.id, inviteeId: uid, source: b.source ?? 'CODE', cardId: b.cardId } });
    await this.addFriend(uid, { userId: inviter.id });
    await this.p2.award(inviter.id, ['INVITE_1']);
    return { ok: true, inviter: who(inviter) };
  }

  // ---- Circles (Part 2.4-2.9) -------------------------------------------------------------------------------------------
  private async member(uid: string, id: string) {
    const m = await this.db.circleMember.findFirst({ where: { circleId: id, userId: uid, status: 'ACTIVE' }, include: { circle: true } });
    if (!m) throw new NotFoundException('Circle not found');
    return m;
  }
  private async lead(uid: string, id: string) {
    const m = await this.member(uid, id);
    if (!['LEADER', 'CO_LEADER'].includes(m.role)) throw new ForbiddenException('Only the leader can do this');
    return m;
  }

  /** Per member and day: share of circle-task weight done, and whether every circle task was done. */
  private async circleDays(circleId: string, userIds: string[], from: string, to: string) {
    const tasks = await this.db.userTask.findMany({ where: { circleId, userId: { in: userIds }, active: true } });
    const logs = await this.db.taskLog.findMany({ where: { userTaskId: { in: tasks.map((t) => t.id) }, date: { gte: toDate(from), lte: toDate(to) }, status: 'DONE' } });
    const out = new Map<string, Map<string, { pct: number; full: boolean; done: Set<string> }>>();
    for (const uid of userIds) {
      const mine = tasks.filter((t) => t.userId === uid);
      const total = mine.reduce((s, t) => s + t.weight, 0) || 1;
      const m = new Map<string, { pct: number; full: boolean; done: Set<string> }>();
      for (let d = from; d <= to; d = addDays(d, 1)) {
        const done = new Set(logs.filter((x) => x.userId === uid && dstr(x.date) === d).map((x) => x.userTaskId));
        const got = mine.filter((t) => done.has(t.id)).reduce((s, t) => s + t.weight, 0);
        m.set(d, { pct: Math.round((got / total) * 100), full: mine.length > 0 && done.size >= mine.length, done });
      }
      out.set(uid, m);
    }
    return { tasks, out };
  }

  @Feature('social.circles') @Get('circles') async circles(@Uid() uid: string) {
    const today = await this.p2.today(uid);
    const mine = await this.db.circleMember.findMany({ where: { userId: uid, status: 'ACTIVE' }, include: { circle: true } });
    return Promise.all(mine.map(async (m) => {
      const members = await this.db.circleMember.findMany({ where: { circleId: m.circleId, status: 'ACTIVE' } });
      const { out } = await this.circleDays(m.circleId, members.map((x) => x.userId), today, today);
      const pcts = [...out.values()].map((v) => v.get(today)!.pct);
      return { ...m.circle, role: m.role, members: members.length, todayAvg: pcts.length ? Math.round(pcts.reduce((a, b) => a + b, 0) / pcts.length) : 0, myToday: out.get(uid)?.get(today)?.pct ?? 0 };
    }));
  }

  @Feature('social.circles') @Get('circles/templates') templates() { return this.db.circleTemplate.findMany({ orderBy: { sortOrder: 'asc' } }); }

  @Feature('social.circles') @Post('circles') async create(@Uid() uid: string, @Body() b: { name: string; emoji?: string; purpose?: string; templateId?: string }) {
    need(b, 'name');
    const cfg = ((await this.db.appConfig.findUnique({ where: { key: 'social' } }))?.value ?? {}) as any;
    if ((await this.db.circleMember.count({ where: { userId: uid, status: 'ACTIVE' } })) >= (cfg.circlesPerUser ?? 5)) throw new BadRequestException('You are in the most circles allowed');
    const tpl = b.templateId ? await this.db.circleTemplate.findUnique({ where: { id: b.templateId } }) : null;
    let circle;
    for (let i = 0; !circle; i++) {
      try { circle = await this.db.circle.create({ data: { code: code6(), name: b.name.slice(0, 40), emoji: b.emoji ?? tpl?.emoji ?? '🌱', purpose: b.purpose ?? tpl?.purpose ?? 'CUSTOM', target: (tpl?.target ?? {}) as object, leaderId: uid } }); } catch (e) { if (i > 4) throw e; }
    }
    await this.db.circleMember.create({ data: { circleId: circle.id, userId: uid, role: 'LEADER' } });
    const plan = await this.db.circlePlan.create({ data: { circleId: circle.id } });
    if (tpl) await this.db.planBlock.createMany({ data: (tpl.blocks as any[]).map((x, i) => ({ planId: plan.id, startMin: x.startMin, type: x.type, title: x.title, icon: x.icon, weight: x.weight, routineId: x.routineId, order: i })) });
    if (tpl) await this.publish(uid, circle.id);
    await this.p2.award(uid, ['CIRCLE_JOIN', 'CIRCLE_LEAD']);
    return circle;
  }

  @Feature('social.circles') @Post('circles/join') async join(@Uid() uid: string, @Body() b: { code: string }) {
    need(b, 'code');
    const c = await this.db.circle.findUnique({ where: { code: b.code.trim().toUpperCase() } });
    if (!c || c.status !== 'ACTIVE') throw new NotFoundException('No circle has that code');
    // An institution's circle is private to its seat holders (M33).
    if (c.orgId && !(await this.db.orgSeat.findFirst({ where: { orgId: c.orgId, userId: uid, status: 'ACTIVE' } }))) throw new ForbiddenException('This circle is only for members of its institution');
    const cfg = ((await this.db.appConfig.findUnique({ where: { key: 'social' } }))?.value ?? {}) as any;
    if ((await this.db.circleMember.count({ where: { circleId: c.id, status: 'ACTIVE' } })) >= (cfg.circleMax ?? 30)) throw new BadRequestException('This circle is full');
    await this.db.circleMember.upsert({ where: { circleId_userId: { circleId: c.id, userId: uid } }, create: { circleId: c.id, userId: uid }, update: { status: 'ACTIVE', leftAt: null } });
    await this.sync(c.id, [uid]);
    await this.p2.award(uid, ['CIRCLE_JOIN']);
    await this.db.circleMessage.create({ data: { circleId: c.id, userId: uid, body: '', kind: 'JOINED' } });
    return c;
  }

  @Feature('social.circles') @Get('circles/:id') async circle(@Uid() uid: string, @Param('id') id: string, @Query('date') date?: string) {
    const me = await this.member(uid, id);
    const today = date ?? (await this.p2.today(uid));
    const members = await this.db.circleMember.findMany({ where: { circleId: id, status: 'ACTIVE' }, orderBy: { joinedAt: 'asc' } });
    const users = new Map((await this.db.user.findMany({ where: { id: { in: members.map((m) => m.userId) } }, select: USER })).map((u) => [u.id, u]));
    const plan = await this.db.circlePlan.findUnique({ where: { circleId: id }, include: { blocks: { orderBy: [{ startMin: 'asc' }, { order: 'asc' }] } } });
    const { tasks, out } = await this.circleDays(id, members.map((m) => m.userId), addDays(today, -6), today);
    const board = members.map((m) => {
      const day = out.get(m.userId)!.get(today)!;
      const mine = tasks.filter((t) => t.userId === m.userId);
      const week = [...out.get(m.userId)!.values()];
      return {
        ...who(users.get(m.userId)!), role: m.role, me: m.userId === uid, buddy: me.buddyId === m.userId, askedMe: m.buddyRequestTo === uid, asked: me.buddyRequestTo === m.userId, today: day.pct, full: day.full,
        week: Math.round(week.reduce((s, x) => s + x.pct, 0) / week.length),
        blocks: Object.fromEntries(mine.filter((t) => t.planBlockId).map((t) => [t.planBlockId, day.done.has(t.id)])),
        adjusted: mine.some((t) => t.adjusted) && m.userId === uid ? mine.filter((t) => t.adjusted).map((t) => ({ block: t.planBlockId, ...(t.adjusted as object) })) : undefined,
      };
    });
    if (me.circle.showRanks) board.sort((a, b) => b.today - a.today || b.week - a.week);
    const myTasks = tasks.filter((t) => t.userId === uid).map((t) => ({ id: t.id, blockId: t.planBlockId, routineId: t.routineId, done: out.get(uid)!.get(today)!.done.has(t.id) }));
    return { ...me.circle, role: me.role, buddyId: me.buddyId, plan, board, myTasks, date: today, avg: board.length ? Math.round(board.reduce((s, x) => s + x.today, 0) / board.length) : 0 };
  }

  @Feature('social.circles') @Patch('circles/:id') async patch(@Uid() uid: string, @Param('id') id: string, @Body() b: Record<string, unknown>) {
    await this.lead(uid, id);
    return this.db.circle.update({ where: { id }, data: pick(b, ['name', 'emoji', 'pinned', 'checkIn', 'showRanks', 'target', 'rules', 'purpose']) });
  }

  @Feature('social.circles') @Delete('circles/:id/members/:userId') async leave(@Uid() uid: string, @Param('id') id: string, @Param('userId') userId: string) {
    const target = userId === 'me' ? uid : userId;
    const me = target === uid ? await this.member(uid, id) : await this.lead(uid, id);
    await this.db.circleMember.updateMany({ where: { circleId: id, userId: target }, data: { status: 'LEFT', leftAt: new Date() } });
    await this.db.userTask.updateMany({ where: { circleId: id, userId: target }, data: { active: false } });
    if (target === uid && me.role === 'LEADER') {
      const next = await this.db.circleMember.findFirst({ where: { circleId: id, status: 'ACTIVE' }, orderBy: { joinedAt: 'asc' } });
      if (next) { await this.db.circleMember.update({ where: { id: next.id }, data: { role: 'LEADER' } }); await this.db.circle.update({ where: { id }, data: { leaderId: next.userId } }); }
      else await this.db.circle.update({ where: { id }, data: { status: 'ARCHIVED' } });
    }
    return { ok: true };
  }

  /** Leader edits the draft plan. Members see changes only after Publish. */
  @Feature('social.circles.plan') @Put('circles/:id/plan') async savePlan(@Uid() uid: string, @Param('id') id: string, @Body() b: { blocks: any[] }) {
    await this.lead(uid, id);
    if (!Array.isArray(b.blocks) || b.blocks.length > 20) throw new BadRequestException('A plan has 1 to 20 blocks');
    const plan = await this.db.circlePlan.upsert({ where: { circleId: id }, create: { circleId: id }, update: {} });
    const keep = b.blocks.filter((x) => x.id).map((x) => x.id as string);
    await this.db.planBlock.deleteMany({ where: { planId: plan.id, id: { notIn: keep } } });
    for (const [i, x] of b.blocks.entries()) {
      const title: L = typeof x.title === 'string' ? { en: x.title, bn: x.title } : x.title;
      const data = { weekdays: Array.isArray(x.weekdays) ? x.weekdays : [], startMin: Number(x.startMin ?? 0), type: String(x.type ?? 'CUSTOM'), title, icon: String(x.icon ?? 'check'), routineId: x.routineId ?? null, foodRef: x.foodRef ?? null, amount: x.amount ?? null, weight: Math.min(10, Math.max(1, Number(x.weight ?? 6))), order: i };
      if (x.id) await this.db.planBlock.updateMany({ where: { id: x.id, planId: plan.id }, data });
      else await this.db.planBlock.create({ data: { ...data, planId: plan.id } });
    }
    return this.db.circlePlan.findUnique({ where: { id: plan.id }, include: { blocks: { orderBy: { order: 'asc' } } } });
  }

  @Feature('social.circles.plan') @Post('circles/:id/publish') async publish(@Uid() uid: string, @Param('id') id: string) {
    const m = await this.lead(uid, id);
    const plan = await this.db.circlePlan.update({ where: { circleId: id }, data: { version: { increment: 1 }, publishedAt: new Date() }, include: { blocks: { orderBy: { order: 'asc' } } } });
    const members = await this.db.circleMember.findMany({ where: { circleId: id, status: 'ACTIVE' } });
    await this.sync(id, members.map((x) => x.userId));
    const first = plan.blocks[0]?.title as L | undefined;
    for (const x of members.filter((x) => x.userId !== uid)) {
      const body = await this.p2.coach(x.userId, 'CIRCLE_PLAN', { circle: m.circle.name, first: first?.en ?? '' });
      await this.db.notification.create({ data: { userId: x.userId, kind: 'SOCIAL', title: { en: m.circle.name, bn: m.circle.name }, body: body ?? { en: 'New plan published.', bn: 'নতুন প্ল্যান প্রকাশিত।' } } });
    }
    return { ok: true, version: plan.version, members: members.length };
  }

  /** Copies the published plan into each member's own tasks, swapping anything unsafe for their health profile. */
  private async sync(circleId: string, userIds: string[]) {
    const plan = await this.db.circlePlan.findUnique({ where: { circleId }, include: { blocks: true } });
    if (!plan?.publishedAt) return;
    const routines = new Map((await this.db.guidedRoutine.findMany({ where: { slug: { in: plan.blocks.map((b) => b.routineId!).filter(Boolean) } }, include: { steps: true } })).map((r) => [r.slug, r]));
    for (const uid of userIds) {
      const today = await this.p2.today(uid);
      const { set } = await this.p2.conditions(uid);
      const existing = await this.db.userTask.findMany({ where: { userId: uid, circleId } });
      for (const b of plan.blocks) {
        let routineId = b.routineId; let adjusted: any = null;
        const r = routineId ? routines.get(routineId) : null;
        if (r) {
          const s = await this.p2.routineSafety(uid, r);
          if (s.level === 'RED') { routineId = 'recovery-gentle'; adjusted = { from: b.routineId, to: routineId, reasons: s.reasons, note: { en: 'Swapped for a gentler routine because of your health profile.', bn: 'আপনার স্বাস্থ্য তথ্যের কারণে হালকা রুটিন দেওয়া হয়েছে।' } }; }
          else if (s.level === 'AMBER') adjusted = { reasons: s.reasons, note: { en: 'Go gently; skip any move that hurts.', bn: 'আস্তে করুন; ব্যথা হলে সেই ধাপ বাদ দিন।' } };
        }
        if (b.type === 'WATER' && (set.has('CKD') || set.has('HEART_FAILURE'))) adjusted = { note: { en: 'Follow your doctor’s water limit instead.', bn: 'এর বদলে ডাক্তারের দেওয়া পানির সীমা মানুন।' } };
        const data = {
          title: b.title as object, category: (CAT[b.type] ?? 'CUSTOM') as any, areaId: AREA[b.type] ?? 'HOME', time: hhmm(b.startMin), timeOfDay: (b.startMin < 720 ? 'MORNING' : b.startMin < 1020 ? 'AFTERNOON' : 'EVENING') as any, weight: b.weight, icon: b.icon, routineId,
          adjusted: adjusted ?? undefined, rrule: b.weekdays.length ? `FREQ=WEEKLY;BYDAY=${b.weekdays.join(',')}` : 'FREQ=DAILY', active: true,
        };
        // K.2: a circle's wake and sleep blocks follow each member's own times; other blocks keep the shared clock time.
        if (b.type === 'WAKE' || b.type === 'SLEEP') {
          const time = place(b.type, 0, anchorsOf((await this.db.profile.findUnique({ where: { userId: uid } })) ?? {}))!;
          Object.assign(data, { anchor: b.type, offsetMin: 0, time, timeOfDay: timeOfDay(time) });
        } else Object.assign(data, fromTemplate({ time: hhmm(b.startMin) }, (await this.db.profile.findUnique({ where: { userId: uid } })) ?? {}));
        const ex = existing.find((t) => t.planBlockId === b.id);
        if (ex) await this.db.userTask.update({ where: { id: ex.id }, data });
        else await this.db.userTask.create({ data: { ...data, userId: uid, circleId, planBlockId: b.id, startDate: toDate(today) } });
      }
      const ids = new Set(plan.blocks.map((b) => b.id));
      await this.db.userTask.updateMany({ where: { userId: uid, circleId, planBlockId: { notIn: [...ids] } }, data: { active: false } });
    }
  }

  @Feature('social.circles.log') @Get('circles/:id/log') async log(@Uid() uid: string, @Param('id') id: string, @Query('days') daysQ?: string) {
    await this.member(uid, id);
    const today = await this.p2.today(uid);
    const n = Math.min(60, Number(daysQ ?? 14));
    const members = await this.db.circleMember.findMany({ where: { circleId: id, status: 'ACTIVE' } });
    const { out } = await this.circleDays(id, members.map((m) => m.userId), addDays(today, -(n - 1)), today);
    const rows = [];
    for (let i = n - 1; i >= 0; i--) {
      const d = addDays(today, -i);
      const v = [...out.values()].map((m) => m.get(d)!);
      rows.push({ date: d, avg: v.length ? Math.round(v.reduce((s, x) => s + x.pct, 0) / v.length) : 0, fullDays: v.filter((x) => x.full).length, members: v.length });
    }
    return rows;
  }

  @Feature('social.circles.chat') @Get('circles/:id/messages') async messages(@Uid() uid: string, @Param('id') id: string, @Query('before') before?: string) {
    await this.member(uid, id);
    const rows = await this.db.circleMessage.findMany({ where: { circleId: id, ...(before ? { createdAt: { lt: new Date(before) } } : {}) }, orderBy: { createdAt: 'desc' }, take: 60 });
    const users = new Map((await this.db.user.findMany({ where: { id: { in: [...new Set(rows.flatMap((r) => [r.userId, r.targetUserId!]).filter(Boolean))] } }, select: USER })).map((u) => [u.id, who(u)]));
    // Phase 3 M35: a photo message shows its picture only while the photo is visible (the sender also sees one waiting for a check).
    const pids = rows.filter((r) => r.kind === 'PHOTO' && r.refId).map((r) => r.refId!);
    const photos = new Map(pids.length ? (await this.db.chatPhoto.findMany({ where: { id: { in: pids } }, select: { id: true, status: true, userId: true } })).map((p) => [p.id, p]) : []);
    const photo = (r: { kind: string; refId: string | null }) => {
      const p = r.kind === 'PHOTO' && r.refId ? photos.get(r.refId) : undefined;
      return p ? { id: p.id, status: p.status, show: p.status === 'VISIBLE' || (p.status === 'HIDDEN' && p.userId === uid) } : null;
    };
    return rows.reverse().map((r) => ({ ...r, from: users.get(r.userId), to: r.targetUserId ? users.get(r.targetUserId) : null, mine: r.userId === uid, photo: photo(r) }));
  }
  @Feature('social.circles.chat') @Post('circles/:id/messages') async send(@Uid() uid: string, @Param('id') id: string, @Body() b: { body: string; kind?: string }) {
    await this.member(uid, id);
    const body = String(b.body ?? '').trim().slice(0, 500);
    if (!body) throw new BadRequestException('Write something first');
    return this.db.circleMessage.create({ data: { circleId: id, userId: uid, body, kind: b.kind === 'CHEER' ? 'CHEER' : 'TEXT' } });
  }

  /** A kind reminder to a member about an open circle task. At most 3 a day from each person. */
  @Feature('social.circles.nudges') @Post('circles/:id/nudge') async nudge(@Uid() uid: string, @Param('id') id: string, @Body() b: { userId: string; taskTitle?: string }) {
    const me = await this.member(uid, id);
    await this.member(b.userId, id);
    const today = await this.p2.today(uid);
    const cfg = ((await this.db.appConfig.findUnique({ where: { key: 'social' } }))?.value ?? {}) as any;
    const sent = await this.db.circleMessage.count({ where: { userId: uid, kind: 'NUDGE', createdAt: { gte: toDate(today) } } });
    if (sent >= (cfg.nudgesPerDay ?? 3)) throw new BadRequestException('You have sent all your nudges for today');
    const target = await this.db.circleMember.findFirst({ where: { circleId: id, userId: b.userId } });
    if (target?.muted) return { ok: true, muted: true };
    const from = await this.db.user.findUniqueOrThrow({ where: { id: uid }, select: USER });
    const text = await this.p2.coach(b.userId, 'NUDGE', { task: b.taskTitle ?? me.circle.name });
    await this.db.notification.create({ data: { userId: b.userId, kind: 'SOCIAL', title: { en: `${who(from).name} nudged you`, bn: `${who(from).name} মনে করিয়ে দিয়েছে` }, body: text ?? { en: 'Your circle is cheering for you.', bn: 'আপনার সার্কেল আপনার পাশে।' } } });
    await this.db.circleMessage.create({ data: { circleId: id, userId: uid, body: '', kind: 'NUDGE', targetUserId: b.userId } });
    return { ok: true, left: (cfg.nudgesPerDay ?? 3) - sent - 1 };
  }

  @Feature('social.buddy') @Post('circles/:id/buddy') async buddy(@Uid() uid: string, @Param('id') id: string, @Body() b: { userId: string | null }) {
    const me = await this.member(uid, id);
    const cfg = ((await this.db.appConfig.findUnique({ where: { key: 'social' } }))?.value ?? {}) as any;
    if (me.buddyChangedAt && Date.now() - me.buddyChangedAt.getTime() < (cfg.buddyChangeDays ?? 7) * 86_400_000 && b.userId) throw new BadRequestException('You can change your buddy once a week');
    if (!b.userId) {
      await this.db.circleMember.updateMany({ where: { circleId: id, userId: { in: [uid, me.buddyId ?? ''] } }, data: { buddyId: null, buddyChangedAt: new Date() } });
      return { ok: true, paired: false };
    }
    const other = await this.member(b.userId, id);
    if (other.buddyRequestTo === uid) {
      await this.db.circleMember.update({ where: { id: me.id }, data: { buddyId: b.userId, buddyRequestTo: null, buddyChangedAt: new Date() } });
      await this.db.circleMember.update({ where: { id: other.id }, data: { buddyId: uid, buddyRequestTo: null, buddyChangedAt: new Date() } });
      for (const [a, c] of [[uid, b.userId], [b.userId, uid]]) await this.db.friendship.updateMany({ where: { userId: a, friendId: c }, data: { buddy: true, buddyCircleId: id, buddySince: new Date() } });
      return { ok: true, paired: true };
    }
    await this.db.circleMember.update({ where: { id: me.id }, data: { buddyRequestTo: b.userId } });
    await this.db.notification.create({ data: { userId: b.userId, kind: 'SOCIAL', title: { en: 'Buddy request', bn: 'বাডি অনুরোধ' }, body: { en: `Open ${me.circle.name} to say yes.`, bn: `হ্যাঁ বলতে ${me.circle.name} খুলুন।` } } });
    return { ok: true, paired: false, requested: true };
  }

  // ---- Leaderboards and badges (Part 3) -----------------------------------------------------------------------------------
  @Feature('social.leaderboard') @Get('leaderboard') async board(@Uid() uid: string, @Query('scope') scope = 'FRIENDS', @Query('window') window = 'WEEK', @Query('circleId') circleId?: string) {
    const today = await this.p2.today(uid);
    const from = this.p2.windowFrom(today, window);
    const len = window === 'MONTH' ? 30 : 7;
    const me = await this.db.user.findUniqueOrThrow({ where: { id: uid } });
    let ids: string[];
    if (scope === 'CIRCLE') { if (!circleId) throw new BadRequestException('circleId is required'); await this.member(uid, circleId); ids = (await this.db.circleMember.findMany({ where: { circleId, status: 'ACTIVE' } })).map((m) => m.userId); }
    else if (scope === 'DISTRICT') ids = (await this.db.user.findMany({ where: { boardCountry: true, boardHidden: false, district: me.district ?? '__none' }, select: { id: true }, take: 2000 })).map((x) => x.id);
    else if (scope === 'COUNTRY') ids = (await this.db.user.findMany({ where: { boardCountry: true, boardHidden: false, country: me.country }, select: { id: true }, take: 5000 })).map((x) => x.id);
    else ids = [uid, ...(await this.p2.friendIds(uid))];
    if (!ids.includes(uid)) ids.push(uid);
    // 3.9: children and teens never appear on any board (only their own row, for themselves).
    const minors = new Set([
      ...(await this.db.healthProfile.findMany({ where: { userId: { in: ids }, ageBand: 'UNDER_18' }, select: { userId: true } })).map((h) => h.userId),
      ...(await this.db.familyMember.findMany({ where: { userId: { in: ids }, role: { in: ['TEEN', 'CHILD'] } }, select: { userId: true } })).map((m) => m.userId!),
    ]);
    ids = ids.filter((id) => id === uid || !minors.has(id));
    const users = await this.db.user.findMany({ where: { id: { in: ids } }, select: { ...USER, boardHidden: true } });
    const sums = await this.p2.scores(ids, from, today);
    const cfg = ((await this.db.appConfig.findUnique({ where: { key: 'board' } }))?.value ?? {}) as any;
    const rows = users.map((u) => {
      const mine = sums.filter((s) => s.userId === u.id);
      const active = mine.filter((s) => s.done > 0).length;
      // Consistency-weighted: the average over the whole window, so showing up beats one big day.
      const score = Math.round(mine.reduce((s, x) => s + x.score, 0) / len);
      return { ...who(u), me: u.id === uid, score, days: active, consistency: Math.round((active / len) * 100), hidden: u.boardHidden && u.id !== uid };
    }).filter((r) => !r.hidden && (r.me || r.days >= (cfg.minDays ?? 3)));
    rows.sort((a, b) => b.score - a.score || b.days - a.days);
    const ranked = rows.map((r, i) => ({ ...r, rank: i + 1 }));
    const mine = ranked.find((r) => r.me);
    if (mine && scope !== 'CIRCLE') {
      const pct = ranked.length ? mine.rank / ranked.length : 1;
      const codes = ['BOARD_FIRST'];
      if (window === 'WEEK' && ranked.length >= 10 && pct <= 0.1) codes.push('BOARD_TOP10_WEEK');
      if (window === 'MONTH' && ranked.length >= 100 && pct <= 0.01) codes.push('BOARD_TOP1_MONTH');
      await this.p2.award(uid, codes);
    }
    return { scope, window, from, to: today, total: ranked.length, me: mine ?? null, rows: ranked.slice(0, 100) };
  }

  @Feature('social.leaderboard') @Patch('board/settings') async boardSettings(@Uid() uid: string, @Body() b: Record<string, unknown>) {
    const d = pick(b, ['boardCountry', 'boardHidden', 'alias', 'district', 'allowAsExample', 'allowShareInCards']);
    // 3.9: under-18s and family teens/children cannot join public boards.
    const minor = (await this.db.healthProfile.findUnique({ where: { userId: uid }, select: { ageBand: true } }))?.ageBand === 'UNDER_18' || !!(await this.db.familyMember.findFirst({ where: { userId: uid, role: { in: ['TEEN', 'CHILD'] }, leftAt: null } }));
    if (minor) d.boardCountry = false;
    return this.db.user.update({ where: { id: uid }, data: d, select: { boardCountry: true, boardHidden: true, alias: true, district: true, allowAsExample: true, allowShareInCards: true } });
  }

  @Feature('social.badges') @Get('badges') async badges(@Uid() uid: string) {
    const [all, mine] = await Promise.all([this.db.achievement.findMany({ orderBy: { sortOrder: 'asc' } }), this.db.userAchievement.findMany({ where: { userId: uid } })]);
    const got = new Map(mine.map((m) => [m.code, m.earnedAt]));
    return all.map((a) => ({ ...a, earned: got.has(a.code), earnedAt: got.get(a.code) ?? null }));
  }
}

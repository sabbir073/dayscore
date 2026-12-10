import { BadRequestException, Body, Controller, Delete, ForbiddenException, Get, Injectable, NotFoundException, OnModuleDestroy, OnModuleInit, Param, Patch, Post, Put, Query, Res, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as argon2 from 'argon2';
import { randomBytes } from 'node:crypto';
import type { Response } from 'express';
import { AuthService } from './auth';
import { AuthUser, DATE_RE, KidOnly, L, Me, Uid, addDays, dstr, toDate, todayStr } from './common';
import { Db } from './db';
import { Feature } from './features';
import { Kids } from './api-kids';
import {
  DAY_TYPES, DONE_MODES, PROOF_DAYS, TEEN_SHARED, adultDates, afterWrongPin, ageBand, balance, canClaim, dayProgress, dayTypeFor,
  parentTeenView, parseSubject, pinGate, pinValid, skOf, starsOnDone, streak, weeklyReport, yearsOld,
} from './kids-plan';
import { fill } from './p2';

/**
 * Parent controls and Kid Mode (Phase 3 Part 8). Children never get an account: a parent's phone (or the child's own,
 * set up by the parent) runs Kid Mode with a token that only opens Kid Mode routes. Teens keep their own account and
 * share only parent-assigned tasks. No location, no device control, no shaming copy: a miss reads "try again tomorrow".
 */
type Sub = { sk: string; kind: 'child' | 'teen'; id: string; name: string; birth: string | null; tz: string; parentIds: string[]; canEdit: boolean };
const CODE = () => randomBytes(5).toString('base64').replace(/[^A-Z0-9]/gi, '').toUpperCase().slice(0, 6).padEnd(6, 'X');
const clip = (s: unknown, n: number) => String(s ?? '').trim().slice(0, n);
const lstr = (v: unknown, n = 80): L => (typeof v === 'string' ? { en: clip(v, n), bn: clip(v, n) } : { en: clip((v as L)?.en, n), bn: clip((v as L)?.bn || (v as L)?.en, n) });
const nowMinIn = (tz: string) => { const p = new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date()).split(':').map(Number); return (p[0] % 24) * 60 + p[1]; };
const bd = (n: number | string) => String(n).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[+d]);
const MAX_BLOB = { PHOTO: 600_000, VOICE: 400_000 } as const;

@Injectable()
export class Parent implements OnModuleInit, OnModuleDestroy {
  private timer?: NodeJS.Timeout;
  constructor(private db: Db, private kids: Kids) {}
  onModuleInit() { if (process.env.NODE_ENV !== 'test') this.timer = setInterval(() => this.hourly().catch(() => undefined), 60 * 60 * 1000); }
  onModuleDestroy() { if (this.timer) clearInterval(this.timer); }

  // ---- who is who -----------------------------------------------------------------------------------------------------

  async parentsOfChild(childId: string, firstParent: string) {
    const links = await this.db.parentLink.findMany({ where: { childProfileId: childId, status: 'ACTIVE' } });
    return [...new Set([firstParent, ...links.map((l) => l.parentUserId!).filter(Boolean)])];
  }

  /** Opens a subject for a parent. Children: anyone who may open the child's record; editing needs a parent. Teens: an active link. */
  async subject(uid: string, sk: string): Promise<Sub> {
    const s = parseSubject(sk);
    if (!s) throw new NotFoundException('Not found');
    if (s.kind === 'child') {
      const { child, parent } = await this.kids.open(uid, s.id);
      const p = await this.db.profile.findUnique({ where: { userId: child.parentUserId } });
      return { sk, kind: 'child', id: child.id, name: child.name, birth: child.birthDate ? dstr(child.birthDate) : `${child.birthYear}-07-01`, tz: p?.timezone ?? 'Asia/Dhaka', parentIds: await this.parentsOfChild(child.id, child.parentUserId), canEdit: parent };
    }
    const link = await this.db.parentLink.findFirst({ where: { parentUserId: uid, teenUserId: s.id, status: 'ACTIVE' } });
    if (!link) throw new NotFoundException('Not found');
    return this.teenSub(s.id, true);
  }

  async teenSub(teenId: string, canEdit: boolean): Promise<Sub> {
    const [u, p, links] = await Promise.all([
      this.db.user.findUniqueOrThrow({ where: { id: teenId }, select: { name: true, nickname: true } }),
      this.db.profile.findUnique({ where: { userId: teenId } }),
      this.db.parentLink.findMany({ where: { teenUserId: teenId, status: 'ACTIVE' } }),
    ]);
    const birth = links.find((l) => l.endsAt)?.endsAt;
    return { sk: skOf('teen', teenId), kind: 'teen', id: teenId, name: u.nickname || u.name.split(' ')[0], birth: birth ? `${birth.getUTCFullYear() - 18}-${dstr(birth).slice(5)}` : null, tz: p?.timezone ?? 'Asia/Dhaka', parentIds: links.map((l) => l.parentUserId!), canEdit };
  }

  async settings(sk: string) {
    return (await this.db.kidSettings.findUnique({ where: { subjectKey: sk } })) ?? (await this.db.kidSettings.create({ data: { subjectKey: sk } }));
  }

  // ---- the day --------------------------------------------------------------------------------------------------------

  async tasksFor(sk: string, dayType: string) {
    const plan = await this.db.childTaskPlan.findUnique({ where: { subjectKey_dayType: { subjectKey: sk, dayType } } });
    return plan ? this.db.childTask.findMany({ where: { planId: plan.id, active: true }, orderBy: [{ time: 'asc' }, { sortOrder: 'asc' }] }) : [];
  }

  async starBalance(sk: string) { return balance(await this.db.starLedger.findMany({ where: { subjectKey: sk }, select: { delta: true } })); }

  /** Today for a subject: plan, each task's state, progress, stars and streak. */
  async day(sub: Sub, date?: string) {
    const today = todayStr(sub.tz);
    const d = date ?? today;
    const st = await this.settings(sub.sk);
    const dayType = dayTypeFor(d, { schoolDays: st.schoolDays, override: st.override as any });
    const tasks = await this.tasksFor(sub.sk, dayType);
    const logs = await this.db.childTaskLog.findMany({ where: { subjectKey: sub.sk, date: toDate(d) } });
    const p = dayProgress(tasks as any, logs.map((l) => ({ ...l, date: d })), d === today ? nowMinIn(sub.tz) : 24 * 60, d === today);
    return {
      date: d, dayType, settings: { schoolDays: st.schoolDays, override: st.override, notify: st.notify },
      tasks: p.states.map(({ task, state }) => { const t = task as (typeof tasks)[number]; const l = logs.find((x) => x.taskId === t.id); return { ...t, state, logId: l?.id ?? null, proof: !!(l?.proofKey && l.proofUntil && l.proofUntil > new Date()), doneAt: l?.doneAt ?? null }; }),
      proposed: tasks.filter((t) => t.status !== 'ACCEPTED'),
      progress: { total: p.total, done: p.done, waiting: p.waiting, missed: p.missed, remaining: p.remaining, pct: p.pct, allDone: p.allDone },
      next: p.next ? { id: p.next.id, title: (p.next as any).title, time: p.next.time, emoji: (p.next as any).emoji } : null,
    };
  }

  async streakOf(sub: Sub) {
    const today = todayStr(sub.tz);
    const from = addDays(today, -40);
    const st = await this.settings(sub.sk);
    const [logs, plans] = await Promise.all([
      this.db.childTaskLog.findMany({ where: { subjectKey: sub.sk, date: { gte: toDate(from) }, status: 'DONE' }, select: { taskId: true, date: true } }),
      this.db.childTaskPlan.findMany({ where: { subjectKey: sub.sk } }),
    ]);
    const tasks = await this.db.childTask.findMany({ where: { planId: { in: plans.map((p) => p.id) }, active: true, status: 'ACCEPTED' }, select: { id: true, planId: true } });
    const pct: Record<string, number> = {};
    for (let d = from; d <= today; d = addDays(d, 1)) {
      const plan = plans.find((p) => p.dayType === dayTypeFor(d, { schoolDays: st.schoolDays, override: st.override as any }));
      const list = tasks.filter((t) => t.planId === plan?.id);
      if (!list.length) continue;
      const done = logs.filter((l) => dstr(l.date) === d && list.some((t) => t.id === l.taskId)).length;
      pct[d] = Math.round((done / list.length) * 100);
    }
    return streak(pct, today);
  }

  /** Marks a task done for a day. Pays stars by the task's rule and tells the parents about key tasks. */
  async markDone(sub: Sub, taskId: string, b: { proofKey?: string; viaRoutine?: boolean; by: string }) {
    const t = await this.db.childTask.findFirst({ where: { id: taskId, subjectKey: sub.sk, active: true } });
    if (!t) throw new NotFoundException('Task not found');
    if (t.status !== 'ACCEPTED') throw new BadRequestException('Accept this task first');
    if (t.doneMode === 'PHOTO' && !b.proofKey && b.by !== 'parent') throw new BadRequestException('Add a photo first');
    const date = todayStr(sub.tz);
    const old = await this.db.childTaskLog.findUnique({ where: { taskId_date: { taskId, date: toDate(date) } } });
    if (old?.status === 'DONE') return { already: true, ...(await this.kidSummary(sub)) };
    const r = b.by === 'parent' ? { status: 'DONE' as const, stars: t.stars } : starsOnDone(t, !!b.viaRoutine);
    const proof = b.proofKey ? await this.db.privateBlob.findFirst({ where: { id: b.proofKey, ownerKey: sub.sk, kind: 'PHOTO' } }) : null;
    const data = { status: r.status, stars: r.stars, doneAt: new Date(), proofKey: proof?.id ?? null, proofUntil: proof ? new Date(Date.now() + PROOF_DAYS * 86400000) : null, confirmedBy: b.by === 'parent' ? 'parent' : null };
    const log = old ? await this.db.childTaskLog.update({ where: { id: old.id }, data }) : await this.db.childTaskLog.create({ data: { taskId, subjectKey: sub.sk, date: toDate(date), ...data } });
    if (r.stars) await this.db.starLedger.create({ data: { subjectKey: sub.sk, delta: r.stars, reason: 'TASK', refId: log.id } });
    const n = await this.settings(sub.sk);
    const title = t.title as L;
    if (r.status === 'WAITING') await this.notify(sub.parentIds, `KID_CHECK:${log.id}`, { en: `${sub.name} says "${title.en}" is done`, bn: `${sub.name} বলছে "${title.bn}" শেষ` }, { en: 'Have a look and confirm.', bn: 'দেখে নিশ্চিত করুন।' });
    else if (t.key && (n.notify as any)?.keyDone !== false) await this.notify(sub.parentIds, `KID_DONE:${t.id}:${date}`, { en: `${sub.name} finished ${title.en}`, bn: `${sub.name} ${title.bn} শেষ করেছে` }, { en: 'Send a shabash?', bn: 'একটা শাবাশ পাঠাবেন?' });
    return { status: r.status, earned: r.stars, ...(await this.kidSummary(sub)) };
  }

  async confirm(sub: Sub, logId: string, ok: boolean, uid: string) {
    const log = await this.db.childTaskLog.findFirst({ where: { id: logId, subjectKey: sub.sk } });
    if (!log) throw new NotFoundException('Not found');
    if (log.status !== 'WAITING' && !(ok && log.status === 'REJECTED')) return log;
    const t = await this.db.childTask.findUniqueOrThrow({ where: { id: log.taskId } });
    if (!ok) return this.db.childTaskLog.update({ where: { id: log.id }, data: { status: 'REJECTED', confirmedBy: uid } });
    await this.db.starLedger.create({ data: { subjectKey: sub.sk, delta: t.stars, reason: 'TASK', refId: log.id } });
    return this.db.childTaskLog.update({ where: { id: log.id }, data: { status: 'DONE', stars: t.stars, confirmedBy: uid } });
  }

  async kidSummary(sub: Sub) {
    const d = await this.day(sub);
    return { progress: d.progress, stars: await this.starBalance(sub.sk) };
  }

  async notify(userIds: string[], kind: string, title: L, body: L | null) {
    for (const userId of userIds) {
      if (await this.db.notification.findFirst({ where: { userId, kind } })) continue;
      await this.db.notification.create({ data: { userId, kind, title, body: body ?? { en: '', bn: '' } } });
    }
  }

  async lines(moment: string, vars: Record<string, string>) {
    const rows = await this.db.messageTemplate.findMany({ where: { moment, isActive: true } });
    const row = rows[Math.floor(Math.random() * rows.length)];
    return row ? fill(row.body as L, vars) : null;
  }

  /** Gives a reward's stars back or pays its pocket money into the child's family pocket wallet. */
  async payPocket(sk: string, amount: number, title: L) {
    const s = parseSubject(sk)!;
    const m = await this.db.familyMember.findFirst({ where: { leftAt: null, ...(s.kind === 'child' ? { childId: s.id } : { userId: s.id }) } });
    if (!m) return false;
    const w = (await this.db.familyWallet.findFirst({ where: { familyId: m.familyId, kind: 'POCKET', memberId: m.id, archived: false } }))
      ?? (await this.db.familyWallet.create({ data: { familyId: m.familyId, kind: 'POCKET', memberId: m.id, name: 'Pocket money' } }));
    await this.db.familyTransaction.create({ data: { familyId: m.familyId, walletId: w.id, memberId: m.id, memberName: m.name, type: 'INCOME', amount, category: 'pocket', date: toDate(todayStr('Asia/Dhaka')), kind: 'REWARD', noteEnc: null } });
    void title;
    return true;
  }

  // ---- hourly ---------------------------------------------------------------------------------------------------------

  /** Missed key tasks (neutral), the day-end summary, the weekly report, photo clean-up and the 18th-birthday end. */
  async hourly() {
    await this.db.privateBlob.deleteMany({ where: { expiresAt: { lt: new Date() } } });
    await this.db.childTaskLog.updateMany({ where: { proofUntil: { lt: new Date() } }, data: { proofKey: null, proofUntil: null } });
    const settings = await this.db.kidSettings.findMany();
    for (const st of settings) {
      const s = parseSubject(st.subjectKey);
      if (!s) continue;
      let sub: Sub;
      try {
        if (s.kind === 'child') {
          const c = await this.db.childProfile.findUnique({ where: { id: s.id } });
          if (!c) continue;
          const p = await this.db.profile.findUnique({ where: { userId: c.parentUserId } });
          sub = { sk: st.subjectKey, kind: 'child', id: c.id, name: c.name, birth: null, tz: p?.timezone ?? 'Asia/Dhaka', parentIds: await this.parentsOfChild(c.id, c.parentUserId), canEdit: false };
        } else sub = await this.teenSub(s.id, false);
      } catch { continue; }
      if (!sub.parentIds.length) continue;
      const d = await this.day(sub);
      const n = (st.notify ?? {}) as Record<string, boolean>;
      const now = nowMinIn(sub.tz);
      if (n.missed !== false) for (const t of d.tasks.filter((x) => x.state === 'MISSED' && x.key)) {
        const ti = t.title as L;
        await this.notify(sub.parentIds, `KID_MISS:${t.id}:${d.date}`, { en: `${sub.name}: ${ti.en} is not ticked yet`, bn: `${sub.name}: ${ti.bn} এখনো টিক হয়নি` }, { en: 'Maybe later today, or tomorrow.', bn: 'হয়তো আজ পরে, নয়তো কাল।' });
      }
      if (n.dayEnd !== false && now >= 20 * 60 && d.progress.total) await this.notify(sub.parentIds, `KID_DAY:${sub.sk}:${d.date}`, { en: `${sub.name}'s day: ${d.progress.done} of ${d.progress.total} done`, bn: `${sub.name}-এর দিন: ${bd(d.progress.total)}টির মধ্যে ${bd(d.progress.done)}টি শেষ` }, null);
      if (n.weekly !== false && new Date(`${d.date}T00:00:00Z`).getUTCDay() === 5 && now >= 10 * 60 && d.progress.total) await this.notify(sub.parentIds, `KID_WEEK:${sub.sk}:${d.date}`, { en: `${sub.name}'s week is ready`, bn: `${sub.name}-এর সাপ্তাহিক রিপোর্ট তৈরি` }, { en: 'Open Children to see it.', bn: 'দেখতে "সন্তান" খুলুন।' });
    }
    // Teens: the link ends at 18; both sides hear about it a month ahead (Part 8.5).
    const links = await this.db.parentLink.findMany({ where: { status: 'ACTIVE', teenUserId: { not: null }, endsAt: { not: null } } });
    for (const l of links) {
      const left = (l.endsAt!.getTime() - Date.now()) / 86400000;
      if (left <= 0) {
        await this.db.parentLink.update({ where: { id: l.id }, data: { status: 'ENDED', endedAt: new Date() } });
        await this.notify([l.parentUserId!, l.teenUserId!], `TEEN18_END:${l.id}`, { en: 'Happy 18th! The parent link has ended', bn: '১৮তম জন্মদিনের শুভেচ্ছা! অভিভাবক লিংক শেষ হয়েছে' }, { en: 'The account is now fully private.', bn: 'অ্যাকাউন্টটি এখন পুরোপুরি ব্যক্তিগত।' });
      } else if (left <= 30) await this.notify([l.parentUserId!, l.teenUserId!], `TEEN18_SOON:${l.id}`, { en: 'The parent link ends in a month', bn: 'এক মাস পর অভিভাবক লিংক শেষ হবে' }, { en: 'At 18 the account becomes fully private.', bn: '১৮ বছরে অ্যাকাউন্ট পুরোপুরি ব্যক্তিগত হয়ে যায়।' });
    }
  }
}

const taskData = (b: Record<string, any>) => {
  const data: Record<string, unknown> = {};
  if (b.title != null) data.title = lstr(b.title, 60);
  if (b.emoji != null) data.emoji = clip(b.emoji, 8) || '⭐';
  if (b.time !== undefined) { if (b.time !== null && !/^\d{2}:\d{2}$/.test(b.time)) throw new BadRequestException('Time looks wrong'); data.time = b.time; }
  if (b.category != null) data.category = clip(b.category, 20).toUpperCase();
  if (b.stars != null) data.stars = Math.max(0, Math.min(20, Math.round(+b.stars || 0)));
  if (b.doneMode != null) { if (!DONE_MODES.includes(b.doneMode)) throw new BadRequestException('Unknown done mode'); data.doneMode = b.doneMode; }
  if (b.routineSlug !== undefined) data.routineSlug = b.routineSlug ? clip(b.routineSlug, 60) : null;
  if (b.key != null) data.key = !!b.key;
  if (b.remind != null) data.remind = !!b.remind;
  if (b.sortOrder != null) data.sortOrder = Math.round(+b.sortOrder || 0);
  return data;
};

@Controller('parent')
export class ParentController {
  constructor(private db: Db, private parent: Parent, private kids: Kids, private jwt: JwtService) {}

  private async edit(uid: string, sk: string) {
    const s = await this.parent.subject(uid, sk);
    if (!s.canEdit) throw new ForbiddenException('Only a parent can change this');
    return s;
  }

  /** The /kids dashboard: every child and linked teen with today's ring, streak, next task and what waits for the parent. */
  @Feature('kids.parentControls') @Get() async dashboard(@Uid() uid: string) {
    const [kids, teens, me, kidSessions, invites] = await Promise.all([
      this.kids.mine(uid),
      this.db.parentLink.findMany({ where: { parentUserId: uid, status: 'ACTIVE', teenUserId: { not: null } } }),
      this.db.user.findUniqueOrThrow({ where: { id: uid }, select: { kidPinHash: true } }),
      this.db.kidModeSession.findMany({ where: { parentUserId: uid, endedAt: null }, orderBy: { startedAt: 'desc' } }),
      this.db.parentLink.findMany({ where: { createdById: uid, status: 'PENDING' }, orderBy: { createdAt: 'desc' } }),
    ]);
    const subs: Sub[] = [];
    for (const k of kids) subs.push(await this.parent.subject(uid, skOf('child', k.id)));
    for (const t of teens) subs.push(await this.parent.teenSub(t.teenUserId!, true));
    const today = todayStr('Asia/Dhaka');
    const cards = [];
    for (const s of subs) {
      const d = await this.parent.day(s);
      const [stars, str, waiting, claims] = await Promise.all([
        this.parent.starBalance(s.sk), this.parent.streakOf(s),
        this.db.childTaskLog.count({ where: { subjectKey: s.sk, status: 'WAITING' } }),
        this.db.rewardClaim.count({ where: { subjectKey: s.sk, status: 'ASKED' } }),
      ]);
      const k = kids.find((x) => x.id === s.id);
      const years = k ? yearsOld(k.birthDate ? dstr(k.birthDate) : `${k.birthYear}-07-01`, today) : null;
      cards.push({
        sk: s.sk, kind: s.kind, id: s.id, name: s.name, canEdit: s.canEdit, years, band: years != null ? ageBand(years) : null,
        dayType: d.dayType, progress: d.progress, next: d.next, stars, streak: str, waiting, claims, hasPlan: d.tasks.length > 0 || d.proposed.length > 0,
        kidMode: s.kind === 'child' ? kidSessions.filter((x) => x.childProfileId === s.id).map((x) => ({ id: x.id, device: x.deviceName, since: x.startedAt })) : [],
      });
    }
    const stickers = (await this.db.appConfig.findUnique({ where: { key: 'kids.stickers' } }))?.value ?? [];
    return { cards, hasPin: !!me.kidPinHash, stickers, invites: invites.map((i) => ({ id: i.id, code: i.code, kind: i.childProfileId ? 'COPARENT' : 'TEEN', childId: i.childProfileId, createdAt: i.createdAt })) };
  }

  @Feature('kids.kidMode') @Put('pin') async pin(@Uid() uid: string, @Body() b: { pin: string; old?: string }) {
    if (!pinValid(b.pin)) throw new BadRequestException('Use 4 to 6 digits');
    const u = await this.db.user.findUniqueOrThrow({ where: { id: uid } });
    if (u.kidPinHash && !(b.old && (await argon2.verify(u.kidPinHash, String(b.old))))) throw new ForbiddenException('The current PIN is not right');
    await this.db.user.update({ where: { id: uid }, data: { kidPinHash: await argon2.hash(String(b.pin)) } });
    return { ok: true };
  }

  /** Locks this phone to one child. The phone drops the parent's sign-in and keeps only the Kid Mode token. */
  @Feature('kids.kidMode') @Post('kid-mode') async kidMode(@Uid() uid: string, @Body() b: { childId: string; deviceName?: string }) {
    const s = await this.edit(uid, skOf('child', b.childId));
    const u = await this.db.user.findUniqueOrThrow({ where: { id: uid } });
    if (!u.kidPinHash) throw new BadRequestException('Set a parent PIN first');
    const tasks = await this.parent.day(s);
    if (!tasks.tasks.length) throw new BadRequestException('Make a plan for today first');
    const ses = await this.db.kidModeSession.create({ data: { parentUserId: uid, childProfileId: s.id, deviceName: clip(b.deviceName, 40) } });
    const token = this.jwt.sign({ sub: uid, role: 'USER', sid: `kid:${ses.id}`, scope: 'kid', ks: ses.id, kc: s.id }, { expiresIn: '60d' });
    return { token, session: ses.id, child: { id: s.id, name: s.name } };
  }

  @Feature('kids.kidMode') @Delete('kid-mode/:id') async endKidMode(@Uid() uid: string, @Param('id') id: string) {
    await this.db.kidModeSession.updateMany({ where: { id, parentUserId: uid, endedAt: null }, data: { endedAt: new Date() } });
    return { ok: true };
  }

  // ---- links ----------------------------------------------------------------------------------------------------------

  /** A code for a teen (13-17) to link their own account. Both sides act: the parent makes the code, the teen enters it. */
  @Feature('kids.teenLink') @Post('teen-invite') async teenInvite(@Uid() uid: string) {
    const open = await this.db.parentLink.count({ where: { createdById: uid, status: 'PENDING' } });
    if (open >= 5) throw new BadRequestException('Use or cancel an open code first');
    const l = await this.db.parentLink.create({ data: { parentUserId: uid, createdById: uid, code: CODE(), status: 'PENDING' } });
    return { id: l.id, code: l.code };
  }

  /** A code for a second parent (or a grandparent) to co-manage a child. */
  @Feature('kids.parentControls') @Post('child/:id/co-parent') async coParent(@Uid() uid: string, @Param('id') id: string) {
    await this.edit(uid, skOf('child', id));
    const l = await this.db.parentLink.create({ data: { childProfileId: id, createdById: uid, code: CODE(), status: 'PENDING' } });
    return { id: l.id, code: l.code };
  }

  @Feature('kids.parentControls') @Post('join') async join(@Uid() uid: string, @Body() b: { code: string }) {
    const l = await this.db.parentLink.findFirst({ where: { code: clip(b.code, 10).toUpperCase(), status: 'PENDING', childProfileId: { not: null } } });
    if (!l) throw new NotFoundException('That code did not work');
    const c = await this.db.childProfile.findUniqueOrThrow({ where: { id: l.childProfileId! } });
    if (c.parentUserId === uid || (await this.db.parentLink.findFirst({ where: { parentUserId: uid, childProfileId: c.id, status: 'ACTIVE' } }))) throw new BadRequestException('You already manage this child');
    await this.db.parentLink.update({ where: { id: l.id }, data: { parentUserId: uid, status: 'ACTIVE', code: null } });
    await this.parent.notify([l.createdById], `COPARENT:${l.id}`, { en: `Someone joined to co-manage ${c.name}`, bn: `${c.name}-কে একসাথে দেখাশোনায় একজন যোগ দিয়েছেন` }, null);
    return { childId: c.id, name: c.name };
  }

  @Feature('kids.parentControls') @Delete('invites/:id') async cancelInvite(@Uid() uid: string, @Param('id') id: string) {
    await this.db.parentLink.deleteMany({ where: { id, createdById: uid, status: 'PENDING' } });
    return { ok: true };
  }

  @Feature('kids.teenLink') @Delete('s/:sk/link') async unlink(@Uid() uid: string, @Param('sk') sk: string) {
    const s = parseSubject(sk);
    if (s?.kind !== 'teen') throw new BadRequestException('Only teen links end here');
    await this.db.parentLink.updateMany({ where: { parentUserId: uid, teenUserId: s.id, status: 'ACTIVE' }, data: { status: 'ENDED', endedAt: new Date() } });
    return { ok: true };
  }

  // ---- one subject ----------------------------------------------------------------------------------------------------

  @Feature('kids.parentControls') @Get('s/:sk') async one(@Uid() uid: string, @Param('sk') sk: string, @Query('date') date?: string) {
    const s = await this.parent.subject(uid, sk);
    if (date && !DATE_RE.test(date)) throw new BadRequestException('Date looks wrong');
    const d = await this.parent.day(s, date);
    const [stars, str, rewards, claims, praise, plans, waiting] = await Promise.all([
      this.parent.starBalance(sk), this.parent.streakOf(s),
      this.db.reward.findMany({ where: { subjectKey: sk, active: true }, orderBy: { stars: 'asc' } }),
      this.db.rewardClaim.findMany({ where: { subjectKey: sk }, orderBy: { createdAt: 'desc' }, take: 20 }),
      this.db.praise.findMany({ where: { subjectKey: sk }, orderBy: { createdAt: 'desc' }, take: 10 }),
      this.db.childTaskPlan.findMany({ where: { subjectKey: sk } }),
      this.db.childTaskLog.findMany({ where: { subjectKey: sk, status: 'WAITING' }, orderBy: { doneAt: 'desc' }, take: 20 }),
    ]);
    const wt = await this.db.childTask.findMany({ where: { id: { in: waiting.map((w) => w.taskId) } } });
    const today = todayStr(s.tz);
    const years = s.birth ? yearsOld(s.birth, today) : null;
    const view = { ...d };
    // Teens: parents see parent-assigned tasks only (a teen's own tasks live in their personal list, never here).
    return {
      subject: { sk, kind: s.kind, id: s.id, name: s.name, canEdit: s.canEdit, years, band: years != null ? ageBand(years) : null },
      ...view, stars, streak: str, plans: plans.map((p) => p.dayType),
      waiting: waiting.map((w) => ({ id: w.id, date: dstr(w.date), doneAt: w.doneAt, proof: !!w.proofKey, task: wt.find((t) => t.id === w.taskId) })),
      rewards, claims: claims.map((c) => ({ ...c, reward: rewards.find((r) => r.id === c.rewardId) ?? null })), praise,
      shared: s.kind === 'teen' ? TEEN_SHARED : null,
    };
  }

  @Feature('kids.parentControls') @Patch('s/:sk/settings') async setSettings(@Uid() uid: string, @Param('sk') sk: string, @Body() b: { schoolDays?: number[]; override?: { from?: string; to?: string; dayType?: string } | null; notify?: Record<string, boolean> }) {
    await this.edit(uid, sk);
    const st = await this.parent.settings(sk);
    const data: Record<string, any> = {};
    if (b.schoolDays) data.schoolDays = [...new Set(b.schoolDays.map(Number).filter((x) => x >= 0 && x <= 6))];
    if (b.override !== undefined) {
      if (b.override && (!DAY_TYPES.includes(b.override.dayType as any) || !DATE_RE.test(b.override.from ?? '') || (b.override.to && !DATE_RE.test(b.override.to)))) throw new BadRequestException('Pick a day type and dates');
      data.override = b.override ?? {};
    }
    if (b.notify) data.notify = { ...(st.notify as object), ...Object.fromEntries(Object.entries(b.notify).filter(([k, v]) => ['keyDone', 'missed', 'dayEnd', 'weekly'].includes(k) && typeof v === 'boolean')) };
    return this.db.kidSettings.update({ where: { subjectKey: sk }, data });
  }

  /** Plan templates by age band and day type (20 in the content pack). */
  @Feature('kids.childPlans') @Get('templates') async templates(@Query('band') band?: string, @Query('dayType') dayType?: string) {
    return this.db.childPlanTemplate.findMany({ where: { status: { not: 'DRAFT' }, ...(band ? { ageBand: band } : {}), ...(dayType ? { dayType } : {}) }, orderBy: [{ sortOrder: 'asc' }] });
  }

  @Feature('kids.childPlans') @Get('s/:sk/plan/:dayType') async plan(@Uid() uid: string, @Param('sk') sk: string, @Param('dayType') dayType: string) {
    await this.parent.subject(uid, sk);
    if (!DAY_TYPES.includes(dayType as any)) throw new BadRequestException('Unknown day type');
    const plan = await this.db.childTaskPlan.findUnique({ where: { subjectKey_dayType: { subjectKey: sk, dayType } } });
    const tasks = plan ? await this.db.childTask.findMany({ where: { planId: plan.id, active: true }, orderBy: [{ time: 'asc' }, { sortOrder: 'asc' }] }) : [];
    return { dayType, exists: !!plan, templateId: plan?.templateId ?? null, tasks };
  }

  /** Makes (or replaces) a day-type plan from a template. Teen tasks arrive as proposals the teen accepts or asks to change. */
  @Feature('kids.childPlans') @Post('s/:sk/plan') async fromTemplate(@Uid() uid: string, @Param('sk') sk: string, @Body() b: { templateId?: string; dayType: string; replace?: boolean; copyFrom?: string }) {
    const s = await this.edit(uid, sk);
    if (!DAY_TYPES.includes(b.dayType as any)) throw new BadRequestException('Unknown day type');
    let rows: Record<string, any>[] = [];
    if (b.templateId) {
      const t = await this.db.childPlanTemplate.findUnique({ where: { id: b.templateId } });
      if (!t) throw new NotFoundException('Template not found');
      rows = t.tasks as any[];
    } else if (b.copyFrom) rows = (await this.parent.tasksFor(sk, b.copyFrom)).map((t) => ({ ...t }));
    const existing = await this.db.childTaskPlan.findUnique({ where: { subjectKey_dayType: { subjectKey: sk, dayType: b.dayType } } });
    if (existing && !b.replace) throw new BadRequestException('A plan for this day type exists. Choose replace.');
    const plan = existing
      ? await this.db.childTaskPlan.update({ where: { id: existing.id }, data: { templateId: b.templateId ?? null } })
      : await this.db.childTaskPlan.create({ data: { subjectKey: sk, dayType: b.dayType, templateId: b.templateId ?? null, createdById: uid } });
    if (existing) await this.db.childTask.updateMany({ where: { planId: plan.id }, data: { active: false } });
    await this.db.childTask.createMany({
      data: rows.map((r, i) => ({ planId: plan.id, subjectKey: sk, createdById: uid, sortOrder: i, status: s.kind === 'teen' ? 'PROPOSED' : 'ACCEPTED', ...taskData(r), title: lstr(r.title, 60) } as any)),
    });
    if (s.kind === 'teen') await this.parent.notify([s.id], `TEEN_PLAN:${plan.id}:${Date.now()}`, { en: 'Your parent suggested a plan', bn: 'আব্বু-আম্মু একটা পরিকল্পনা পাঠিয়েছেন' }, { en: 'Accept the tasks or ask for a change.', bn: 'কাজগুলো নিন অথবা বদল চান।' });
    return this.plan(uid, sk, b.dayType);
  }

  @Feature('kids.childPlans') @Post('s/:sk/plan/:dayType/tasks') async addTask(@Uid() uid: string, @Param('sk') sk: string, @Param('dayType') dayType: string, @Body() b: Record<string, any>) {
    const s = await this.edit(uid, sk);
    if (!DAY_TYPES.includes(dayType as any)) throw new BadRequestException('Unknown day type');
    if (!lstr(b.title).en) throw new BadRequestException('Give the task a name');
    const plan = await this.db.childTaskPlan.upsert({ where: { subjectKey_dayType: { subjectKey: sk, dayType } }, create: { subjectKey: sk, dayType, createdById: uid }, update: {} });
    if ((await this.db.childTask.count({ where: { planId: plan.id, active: true } })) >= 30) throw new BadRequestException('A day holds up to 30 tasks');
    await this.db.childTask.create({ data: { planId: plan.id, subjectKey: sk, createdById: uid, status: s.kind === 'teen' ? 'PROPOSED' : 'ACCEPTED', title: lstr(b.title, 60), ...taskData({ ...b, title: undefined }) } as any });
    return this.plan(uid, sk, dayType);
  }

  @Feature('kids.childPlans') @Patch('s/:sk/tasks/:id') async editTask(@Uid() uid: string, @Param('sk') sk: string, @Param('id') id: string, @Body() b: Record<string, any>) {
    const s = await this.edit(uid, sk);
    const t = await this.db.childTask.findFirst({ where: { id, subjectKey: sk } });
    if (!t) throw new NotFoundException('Task not found');
    // A change to a teen task goes back to the teen as a proposal.
    const t2 = await this.db.childTask.update({ where: { id }, data: { ...taskData(b), ...(s.kind === 'teen' ? { status: 'PROPOSED', teenNote: null } : {}) } as any });
    return t2;
  }

  @Feature('kids.childPlans') @Delete('s/:sk/tasks/:id') async delTask(@Uid() uid: string, @Param('sk') sk: string, @Param('id') id: string) {
    await this.edit(uid, sk);
    await this.db.childTask.updateMany({ where: { id, subjectKey: sk }, data: { active: false } });
    return { ok: true };
  }

  /** A parent ticks for the child (for example when the child cannot reach the phone). */
  @Feature('kids.parentControls') @Post('s/:sk/tasks/:id/done') async parentTick(@Uid() uid: string, @Param('sk') sk: string, @Param('id') id: string) {
    const s = await this.edit(uid, sk);
    if (s.kind === 'teen') throw new ForbiddenException('Teens tick their own tasks');
    return this.parent.markDone(s, id, { by: 'parent' });
  }

  @Feature('kids.proof') @Post('s/:sk/logs/:id/confirm') async confirm(@Uid() uid: string, @Param('sk') sk: string, @Param('id') id: string, @Body() b: { ok: boolean } = { ok: true }) {
    const s = await this.edit(uid, sk);
    return this.parent.confirm(s, id, b.ok !== false, uid);
  }

  /** Photo proof: parents only, for 7 days. */
  @Feature('kids.proof') @Get('s/:sk/logs/:id/proof') async proof(@Uid() uid: string, @Param('sk') sk: string, @Param('id') id: string, @Res() res: Response) {
    await this.parent.subject(uid, sk);
    const l = await this.db.childTaskLog.findFirst({ where: { id, subjectKey: sk } });
    const blob = l?.proofKey && l.proofUntil && l.proofUntil > new Date() ? await this.db.privateBlob.findFirst({ where: { id: l.proofKey, ownerKey: sk } }) : null;
    if (!blob) throw new NotFoundException('The photo is gone (kept 7 days)');
    res.setHeader('Content-Type', blob.mime);
    res.setHeader('Cache-Control', 'private, no-store');
    res.end(Buffer.from(blob.bytes));
  }

  // ---- praise ---------------------------------------------------------------------------------------------------------

  @Feature('kids.praise') @Post('s/:sk/praise') async praise(@Uid() uid: string, @Param('sk') sk: string, @Body() b: { sticker?: string; voiceKey?: string; taskId?: string }) {
    const s = await this.parent.subject(uid, sk);
    const u = await this.db.user.findUniqueOrThrow({ where: { id: uid }, select: { name: true, nickname: true } });
    const voice = b.voiceKey ? await this.db.privateBlob.findFirst({ where: { id: b.voiceKey, ownerKey: `parent:${uid}`, kind: 'VOICE' } }) : null;
    if (!b.sticker && !voice) throw new BadRequestException('Pick a sticker or record a voice note');
    if (voice) await this.db.privateBlob.update({ where: { id: voice.id }, data: { ownerKey: sk, expiresAt: new Date(Date.now() + 30 * 86400000) } });
    const p = await this.db.praise.create({ data: { subjectKey: sk, fromUserId: uid, fromName: u.nickname || u.name.split(' ')[0], kind: voice ? 'VOICE' : 'STICKER', sticker: clip(b.sticker, 20) || null, voiceKey: voice?.id ?? null, taskId: b.taskId ?? null } });
    if (s.kind === 'teen') await this.parent.notify([s.id], `PRAISE:${p.id}`, { en: `Shabash from ${p.fromName}!`, bn: `${p.fromName}-এর কাছ থেকে শাবাশ!` }, null);
    return p;
  }

  /** A short private file: a voice praise (10 s) a parent records. Base64 in JSON keeps the upload path simple. */
  @Feature('kids.praise') @Post('blob') async blob(@Uid() uid: string, @Body() b: { kind: string; mime: string; data: string }) {
    if (b.kind !== 'VOICE') throw new BadRequestException('Only voice notes here');
    return saveBlob(this.db, `parent:${uid}`, b, 1);
  }

  @Feature('kids.praise') @Get('blob/:id') async getBlob(@Uid() uid: string, @Param('id') id: string, @Res() res: Response) {
    const blob = await this.db.privateBlob.findUnique({ where: { id } });
    if (!blob) throw new NotFoundException('Not found');
    if (blob.ownerKey !== `parent:${uid}`) await this.parent.subject(uid, blob.ownerKey);
    sendBlob(res, blob);
  }

  // ---- rewards --------------------------------------------------------------------------------------------------------

  @Feature('kids.rewards') @Get('reward-ideas') async ideas(@Query('band') band?: string) {
    return this.db.rewardIdea.findMany({ where: { status: { not: 'DRAFT' }, ...(band ? { ageBand: { in: [band, 'ALL'] } } : {}) }, orderBy: [{ stars: 'asc' }, { sortOrder: 'asc' }] });
  }

  @Feature('kids.rewards') @Post('s/:sk/rewards') async addReward(@Uid() uid: string, @Param('sk') sk: string, @Body() b: { title: unknown; emoji?: string; stars: number; pocketTaka?: number | null }) {
    await this.edit(uid, sk);
    const stars = Math.round(+b.stars || 0);
    if (stars < 1 || stars > 1000) throw new BadRequestException('Price is 1 to 1000 stars');
    if (!lstr(b.title).en) throw new BadRequestException('Name the reward');
    if ((await this.db.reward.count({ where: { subjectKey: sk, active: true } })) >= 20) throw new BadRequestException('Up to 20 rewards');
    return this.db.reward.create({ data: { subjectKey: sk, title: lstr(b.title, 60), emoji: clip(b.emoji, 8) || '🎁', stars, pocketTaka: b.pocketTaka ? Math.max(1, Math.min(5000, Math.round(+b.pocketTaka))) : null, createdById: uid } });
  }

  @Feature('kids.rewards') @Delete('s/:sk/rewards/:id') async delReward(@Uid() uid: string, @Param('sk') sk: string, @Param('id') id: string) {
    await this.edit(uid, sk);
    await this.db.reward.updateMany({ where: { id, subjectKey: sk }, data: { active: false } });
    return { ok: true };
  }

  /** Give the reward (stars leave the jar; pocket money goes to the family pocket wallet) or say "not now" (stars stay). */
  @Feature('kids.rewards') @Post('s/:sk/claims/:id') async decide(@Uid() uid: string, @Param('sk') sk: string, @Param('id') id: string, @Body() b: { give: boolean } = { give: true }) {
    await this.edit(uid, sk);
    const c = await this.db.rewardClaim.findFirst({ where: { id, subjectKey: sk, status: 'ASKED' } });
    if (!c) throw new NotFoundException('Not found');
    const r = await this.db.reward.findUnique({ where: { id: c.rewardId } });
    if (b.give !== false) {
      if ((await this.parent.starBalance(sk)) < c.stars) throw new BadRequestException('Not enough stars any more');
      await this.db.starLedger.create({ data: { subjectKey: sk, delta: -c.stars, reason: 'REWARD', refId: c.id } });
      const paid = r?.pocketTaka ? await this.parent.payPocket(sk, r.pocketTaka, r.title as L) : false;
      await this.db.rewardClaim.update({ where: { id }, data: { status: 'GIVEN', decidedBy: uid, decidedAt: new Date() } });
      return { ok: true, pocket: paid };
    }
    await this.db.rewardClaim.update({ where: { id }, data: { status: 'NOT_NOW', decidedBy: uid, decidedAt: new Date() } });
    return { ok: true };
  }

  // ---- study ----------------------------------------------------------------------------------------------------------

  @Feature('kids.homework') @Get('s/:sk/study') async study(@Uid() uid: string, @Param('sk') sk: string) {
    const s = await this.parent.subject(uid, sk);
    return studyView(this.db, sk, todayStr(s.tz));
  }
  @Feature('kids.homework') @Post('s/:sk/homework') async addHw(@Uid() uid: string, @Param('sk') sk: string, @Body() b: { subject: string; title: string; due: string }) {
    await this.edit(uid, sk);
    if (!DATE_RE.test(b.due ?? '') || !clip(b.title, 80)) throw new BadRequestException('Add a title and a due date');
    return this.db.homeworkItem.create({ data: { subjectKey: sk, subject: clip(b.subject, 30), title: clip(b.title, 80), due: toDate(b.due) } });
  }
  @Feature('kids.homework') @Patch('s/:sk/homework/:id') async hwDone(@Uid() uid: string, @Param('sk') sk: string, @Param('id') id: string, @Body() b: { done: boolean }) {
    await this.parent.subject(uid, sk);
    await this.db.homeworkItem.updateMany({ where: { id, subjectKey: sk }, data: { done: !!b.done } });
    return { ok: true };
  }
  @Feature('kids.homework') @Delete('s/:sk/homework/:id') async hwDel(@Uid() uid: string, @Param('sk') sk: string, @Param('id') id: string) {
    await this.edit(uid, sk);
    await this.db.homeworkItem.deleteMany({ where: { id, subjectKey: sk } });
    return { ok: true };
  }
  @Feature('kids.homework') @Post('s/:sk/exams') async addExam(@Uid() uid: string, @Param('sk') sk: string, @Body() b: { subject: string; date: string; note?: string }) {
    await this.edit(uid, sk);
    if (!DATE_RE.test(b.date ?? '') || !clip(b.subject, 30)) throw new BadRequestException('Add a subject and a date');
    return this.db.examDate.create({ data: { subjectKey: sk, subject: clip(b.subject, 30), date: toDate(b.date), note: clip(b.note, 80) } });
  }
  @Feature('kids.homework') @Delete('s/:sk/exams/:id') async examDel(@Uid() uid: string, @Param('sk') sk: string, @Param('id') id: string) {
    await this.edit(uid, sk);
    await this.db.examDate.deleteMany({ where: { id, subjectKey: sk } });
    return { ok: true };
  }
  @Feature('kids.readingLog') @Post('s/:sk/reading') async addReading(@Uid() uid: string, @Param('sk') sk: string, @Body() b: { book: string; pages?: number; minutes?: number; date?: string }) {
    const s = await this.parent.subject(uid, sk);
    return addReading(this.db, sk, todayStr(s.tz), b);
  }

  /** Weekly report: completion by category, best day, reading minutes, exercise sessions and one suggestion. */
  @Feature('kids.parentControls') @Get('s/:sk/report') async report(@Uid() uid: string, @Param('sk') sk: string, @Query('end') end?: string) {
    const s = await this.parent.subject(uid, sk);
    const last = end && DATE_RE.test(end) ? end : todayStr(s.tz);
    const days = Array.from({ length: 7 }, (_, i) => addDays(last, i - 6));
    const st = await this.parent.settings(sk);
    const plans = await this.db.childTaskPlan.findMany({ where: { subjectKey: sk } });
    const all = await this.db.childTask.findMany({ where: { subjectKey: sk, active: true } });
    const logs = (await this.db.childTaskLog.findMany({ where: { subjectKey: sk, date: { gte: toDate(days[0]), lte: toDate(last) } } })).map((l) => ({ ...l, date: dstr(l.date) }));
    const reading = (await this.db.readingLog.findMany({ where: { subjectKey: sk, date: { gte: toDate(days[0]) } } })).map((r) => ({ date: dstr(r.date), minutes: r.minutes }));
    const dayTasks = (d: string) => { const p = plans.find((x) => x.dayType === dayTypeFor(d, { schoolDays: st.schoolDays, override: st.override as any })); return all.filter((t) => t.planId === p?.id) as any; };
    const r = weeklyReport(all as any, logs, days, reading, dayTasks);
    return { name: s.name, from: days[0], to: last, ...r };
  }
}

// ---- shared helpers for parent, teen and kid routes --------------------------------------------------------------------

async function saveBlob(db: Db, ownerKey: string, b: { kind: string; mime: string; data: string }, days: number) {
  const kind = b.kind === 'VOICE' ? 'VOICE' : 'PHOTO';
  const okMime = kind === 'PHOTO' ? ['image/jpeg', 'image/png', 'image/webp'] : ['audio/mp4', 'audio/aac', 'audio/m4a', 'audio/mpeg', 'audio/ogg', 'audio/webm', 'audio/wav'];
  if (!okMime.includes(b.mime)) throw new BadRequestException('File type not allowed');
  const bytes = Buffer.from(String(b.data ?? ''), 'base64');
  if (!bytes.length || bytes.length > MAX_BLOB[kind]) throw new BadRequestException('The file is too big');
  const r = await db.privateBlob.create({ data: { ownerKey, kind, mime: b.mime, bytes, expiresAt: new Date(Date.now() + days * 86400000) } });
  return { id: r.id };
}
function sendBlob(res: Response, blob: { mime: string; bytes: Uint8Array }) {
  res.setHeader('Content-Type', blob.mime);
  res.setHeader('Cache-Control', 'private, no-store');
  res.end(Buffer.from(blob.bytes));
}
async function studyView(db: Db, sk: string, today: string) {
  const [hw, exams, reading] = await Promise.all([
    db.homeworkItem.findMany({ where: { subjectKey: sk, OR: [{ done: false }, { due: { gte: toDate(addDays(today, -3)) } }] }, orderBy: { due: 'asc' }, take: 40 }),
    db.examDate.findMany({ where: { subjectKey: sk, date: { gte: toDate(today) } }, orderBy: { date: 'asc' } }),
    db.readingLog.findMany({ where: { subjectKey: sk }, orderBy: { date: 'desc' }, take: 30 }),
  ]);
  const days = (d: Date) => Math.round((d.getTime() - toDate(today).getTime()) / 86400000);
  const week = reading.filter((r) => dstr(r.date) > addDays(today, -7));
  return {
    homework: hw.map((h) => ({ ...h, due: dstr(h.due), daysLeft: days(h.due) })),
    exams: exams.map((e) => ({ ...e, date: dstr(e.date), daysLeft: days(e.date) })),
    reading: reading.map((r) => ({ ...r, date: dstr(r.date) })),
    readingWeek: { minutes: week.reduce((s, r) => s + r.minutes, 0), pages: week.reduce((s, r) => s + r.pages, 0) },
  };
}
async function addReading(db: Db, sk: string, today: string, b: { book: string; pages?: number; minutes?: number; date?: string }) {
  const book = clip(b.book, 60);
  if (!book) throw new BadRequestException('Which book?');
  const date = b.date && DATE_RE.test(b.date) && b.date <= today ? b.date : today;
  return db.readingLog.create({ data: { subjectKey: sk, date: toDate(date), book, pages: Math.max(0, Math.min(500, Math.round(+(b.pages ?? 0)))), minutes: Math.max(0, Math.min(300, Math.round(+(b.minutes ?? 0)))) } });
}

/** A teen's side: link by code, see exactly what parents see, accept or ask to change tasks, tick, claim rewards. */
@Controller('teen')
export class TeenController {
  constructor(private db: Db, private parent: Parent) {}

  @Feature('kids.teenLink') @Get() async home(@Uid() uid: string) {
    const links = await this.db.parentLink.findMany({ where: { teenUserId: uid, status: 'ACTIVE' } });
    if (!links.length) return { linked: false, shared: TEEN_SHARED };
    const parents = await this.db.user.findMany({ where: { id: { in: links.map((l) => l.parentUserId!) } }, select: { id: true, name: true, nickname: true } });
    const sub = await this.parent.teenSub(uid, false);
    const d = await this.parent.day(sub);
    const [stars, rewards, claims, praise] = await Promise.all([
      this.parent.starBalance(sub.sk),
      this.db.reward.findMany({ where: { subjectKey: sub.sk, active: true }, orderBy: { stars: 'asc' } }),
      this.db.rewardClaim.findMany({ where: { subjectKey: sub.sk }, orderBy: { createdAt: 'desc' }, take: 10 }),
      this.db.praise.findMany({ where: { subjectKey: sub.sk }, orderBy: { createdAt: 'desc' }, take: 5 }),
    ]);
    const all = await this.db.childTask.findMany({ where: { subjectKey: sub.sk, active: true, status: { not: 'ACCEPTED' } } });
    return {
      linked: true, parents: parents.map((p) => ({ id: p.id, name: p.nickname || p.name.split(' ')[0] })), endsAt: links.find((l) => l.endsAt)?.endsAt ?? null,
      shared: TEEN_SHARED, ...d, proposed: all, stars, rewards, claims, praise,
    };
  }

  @Feature('kids.teenLink') @Post('link') async link(@Uid() uid: string, @Body() b: { code: string; birthDate: string }) {
    if (!DATE_RE.test(b.birthDate ?? '')) throw new BadRequestException('Add your birth date');
    const years = yearsOld(b.birthDate, todayStr('Asia/Dhaka'));
    if (years < 13 || years >= 18) throw new BadRequestException('Teen links are for ages 13 to 17');
    const l = await this.db.parentLink.findFirst({ where: { code: clip(b.code, 10).toUpperCase(), status: 'PENDING', childProfileId: null, teenUserId: null } });
    if (!l || l.parentUserId === uid) throw new NotFoundException('That code did not work');
    if (await this.db.parentLink.findFirst({ where: { parentUserId: l.parentUserId, teenUserId: uid, status: 'ACTIVE' } })) throw new BadRequestException('Already linked');
    const ad = adultDates(b.birthDate)!;
    await this.db.parentLink.update({ where: { id: l.id }, data: { teenUserId: uid, status: 'ACTIVE', code: null, endsAt: ad.endsAt } });
    await this.parent.notify([l.parentUserId!], `TEEN_LINK:${l.id}`, { en: 'Your teen accepted the link', bn: 'আপনার কিশোর সন্তান লিংক গ্রহণ করেছে' }, { en: 'Suggest a plan from Children.', bn: '"সন্তান" থেকে একটা পরিকল্পনা পাঠান।' });
    return this.home(uid);
  }

  @Feature('kids.teenLink') @Post('tasks/:id/accept') async accept(@Uid() uid: string, @Param('id') id: string) {
    await this.db.childTask.updateMany({ where: { id, subjectKey: skOf('teen', uid), status: { not: 'ACCEPTED' } }, data: { status: 'ACCEPTED', teenNote: null } });
    return this.home(uid);
  }
  @Feature('kids.teenLink') @Post('tasks/accept-all') async acceptAll(@Uid() uid: string) {
    await this.db.childTask.updateMany({ where: { subjectKey: skOf('teen', uid), status: 'PROPOSED', active: true }, data: { status: 'ACCEPTED' } });
    return this.home(uid);
  }
  @Feature('kids.teenLink') @Post('tasks/:id/change') async change(@Uid() uid: string, @Param('id') id: string, @Body() b: { note: string }) {
    const sk = skOf('teen', uid);
    const t = await this.db.childTask.findFirst({ where: { id, subjectKey: sk } });
    if (!t) throw new NotFoundException('Not found');
    await this.db.childTask.update({ where: { id }, data: { status: 'CHANGE_ASKED', teenNote: clip(b.note, 140) } });
    const sub = await this.parent.teenSub(uid, false);
    await this.parent.notify(sub.parentIds, `TEEN_CHANGE:${id}:${Date.now()}`, { en: `${sub.name} asked to change "${(t.title as L).en}"`, bn: `${sub.name} "${(t.title as L).bn}" বদলাতে চায়` }, { en: clip(b.note, 140), bn: clip(b.note, 140) });
    return this.home(uid);
  }
  @Feature('kids.teenLink') @Post('tasks/:id/done') async done(@Uid() uid: string, @Param('id') id: string, @Body() b: { proofKey?: string } = {}) {
    return this.parent.markDone(await this.parent.teenSub(uid, false), id, { by: 'teen', proofKey: b.proofKey });
  }
  @Feature('kids.proof') @Post('blob') async blob(@Uid() uid: string, @Body() b: { kind: string; mime: string; data: string }) {
    return saveBlob(this.db, skOf('teen', uid), { ...b, kind: 'PHOTO' }, PROOF_DAYS);
  }
  @Feature('kids.rewards') @Post('rewards/:id/claim') async claim(@Uid() uid: string, @Param('id') id: string) {
    return claimReward(this.db, this.parent, await this.parent.teenSub(uid, false), id);
  }
  @Feature('kids.praise') @Get('blob/:id') async getBlob(@Uid() uid: string, @Param('id') id: string, @Res() res: Response) {
    const blob = await this.db.privateBlob.findFirst({ where: { id, ownerKey: skOf('teen', uid), kind: 'VOICE' } });
    if (!blob) throw new NotFoundException('Not found');
    sendBlob(res, blob);
  }
  @Feature('kids.teenLink') @Delete('links/:parentId') async end(@Uid() uid: string, @Param('parentId') parentId: string) {
    const l = await this.db.parentLink.findFirst({ where: { teenUserId: uid, parentUserId: parentId, status: 'ACTIVE' } });
    if (!l) throw new NotFoundException('Not found');
    await this.db.parentLink.update({ where: { id: l.id }, data: { status: 'ENDED', endedAt: new Date() } });
    await this.parent.notify([parentId], `TEEN_UNLINK:${l.id}`, { en: 'Your teen ended the parent link', bn: 'আপনার কিশোর সন্তান অভিভাবক লিংক বন্ধ করেছে' }, { en: 'Talk together, and send a new code if you both agree.', bn: 'একসাথে কথা বলুন; দুজন রাজি হলে নতুন কোড পাঠান।' });
    return { ok: true };
  }
}

async function claimReward(db: Db, parent: Parent, sub: Sub, rewardId: string) {
  const r = await db.reward.findFirst({ where: { id: rewardId, subjectKey: sub.sk, active: true } });
  if (!r) throw new NotFoundException('Not found');
  const bal = await parent.starBalance(sub.sk);
  const open = await db.rewardClaim.count({ where: { subjectKey: sub.sk, status: 'ASKED' } });
  const ok = canClaim(bal, r.stars, open);
  if (!ok.ok) throw new BadRequestException(ok.reason === 'STARS' ? `${ok.short} more stars needed` : 'Wait for the parent to answer the open asks');
  const c = await db.rewardClaim.create({ data: { rewardId: r.id, subjectKey: sub.sk, stars: r.stars } });
  await parent.notify(sub.parentIds, `CLAIM:${c.id}`, { en: `${sub.name} wants: ${(r.title as L).en}`, bn: `${sub.name} চায়: ${(r.title as L).bn}` }, { en: `${r.stars} stars`, bn: `${bd(r.stars)} তারা` });
  return c;
}

/** Kid Mode: the locked child view. Every route checks the Kid Mode session is still open. */
@Controller('kid')
export class KidController {
  constructor(private db: Db, private parent: Parent, private auth: AuthService) {}

  private async ctx(me: AuthUser) {
    const ses = await this.db.kidModeSession.findUnique({ where: { id: me.kid!.session } });
    if (!ses || ses.endedAt || ses.childProfileId !== me.kid!.child) throw new UnauthorizedException('Kid Mode ended. A parent can sign in again.');
    const c = await this.db.childProfile.findUniqueOrThrow({ where: { id: ses.childProfileId } });
    const p = await this.db.profile.findUnique({ where: { userId: c.parentUserId } });
    const sub: Sub = { sk: skOf('child', c.id), kind: 'child', id: c.id, name: c.name, birth: c.birthDate ? dstr(c.birthDate) : null, tz: p?.timezone ?? 'Asia/Dhaka', parentIds: await this.parent.parentsOfChild(c.id, c.parentUserId), canEdit: false };
    return { ses, sub };
  }

  @Feature('kids.kidMode') @KidOnly() @Get() async home(@Me() me: AuthUser) {
    const { sub } = await this.ctx(me);
    const d = await this.parent.day(sub);
    const [stars, rewards, praise, claims, study] = await Promise.all([
      this.parent.starBalance(sub.sk),
      this.db.reward.findMany({ where: { subjectKey: sub.sk, active: true }, orderBy: { stars: 'asc' } }),
      this.db.praise.findMany({ where: { subjectKey: sub.sk, seenAt: null }, orderBy: { createdAt: 'asc' }, take: 5 }),
      this.db.rewardClaim.findMany({ where: { subjectKey: sub.sk, status: 'ASKED' } }),
      studyView(this.db, sub.sk, d.date),
    ]);
    const vars = { name: sub.name };
    const voice: Record<string, L | null> = {};
    for (const m of ['KID_HELLO', 'KID_DONE', 'KID_STAR', 'KID_ALLDONE', 'KID_TRYAGAIN', 'KID_NEXT', 'KID_PRAISE', 'KID_CLAIM']) voice[m] = await this.parent.lines(m, vars);
    const next = rewards.find((r) => r.stars > stars) ?? rewards[rewards.length - 1] ?? null;
    return {
      child: { id: sub.id, name: sub.name }, date: d.date, dayType: d.dayType, tasks: d.tasks.map((t) => ({ id: t.id, title: t.title, emoji: t.emoji, time: t.time, stars: t.stars, doneMode: t.doneMode, routineSlug: t.routineSlug, state: t.state })),
      progress: d.progress, stars, jar: { target: next?.stars ?? 50, reward: next ? { id: next.id, title: next.title, emoji: next.emoji } : null },
      rewards: rewards.map((r) => ({ id: r.id, title: r.title, emoji: r.emoji, stars: r.stars, asked: claims.some((c) => c.rewardId === r.id) })),
      praise, voice, homework: study.homework.filter((h) => !h.done).slice(0, 5), exams: study.exams.slice(0, 3), readingWeek: study.readingWeek,
      stickers: (await this.db.appConfig.findUnique({ where: { key: 'kids.stickers' } }))?.value ?? [],
    };
  }

  @Feature('kids.kidMode') @KidOnly() @Post('tasks/:id/done') async done(@Me() me: AuthUser, @Param('id') id: string, @Body() b: { proofKey?: string; routine?: boolean } = {}) {
    const { sub } = await this.ctx(me);
    return this.parent.markDone(sub, id, { by: 'kid', proofKey: b.proofKey, viaRoutine: !!b.routine });
  }
  @Feature('kids.kidMode') @KidOnly() @Post('blob') async blob(@Me() me: AuthUser, @Body() b: { mime: string; data: string }) {
    const { sub } = await this.ctx(me);
    return saveBlob(this.db, sub.sk, { ...b, kind: 'PHOTO' }, PROOF_DAYS);
  }
  @Feature('kids.kidMode') @KidOnly() @Get('blob/:id') async getBlob(@Me() me: AuthUser, @Param('id') id: string, @Res() res: Response) {
    const { sub } = await this.ctx(me);
    const blob = await this.db.privateBlob.findFirst({ where: { id, ownerKey: sub.sk, kind: 'VOICE' } });
    if (!blob) throw new NotFoundException('Not found');
    sendBlob(res, blob);
  }
  @Feature('kids.kidMode') @KidOnly() @Post('praise/:id/seen') async seen(@Me() me: AuthUser, @Param('id') id: string) {
    const { sub } = await this.ctx(me);
    await this.db.praise.updateMany({ where: { id, subjectKey: sub.sk }, data: { seenAt: new Date() } });
    return { ok: true };
  }
  @Feature('kids.kidMode') @KidOnly() @Post('rewards/:id/claim') async claim(@Me() me: AuthUser, @Param('id') id: string) {
    const { sub } = await this.ctx(me);
    return claimReward(this.db, this.parent, sub, id);
  }
  @Feature('kids.kidMode') @KidOnly() @Post('reading') async reading(@Me() me: AuthUser, @Body() b: { book: string; pages?: number; minutes?: number }) {
    const { sub } = await this.ctx(me);
    return addReading(this.db, sub.sk, todayStr(sub.tz), b);
  }

  /** Leaving Kid Mode needs the parent PIN; the phone then gets the parent's sign-in back. */
  @Feature('kids.kidMode') @KidOnly() @Post('exit') async exit(@Me() me: AuthUser, @Body() b: { pin: string; deviceName?: string; platform?: string }) {
    const { ses } = await this.ctx(me);
    const gate = pinGate(ses, new Date());
    if (!gate.ok) throw new ForbiddenException(`Too many tries. Wait ${Math.ceil(gate.waitSec / 60)} min.`);
    const u = await this.db.user.findUniqueOrThrow({ where: { id: ses.parentUserId }, include: { profile: true } });
    if (!u.kidPinHash || !pinValid(b.pin) || !(await argon2.verify(u.kidPinHash, String(b.pin)))) {
      await this.db.kidModeSession.update({ where: { id: ses.id }, data: afterWrongPin(ses.failedPins, new Date()) });
      throw new ForbiddenException('That PIN is not right');
    }
    await this.db.kidModeSession.update({ where: { id: ses.id }, data: { endedAt: new Date(), failedPins: 0 } });
    return { user: this.auth.publicUser(u), onboardingDone: u.profile?.onboardingDone ?? false, ...(await this.auth.issue(u, { deviceName: b.deviceName, platform: b.platform })) };
  }
}


import { BadRequestException, Body, Controller, Delete, ForbiddenException, Get, NotFoundException, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { DATE_RE, L, Uid, addDays, dstr, need, toDate } from './common';
import { Db } from './db';
import {
  FMember, FSettings, budgetLevel, canAddTo, canAdminMembers, canApprove, canConfirmChore, canEditEntry, canLeave, canManage, canManageChild,
  canRequest, canSeeShared, canSeeWallet, isAdult, nextAllowance, rotaFor, settleUp,
} from './family-perms';
import { Feature, Features } from './features';
import { P2 } from './p2';
import { dec, enc } from './sealed';
import { allowancePresets, familyCategories } from './seed/p3/family';
import { FAMILY_FIXED, FAMILY_MAX_OWN, FamCatSettings, familyCats, familyDup, moveFamilyLines } from './own-lists';

/**
 * Family hub and joint budget (Phase 3 Part 5). One family per person, up to 10 members.
 * Family money never leaves these routes: no circles, boards, share cards, ads, admin lists or AI prompts read it.
 */
const P = (v: unknown) => Math.round(Number(v ?? 0) * 100);
const T = (p: number) => Math.round(p) / 100;
const code6 = () => randomBytes(6).toString('base64').replace(/[^A-Z0-9]/gi, '').toUpperCase().slice(0, 6).padEnd(6, 'F');
const MAX = 10;
const KINDS = ['CASH', 'BANK', 'MFS'];
const ROLES = ['ADULT', 'TEEN'];
const csvCell = (s: unknown) => `"${String(s ?? '').replace(/"/g, '""')}"`;

type Ctx = { fam: any; me: any; members: any[]; s: FSettings; today: string; month: string };

@Controller('family')
export class FamilyController {
  constructor(private db: Db, private p2: P2, private features: Features) {}

  // ---- context ------------------------------------------------------------------------------------------------------
  private async mine(uid: string) {
    return this.db.familyMember.findFirst({ where: { userId: uid, leftAt: null }, include: { family: true } });
  }
  private async ctx(uid: string): Promise<Ctx> {
    const me = await this.mine(uid);
    if (!me) throw new NotFoundException('You are not in a family yet');
    const members = await this.db.familyMember.findMany({ where: { familyId: me.familyId }, orderBy: { joinedAt: 'asc' } });
    const today = await this.p2.today(uid);
    return { fam: me.family, me, members, s: (me.family.settings ?? {}) as FSettings, today, month: today.slice(0, 7) };
  }
  /** The family's category list: admin defaults, renamed or hidden by this family, plus the family's own. */
  private async cats(fam: { settings?: unknown } | null, all = false) {
    const cfg = await this.db.appConfig.findUnique({ where: { key: 'family.categories' } });
    return familyCats((cfg?.value ?? familyCategories) as { id: string; name: L; icon?: string }[], ((fam?.settings ?? {}) as { categories?: FamCatSettings }).categories, all);
  }
  private must(ok: unknown, msg = 'You do not have permission for this in your family') { if (ok !== true) throw new ForbiddenException(msg); }
  private async premium(ownerId: string) {
    if (!(await this.features.isOn(ownerId, 'monetization.familyPlan'))) return true; // no paywall switched on: nothing is limited
    const u = await this.db.user.findUnique({ where: { id: ownerId }, select: { plan: true, premiumUntil: true } });
    return !!u && (u.plan !== 'FREE' || (!!u.premiumUntil && u.premiumUntil > new Date()));
  }
  private async notify(userIds: (string | null | undefined)[], kind: string, title: L, body: L | null) {
    const ids = [...new Set(userIds.filter(Boolean) as string[])];
    if (ids.length) await this.db.notification.createMany({ data: ids.map((userId) => ({ userId, kind, title, body: body ?? title })) });
  }
  private adultsUserIds(c: Ctx, except?: string) { return c.members.filter((m) => isAdult(m) && m.userId && m.id !== except).map((m) => m.userId as string); }

  private async wallets(familyId: string) {
    const [ws, tx] = await Promise.all([
      this.db.familyWallet.findMany({ where: { familyId, archived: false }, orderBy: { createdAt: 'asc' } }),
      this.db.familyTransaction.findMany({ where: { familyId }, select: { type: true, amount: true, walletId: true, toWalletId: true } }),
    ]);
    const shared = ws.filter((w) => w.kind === 'SHARED' && w.accountId);
    const accTx = shared.length ? await this.db.transaction.findMany({ where: { OR: [{ accountId: { in: shared.map((w) => w.accountId!) } }, { toAccountId: { in: shared.map((w) => w.accountId!) } }] }, select: { type: true, amount: true, fee: true, accountId: true, toAccountId: true } }) : [];
    const accs = shared.length ? await this.db.account.findMany({ where: { id: { in: shared.map((w) => w.accountId!) } } }) : [];
    return ws.map((w) => {
      let p = P(w.opening);
      if (w.kind === 'SHARED') {
        const a = accs.find((x) => x.id === w.accountId);
        p = P(a?.opening);
        for (const t of accTx) {
          if (t.accountId === w.accountId) p += t.type === 'INCOME' ? P(t.amount) : -(P(t.amount) + (t.type === 'TRANSFER' ? P(t.fee) : 0));
          if (t.toAccountId === w.accountId && t.type === 'TRANSFER') p += P(t.amount);
        }
      } else for (const t of tx) {
        if (t.walletId === w.id) p += t.type === 'INCOME' ? P(t.amount) : -P(t.amount);
        if (t.toWalletId === w.id && t.type === 'TRANSFER') p += P(t.amount);
      }
      return { id: w.id, name: w.name, kind: w.kind, memberId: w.memberId, balance: T(p) };
    });
  }

  /** Weekly or monthly pocket money is posted lazily when the family is opened. */
  private async runAllowances(c: Ctx) {
    const due = await this.db.allowance.findMany({ where: { familyId: c.fam.id, active: true, nextDate: { lte: toDate(c.today) } } });
    for (const a of due) {
      const pocket = await this.pocketOf(c.fam.id, a.memberId);
      const m = c.members.find((x) => x.id === a.memberId);
      if (!m || m.leftAt) { await this.db.allowance.update({ where: { id: a.id }, data: { active: false } }); continue; }
      let d = dstr(a.nextDate);
      while (d <= c.today) {
        await this.db.familyTransaction.create({ data: { familyId: c.fam.id, walletId: a.fromWalletId, toWalletId: pocket.id, memberId: c.members.find((x) => x.role === 'OWNER' && !x.leftAt)?.id ?? m.id, memberName: 'Allowance', type: 'TRANSFER', amount: a.amount, category: 'pocket', date: toDate(d), kind: 'ALLOWANCE' } });
        d = nextAllowance(d, a.period);
      }
      await this.db.allowance.update({ where: { id: a.id }, data: { nextDate: toDate(d) } });
      if (m.userId) await this.notify([m.userId], 'FAMILY', { en: 'Pocket money arrived', bn: 'হাতখরচ এসেছে' }, await this.p2.coach(m.userId, 'FAMILY_ALLOWANCE', { amount: String(a.amount) }));
    }
  }
  private async pocketOf(familyId: string, memberId: string) {
    return (await this.db.familyWallet.findFirst({ where: { familyId, kind: 'POCKET', memberId, archived: false } }))
      ?? this.db.familyWallet.create({ data: { familyId, kind: 'POCKET', memberId, name: 'Pocket money' } });
  }

  private async budgetView(c: Ctx, month: string) {
    const b = await this.db.familyBudget.findUnique({ where: { familyId_month: { familyId: c.fam.id, month } } });
    const from = `${month}-01`;
    const to = dstr(new Date(Date.UTC(+month.slice(0, 4), +month.slice(5, 7), 0)));
    const tx = await this.db.familyTransaction.findMany({ where: { familyId: c.fam.id, type: 'EXPENSE', date: { gte: toDate(from), lte: toDate(to) } }, select: { amount: true, category: true, memberId: true, memberName: true } });
    const lines = ((b?.lines ?? []) as { cat: string; amount: number }[]).map((l) => {
      const rows = tx.filter((t) => t.category === l.cat);
      const spent = rows.reduce((s, t) => s + P(t.amount), 0);
      const by = new Map<string, { memberId: string; name: string; spent: number }>();
      for (const t of rows) { const e = by.get(t.memberId) ?? { memberId: t.memberId, name: t.memberName, spent: 0 }; e.spent += P(t.amount); by.set(t.memberId, e); }
      return { cat: l.cat, amount: l.amount, spent: T(spent), pct: l.amount ? Math.round((T(spent) / l.amount) * 100) : 0, by: [...by.values()].map((x) => ({ ...x, spent: T(x.spent) })) };
    });
    const limit = lines.reduce((s, l) => s + l.amount, 0);
    const spent = T(tx.reduce((s, t) => s + P(t.amount), 0));
    return { month, exists: !!b, lines, limit, spent, pct: limit ? Math.round((spent / limit) * 100) : 0, unbudgeted: T(tx.filter((t) => !lines.some((l) => l.cat === t.category)).reduce((s, t) => s + P(t.amount), 0)) };
  }

  /** 80% and 100% alerts go to the owner and adults, in the coach voice, never naming who spent. */
  private async checkBudget(c: Ctx, cat: string, date: string) {
    const month = date.slice(0, 7);
    const b = await this.db.familyBudget.findUnique({ where: { familyId_month: { familyId: c.fam.id, month } } });
    if (!b) return;
    const line = ((b.lines ?? []) as { cat: string; amount: number }[]).find((l) => l.cat === cat);
    if (!line) return;
    const v = await this.budgetView(c, month);
    const spent = v.lines.find((l) => l.cat === cat)?.spent ?? 0;
    const alerted = (b.alerted ?? {}) as Record<string, number>;
    const lvl = budgetLevel(spent, line.amount, alerted[cat]);
    if (!lvl) return;
    await this.db.familyBudget.update({ where: { id: b.id }, data: { alerted: { ...alerted, [cat]: lvl } } });
    const owner = c.members.find((m) => m.role === 'OWNER');
    const cats = await this.cats(c.fam, true);
    const nm = cats.find((x) => x.id === cat)?.name ?? { en: cat, bn: cat };
    const line2 = await this.p2.coach(owner?.userId ?? c.me.userId, lvl === 100 ? 'FAMILY_BUDGET_100' : 'FAMILY_BUDGET_80', { cat: nm.bn });
    const en = await this.p2.coach(owner?.userId ?? c.me.userId, lvl === 100 ? 'FAMILY_BUDGET_100' : 'FAMILY_BUDGET_80', { cat: nm.en });
    const body = line2 && en ? { en: en.en, bn: line2.bn } : line2;
    await this.notify(this.adultsUserIds(c), 'FAMILY', lvl === 100 ? { en: `Family budget: ${nm.en} is used up`, bn: `পরিবারের বাজেট: ${nm.bn} শেষ` } : { en: `Family budget: ${nm.en} at 80%`, bn: `পরিবারের বাজেট: ${nm.bn} ৮০%` }, body);
  }

  // ---- hub ------------------------------------------------------------------------------------------------------------
  @Feature('family.group') @Get('templates') templates() { return this.db.familyTemplate.findMany({ orderBy: { sortOrder: 'asc' } }); }

  /** The family dashboard: budget ring, bills, bazar, goal rings, today's chores, requests, children, coach line. */
  @Feature('family.group') @Get() async hub(@Uid() uid: string) {
    const me = await this.mine(uid);
    if (!me) {
      return { family: null, templates: await this.templates(), categories: await this.cats(null) };
    }
    const c = await this.ctx(uid);
    await this.runAllowances(c);
    const adult = canSeeShared(c.me);
    const [wallets, goals, bills, chores, reqs, bazar, cfg] = await Promise.all([
      this.wallets(c.fam.id), this.goalsView(c), this.db.familyBill.findMany({ where: { familyId: c.fam.id }, orderBy: { dueDay: 'asc' } }),
      this.db.familyChoreAssignment.findMany({ where: { familyId: c.fam.id, active: true }, orderBy: { createdAt: 'asc' } }),
      this.db.spendRequest.findMany({ where: { familyId: c.fam.id, status: 'PENDING' } }), this.bazarPlan(c.fam.id, c.month, false),
      this.db.appConfig.findUnique({ where: { key: 'family.categories' } }),
    ]);
    const day = new Date(c.today + 'T00:00:00Z').getUTCDay();
    const todayChores = chores.filter((ch) => !ch.days.length || ch.days.includes(day)).map((ch) => {
      const who = rotaFor(ch.rota, c.today, dstr(ch.createdAt));
      const log = ((ch.log ?? []) as any[]).find((l) => l.date === c.today);
      return { id: ch.id, title: ch.title, icon: ch.icon, reward: ch.reward, memberId: who, memberName: c.members.find((m) => m.id === who)?.name ?? null, done: !!log, confirmed: !!log?.confirmed };
    }).filter((ch) => adult || ch.memberId === c.me.id);
    const dom = +c.today.slice(8, 10);
    const upcoming = bills.filter((b) => b.paidMonth !== c.month).map((b) => ({ ...b, amount: Number(b.amount), inDays: b.dueDay - dom, assignee: c.members.find((m) => m.id === b.assigneeId)?.name ?? null }));
    // bill reminders go to the assignee once a month, 3 days before
    for (const b of upcoming.filter((x) => x.inDays >= 0 && x.inDays <= 3 && x.assigneeId)) {
      const who = c.members.find((m) => m.id === b.assigneeId)?.userId;
      const kind = `FAMILY_BILL:${b.id}:${c.month}`;
      if (who && !(await this.db.notification.findFirst({ where: { userId: who, kind } }))) await this.notify([who], kind, { en: `${b.title} is due soon`, bn: `${b.title} শিগগির দিতে হবে` }, await this.p2.coach(who, 'FAMILY_BILL', { title: b.title }));
    }
    const contrib = adult ? await this.contributions(c) : [];
    const children = c.members.filter((m) => m.role === 'CHILD' && !m.leftAt);
    const childRows = children.length ? await this.db.childProfile.findMany({ where: { id: { in: children.map((m) => m.childId!).filter(Boolean) } }, select: { id: true, name: true, birthYear: true } }) : [];
    const myPocket = wallets.find((w) => w.kind === 'POCKET' && w.memberId === c.me.id);
    return {
      family: { id: c.fam.id, name: c.fam.name, emoji: c.fam.emoji, template: c.fam.template, code: adult ? c.fam.code : null, settings: canAdminMembers(c.me) ? c.s : undefined, premium: await this.premium(c.fam.ownerId) },
      me: { id: c.me.id, role: c.me.role, name: c.me.name, can: { manage: canManage(c.me, c.s), approve: canApprove(c.me, c.s), request: canRequest(c.me, c.s), admin: canAdminMembers(c.me), seeShared: adult } },
      members: c.members.filter((m) => !m.leftAt).map((m) => ({ id: m.id, name: m.name, role: m.role, relation: m.relation, childId: m.childId, permissions: m.permissions ?? {}, isMe: m.id === c.me.id })),
      wallets: wallets.filter((w) => canSeeWallet(c.me, w)),
      budget: adult ? await this.budgetView(c, c.month) : null,
      bills: adult ? upcoming.slice(0, 6) : [],
      bazar: adult && bazar ? { estimate: bazar.estimate, bought: bazar.bought, items: bazar.items.length, done: bazar.items.filter((i: any) => i.done).length } : null,
      goals: goals.filter((g) => adult || g.forMemberId === c.me.id),
      chores: todayChores,
      requests: adult ? reqs.length : reqs.filter((r) => r.memberId === c.me.id).length,
      contributions: contrib,
      children: childRows.map((ch) => ({ ...ch, memberId: children.find((m) => m.childId === ch.id)?.id })),
      pocket: myPocket ?? null,
      categories: await this.cats(c.fam), allCategories: await this.cats(c.fam, true),
      coach: adult ? await this.p2.coach(uid, 'FAMILY_HUB') : await this.p2.coach(uid, 'FAMILY_TEEN'),
      meeting: adult && day === 5 ? await this.meeting(c) : null,
    };
  }

  /** Weekly 5-minute family meeting card (Fridays): this week's spend, next week's bazar, who needs what. */
  private async meeting(c: Ctx) {
    const from = addDays(c.today, -6);
    const tx = await this.db.familyTransaction.findMany({ where: { familyId: c.fam.id, type: 'EXPENSE', date: { gte: toDate(from), lte: toDate(c.today) } }, select: { amount: true, category: true } });
    const byCat = new Map<string, number>();
    for (const t of tx) byCat.set(t.category, (byCat.get(t.category) ?? 0) + P(t.amount));
    const bz = await this.bazarPlan(c.fam.id, c.month, false);
    const reqs = await this.db.spendRequest.count({ where: { familyId: c.fam.id, status: 'PENDING' } });
    return { week: T([...byCat.values()].reduce((s, v) => s + v, 0)), top: [...byCat.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([cat, v]) => ({ cat, amount: T(v) })), bazarLeft: bz ? bz.items.filter((i: any) => !i.done && i.run === 'WEEKLY').length : 0, requests: reqs, line: await this.p2.coach(c.me.userId, 'FAMILY_MEETING') };
  }

  private async contributions(c: Ctx) {
    const from = toDate(`${c.month}-01`);
    const tx = await this.db.familyTransaction.findMany({ where: { familyId: c.fam.id, type: 'INCOME', kind: { in: ['CONTRIBUTION', 'REMITTANCE'] }, date: { gte: from } }, select: { memberId: true, memberName: true, amount: true, kind: true } });
    const by = new Map<string, { memberId: string; name: string; amount: number; remittance: number }>();
    for (const t of tx) { const e = by.get(t.memberId) ?? { memberId: t.memberId, name: t.memberName, amount: 0, remittance: 0 }; e.amount += P(t.amount); if (t.kind === 'REMITTANCE') e.remittance += P(t.amount); by.set(t.memberId, e); }
    return [...by.values()].map((e) => ({ ...e, amount: T(e.amount), remittance: T(e.remittance) })).sort((a, b) => b.amount - a.amount);
  }

  /** Create a family from a template: wallets, a budget sized to the stated income, bills, chores and goals. */
  @Feature('family.group') @Post() async create(@Uid() uid: string, @Body() b: { name: string; emoji?: string; template?: string; income?: number; relation?: string }) {
    need(b, 'name');
    if (await this.mine(uid)) throw new BadRequestException('You are already in a family. Leave it first to start a new one.');
    const user = await this.db.user.findUniqueOrThrow({ where: { id: uid }, select: { name: true } });
    const tpl = b.template ? await this.db.familyTemplate.findUnique({ where: { id: b.template } }) : null;
    let fam: any = null;
    for (let i = 0; !fam; i++) { try { fam = await this.db.family.create({ data: { code: code6(), name: String(b.name).slice(0, 40), emoji: b.emoji ?? tpl?.emoji ?? '🏡', ownerId: uid, template: tpl?.id ?? 'custom' } }); } catch (e) { if (i > 4) throw e; } }
    const me = await this.db.familyMember.create({ data: { familyId: fam.id, userId: uid, role: 'OWNER', name: user.name || 'Me', relation: b.relation ?? '' } });
    const prem = await this.premium(uid);
    const ws = ((tpl?.wallets ?? [{ name: 'Family cash box', kind: 'CASH' }]) as { name: string; kind: string }[]).slice(0, prem ? 5 : 1);
    if (ws.length) await this.db.familyWallet.createMany({ data: ws.map((w) => ({ familyId: fam.id, name: w.name, kind: KINDS.includes(w.kind) ? w.kind : 'CASH' })) });
    const today = await this.p2.today(uid);
    const income = Number(b.income ?? 0);
    if (tpl && income > 0) await this.db.familyBudget.create({ data: { familyId: fam.id, month: today.slice(0, 7), lines: (tpl.budget as { cat: string; share: number }[]).map((l) => ({ cat: l.cat, amount: Math.round((income * l.share) / 100 / 50) * 50 })) } });
    if (tpl) {
      const bills = tpl.bills as any[];
      if (bills.length) await this.db.familyBill.createMany({ data: bills.map((x) => ({ familyId: fam.id, title: x.title, kind: x.kind ?? 'BILL', category: x.category ?? 'home', dueDay: x.dueDay ?? 5, amount: String(x.amount ?? 0), assigneeId: me.id })) });
      const chores = tpl.chores as any[];
      if (chores.length) await this.db.familyChoreAssignment.createMany({ data: chores.map((x) => ({ familyId: fam.id, title: x.title, icon: x.icon ?? 'home', days: x.days ?? [], reward: x.reward ?? 0, rota: [me.id] })) });
      const goals = tpl.goals as any[];
      if (goals.length) await this.db.familyGoal.createMany({ data: goals.map((x) => ({ familyId: fam.id, title: x.title, icon: x.icon ?? 'target', target: String(x.target ?? 10000) })) });
    }
    return this.hub(uid);
  }

  @Feature('family.group') @Post('join') async join(@Uid() uid: string, @Body() b: { code: string; relation?: string }) {
    need(b, 'code');
    if (await this.mine(uid)) throw new BadRequestException('You are already in a family. One person belongs to one family.');
    const fam = await this.db.family.findUnique({ where: { code: String(b.code).trim().toUpperCase() } });
    if (!fam) throw new NotFoundException('No family has that code');
    const count = await this.db.familyMember.count({ where: { familyId: fam.id, leftAt: null } });
    if (count >= MAX) throw new BadRequestException(`A family can have up to ${MAX} members`);
    const [user, hp] = await Promise.all([this.db.user.findUniqueOrThrow({ where: { id: uid }, select: { name: true } }), this.db.healthProfile.findUnique({ where: { userId: uid }, select: { ageBand: true } })]);
    const role = hp?.ageBand === 'UNDER_18' ? 'TEEN' : 'ADULT';
    const m = await this.db.familyMember.create({ data: { familyId: fam.id, userId: uid, role, name: user.name || 'Member', relation: b.relation ?? '' } });
    if (role === 'TEEN') await this.pocketOf(fam.id, m.id);
    await this.notify([fam.ownerId], 'FAMILY', { en: `${m.name} joined ${fam.name}`, bn: `${m.name} ${fam.name}-এ যোগ দিয়েছেন` }, null);
    return this.hub(uid);
  }

  // ---- the family's own categories (H.6) ------------------------------------------------------------------------------
  private async saveCats(c: Ctx, next: FamCatSettings) {
    await this.db.family.update({ where: { id: c.fam.id }, data: { settings: { ...(c.fam.settings ?? {}), categories: next } as object } });
  }
  private catSettings(c: Ctx): FamCatSettings { return { own: [], hidden: [], renamed: {}, ...(((c.fam.settings ?? {}) as { categories?: FamCatSettings }).categories ?? {}) }; }
  private catName(b: { name?: unknown }) {
    const raw = b?.name && typeof b.name === 'object' ? (b.name as Record<string, string>) : { bn: String(b?.name ?? ''), en: String(b?.name ?? '') };
    const bn = String(raw.bn ?? raw.en ?? '').trim().slice(0, 40), en = String(raw.en ?? raw.bn ?? '').trim().slice(0, 40);
    if (!bn && !en) throw new BadRequestException('Give the category a name');
    return { bn: bn || en, en: en || bn };
  }

  @Feature('family.wallets') @Post('categories') async addCat(@Uid() uid: string, @Body() b: { name?: unknown; icon?: string }) {
    const c = await this.ctx(uid);
    this.must(canManage(c.me, c.s));
    const s = this.catSettings(c);
    if ((s.own ?? []).length >= FAMILY_MAX_OWN) throw new BadRequestException(`A family can add up to ${FAMILY_MAX_OWN} categories of its own`);
    const name = this.catName(b);
    const all = await this.cats(c.fam, true);
    const dup = familyDup(all, name.bn) ?? familyDup(all, name.en);
    if (dup) {
      // The same name again: bring a hidden one back instead of making a twin.
      if (dup.hidden) { await this.saveCats(c, { ...s, hidden: (s.hidden ?? []).filter((x) => x !== dup.id) }); return { id: dup.id, restored: true }; }
      throw new BadRequestException('Your family already has a category with this name');
    }
    const id = `fc_${randomBytes(5).toString('hex')}`;
    await this.saveCats(c, { ...s, own: [...(s.own ?? []), { id, name, icon: /^[a-z0-9-]{1,30}$/.test(String(b.icon ?? '')) ? String(b.icon) : 'circle-dot' }] });
    return { id };
  }

  @Feature('family.wallets') @Patch('categories/:id') async editCat(@Uid() uid: string, @Param('id') id: string, @Body() b: { name?: unknown; icon?: string; hidden?: boolean }) {
    const c = await this.ctx(uid);
    this.must(canManage(c.me, c.s));
    const s = this.catSettings(c);
    const all = await this.cats(c.fam, true);
    const cur = all.find((x) => x.id === id);
    if (!cur) throw new NotFoundException('Category not found');
    if (b.name !== undefined) {
      const name = this.catName(b);
      if (familyDup(all, name.bn, id) ?? familyDup(all, name.en, id)) throw new BadRequestException('Your family already has a category with this name');
      if (cur.own) s.own = (s.own ?? []).map((o) => (o.id === id ? { ...o, name } : o));
      else s.renamed = { ...(s.renamed ?? {}), [id]: name };
    }
    if (b.icon && cur.own && /^[a-z0-9-]{1,30}$/.test(b.icon)) s.own = (s.own ?? []).map((o) => (o.id === id ? { ...o, icon: b.icon } : o));
    if (typeof b.hidden === 'boolean') {
      if (cur.own) throw new BadRequestException('Delete your own category instead of hiding it');
      if (b.hidden && FAMILY_FIXED.includes(id)) throw new BadRequestException('The app itself uses this category, so it stays');
      s.hidden = b.hidden ? [...new Set([...(s.hidden ?? []), id])] : (s.hidden ?? []).filter((x) => x !== id);
    }
    await this.saveCats(c, s);
    return { ok: true };
  }

  /** Removes one of the family's own categories. Its entries, bills, requests and budget lines move to `moveTo` (Other when not given), so no total changes. */
  @Feature('family.wallets') @Delete('categories/:id') async removeCat(@Uid() uid: string, @Param('id') id: string, @Query('moveTo') moveTo?: string) {
    const c = await this.ctx(uid);
    this.must(canManage(c.me, c.s));
    const s = this.catSettings(c);
    if (!(s.own ?? []).some((o) => o.id === id)) throw new BadRequestException('Only a category your family added can be deleted. A standard one can be hidden.');
    const target = (await this.cats(c.fam)).find((x) => x.id === (moveTo || 'other') && x.id !== id);
    if (!target) throw new BadRequestException('Pick another category to move the entries to');
    const budgets = await this.db.familyBudget.findMany({ where: { familyId: c.fam.id } });
    const [tx, bills, reqs] = await this.db.$transaction([
      this.db.familyTransaction.updateMany({ where: { familyId: c.fam.id, category: id }, data: { category: target.id } }),
      this.db.familyBill.updateMany({ where: { familyId: c.fam.id, category: id }, data: { category: target.id } }),
      this.db.spendRequest.updateMany({ where: { familyId: c.fam.id, category: id }, data: { category: target.id } }),
      ...budgets.filter((x) => ((x.lines ?? []) as { cat: string }[]).some((l) => l.cat === id)).map((x) => this.db.familyBudget.update({ where: { id: x.id }, data: { lines: moveFamilyLines(x.lines as { cat: string; amount: number }[], id, target.id) } })),
    ]);
    await this.saveCats(c, { ...s, own: (s.own ?? []).filter((o) => o.id !== id) });
    return { movedTo: target.id, moved: (tx as { count: number }).count + (bills as { count: number }).count + (reqs as { count: number }).count };
  }

  @Feature('family.wallets') @Get('categories/:id/usage') async catUsage(@Uid() uid: string, @Param('id') id: string) {
    const c = await this.ctx(uid);
    const [entries, bills] = await Promise.all([this.db.familyTransaction.count({ where: { familyId: c.fam.id, category: id } }), this.db.familyBill.count({ where: { familyId: c.fam.id, category: id } })]);
    return { entries, bills };
  }

  // ---- members and settings (owner) -----------------------------------------------------------------------------------
  @Feature('family.group') @Patch('settings') async settings(@Uid() uid: string, @Body() b: FSettings & { name?: string; emoji?: string }) {
    const c = await this.ctx(uid);
    this.must(canAdminMembers(c.me), 'Only the family owner can change settings');
    const s: FSettings = { ...c.s };
    for (const k of ['adultsEditOthers', 'adultsManage', 'adultsApprove', 'aiTotals'] as const) if (typeof b[k] === 'boolean') s[k] = b[k];
    if ('adultRequestOver' in b) s.adultRequestOver = b.adultRequestOver == null ? null : Math.max(0, Number(b.adultRequestOver));
    await this.db.family.update({ where: { id: c.fam.id }, data: { settings: s as object, ...(b.name ? { name: String(b.name).slice(0, 40) } : {}), ...(b.emoji ? { emoji: b.emoji } : {}) } });
    return this.hub(uid);
  }
  @Feature('family.group') @Patch('members/:id') async member(@Uid() uid: string, @Param('id') id: string, @Body() b: { role?: string; relation?: string; name?: string; permissions?: Record<string, boolean> }) {
    const c = await this.ctx(uid);
    const m = c.members.find((x) => x.id === id && !x.leftAt);
    if (!m) throw new NotFoundException('Member not found');
    const self = m.id === c.me.id;
    this.must(canAdminMembers(c.me) || (self && !b.role && !b.permissions));
    const data: any = {};
    if (b.role) { if (!ROLES.includes(b.role) || m.role === 'OWNER' || m.role === 'CHILD') throw new BadRequestException('Role can be Adult or Teen'); data.role = b.role; }
    if (b.relation != null) data.relation = String(b.relation).slice(0, 30);
    if (b.name) data.name = String(b.name).slice(0, 40);
    if (b.permissions) data.permissions = { ...((m.permissions as any) ?? {}), ...Object.fromEntries(Object.entries(b.permissions).filter(([k, v]) => ['manage', 'approve', 'editOthers', 'children'].includes(k) && typeof v === 'boolean')) };
    await this.db.familyMember.update({ where: { id }, data });
    if (data.role === 'TEEN') await this.pocketOf(c.fam.id, id);
    return this.hub(uid);
  }
  @Feature('family.group') @Post('transfer') async transfer(@Uid() uid: string, @Body() b: { memberId: string }) {
    const c = await this.ctx(uid);
    this.must(canAdminMembers(c.me));
    const to = c.members.find((m) => m.id === b.memberId && !m.leftAt && m.role === 'ADULT' && m.userId);
    if (!to) throw new BadRequestException('Ownership can go to an adult member');
    await this.db.$transaction([
      this.db.familyMember.update({ where: { id: to.id }, data: { role: 'OWNER' } }),
      this.db.familyMember.update({ where: { id: c.me.id }, data: { role: 'ADULT' } }),
      this.db.family.update({ where: { id: c.fam.id }, data: { ownerId: to.userId } }),
    ]);
    await this.notify([to.userId], 'FAMILY', { en: `You now own ${c.fam.name}`, bn: `আপনি এখন ${c.fam.name}-এর মালিক` }, null);
    return this.hub(uid);
  }
  /** Add one of my Phase 2 child profiles to the family (no login, parent-managed pocket money). */
  @Feature('family.group') @Post('children') async addChild(@Uid() uid: string, @Body() b: { childId: string; relation?: string }) {
    const c = await this.ctx(uid);
    const ch = await this.db.childProfile.findFirst({ where: { id: b.childId, parentUserId: uid } });
    if (!ch) throw new NotFoundException('Child profile not found');
    this.must(canManageChild(c.me, ch));
    if (c.members.some((m) => m.childId === ch.id && !m.leftAt)) throw new BadRequestException('Already in the family');
    if (c.members.filter((m) => !m.leftAt).length >= MAX) throw new BadRequestException(`A family can have up to ${MAX} members`);
    const m = await this.db.familyMember.create({ data: { familyId: c.fam.id, childId: ch.id, role: 'CHILD', name: ch.name, relation: b.relation ?? '' } });
    await this.pocketOf(c.fam.id, m.id);
    return this.hub(uid);
  }
  @Feature('family.group') @Delete('members/:id') async remove(@Uid() uid: string, @Param('id') id: string) {
    const c = await this.ctx(uid);
    const m = c.members.find((x) => x.id === id && !x.leftAt);
    if (!m) throw new NotFoundException('Member not found');
    if (m.role === 'CHILD') {
      const ch = await this.db.childProfile.findUnique({ where: { id: m.childId! } });
      this.must(!!ch && canManageChild(c.me, ch));
    } else this.must(canAdminMembers(c.me) && m.id !== c.me.id);
    await this.db.familyMember.update({ where: { id }, data: { leftAt: new Date() } });
    await this.db.allowance.updateMany({ where: { familyId: c.fam.id, memberId: id }, data: { active: false } });
    if (m.userId) await this.notify([m.userId], 'FAMILY', { en: `You are no longer in ${c.fam.name}`, bn: `আপনি আর ${c.fam.name}-এ নেই` }, { en: 'Your own entries stay with you.', bn: 'আপনার নিজের হিসাব আপনার কাছেই থাকবে।' });
    return this.hub(uid);
  }

  /** Leave at once; nobody can block it. Shared history keeps your name; you get a CSV of your own entries. */
  @Feature('family.group') @Post('leave') async leave(@Uid() uid: string) {
    const c = await this.ctx(uid);
    const others = c.members.filter((m) => !m.leftAt && m.id !== c.me.id && m.userId).length;
    const ok = canLeave(c.me, others);
    if (ok === 'TRANSFER') throw new BadRequestException('Hand the family to another adult first (Settings → Owner).');
    this.must(ok);
    const csv = await this.myCsv(c);
    await this.db.familyMember.update({ where: { id: c.me.id }, data: { leftAt: new Date() } });
    await this.db.allowance.updateMany({ where: { familyId: c.fam.id, memberId: c.me.id }, data: { active: false } });
    if (!others) await this.db.familyMember.updateMany({ where: { familyId: c.fam.id, role: 'CHILD', leftAt: null }, data: { leftAt: new Date() } });
    await this.notify(this.adultsUserIds(c, c.me.id), 'FAMILY', { en: `${c.me.name} left the family`, bn: `${c.me.name} পরিবার ছেড়েছেন` }, null);
    return { ok: true, csv };
  }
  @Feature('family.group') @Get('my-entries') async myEntries(@Uid() uid: string) { return { csv: await this.myCsv(await this.ctx(uid)) }; }
  private async myCsv(c: Ctx) {
    const [tx, dep, ws] = await Promise.all([
      this.db.familyTransaction.findMany({ where: { familyId: c.fam.id, memberId: c.me.id }, orderBy: { date: 'asc' } }),
      this.db.familyDeposit.findMany({ where: { familyId: c.fam.id, memberId: c.me.id }, orderBy: { date: 'asc' } }),
      this.db.familyWallet.findMany({ where: { familyId: c.fam.id } }),
    ]);
    const wn = (id?: string | null) => ws.find((w) => w.id === id)?.name ?? '';
    const rows = [['date', 'type', 'kind', 'amount', 'category', 'wallet', 'to', 'note'].join(',')];
    for (const t of tx) rows.push([dstr(t.date), t.type, t.kind, t.amount, t.category, wn(t.walletId), wn(t.toWalletId), dec(t.noteEnc)].map(csvCell).join(','));
    for (const d of dep) rows.push([dstr(d.date), 'DEPOSIT', 'GOAL', d.amount, 'savings', '', '', ''].map(csvCell).join(','));
    return rows.join('\n');
  }

  // ---- wallets and entries ----------------------------------------------------------------------------------------------
  @Feature('family.wallets') @Post('wallets') async addWallet(@Uid() uid: string, @Body() b: { name: string; kind?: string; opening?: number }) {
    need(b, 'name');
    const c = await this.ctx(uid);
    this.must(canManage(c.me, c.s));
    if (!(await this.premium(c.fam.ownerId))) {
      const n = await this.db.familyWallet.count({ where: { familyId: c.fam.id, archived: false, kind: { in: KINDS } } });
      if (n >= 1) throw new ForbiddenException('PREMIUM: free families have one shared wallet. The Family plan unlocks more.');
    }
    return this.db.familyWallet.create({ data: { familyId: c.fam.id, name: String(b.name).slice(0, 40), kind: KINDS.includes(b.kind ?? '') ? b.kind! : 'CASH', opening: String(Number(b.opening ?? 0)) } });
  }
  /** A member chooses to show one of their own accounts to the family (read-only). Private by default. */
  @Feature('family.wallets') @Post('wallets/share') async share(@Uid() uid: string, @Body() b: { accountId: string }) {
    const c = await this.ctx(uid);
    this.must(isAdult(c.me));
    const a = await this.db.account.findFirst({ where: { id: b.accountId, userId: uid, archived: false } });
    if (!a) throw new NotFoundException('Account not found');
    const had = await this.db.familyWallet.findFirst({ where: { familyId: c.fam.id, kind: 'SHARED', accountId: a.id, archived: false } });
    return had ?? this.db.familyWallet.create({ data: { familyId: c.fam.id, kind: 'SHARED', accountId: a.id, memberId: c.me.id, name: a.name } });
  }
  @Feature('family.wallets') @Delete('wallets/:id') async archiveWallet(@Uid() uid: string, @Param('id') id: string) {
    const c = await this.ctx(uid);
    const w = await this.db.familyWallet.findFirst({ where: { id, familyId: c.fam.id } });
    if (!w) throw new NotFoundException('Wallet not found');
    this.must(w.kind === 'SHARED' ? w.memberId === c.me.id || canAdminMembers(c.me) : canManage(c.me, c.s));
    await this.db.familyWallet.update({ where: { id }, data: { archived: true } });
    return { ok: true };
  }

  @Feature('family.wallets') @Get('money') async money(@Uid() uid: string, @Query('month') month?: string, @Query('wallet') wallet?: string) {
    const c = await this.ctx(uid);
    const m = month && /^\d{4}-\d{2}$/.test(month) ? month : c.month;
    const ws = (await this.wallets(c.fam.id)).filter((w) => canSeeWallet(c.me, w));
    const ids = ws.filter((w) => w.kind !== 'SHARED').map((w) => w.id);
    const to = dstr(new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7), 0)));
    const where: any = { familyId: c.fam.id, date: { gte: toDate(`${m}-01`), lte: toDate(to) }, OR: [{ walletId: { in: ids } }, { toWalletId: { in: ids } }, ...(isAdult(c.me) ? [{ walletId: null }] : [])] };
    if (wallet) where.AND = [{ OR: [{ walletId: wallet }, { toWalletId: wallet }] }];
    const tx = await this.db.familyTransaction.findMany({ where, orderBy: [{ date: 'desc' }, { createdAt: 'desc' }], take: 300 });
    const shared = isAdult(c.me) ? ws.filter((w) => w.kind === 'SHARED') : [];
    const ptx = shared.length ? await this.db.transaction.findMany({ where: { accountId: { in: shared.map((w: any) => w.accountId ?? '') }, date: { gte: toDate(`${m}-01`), lte: toDate(to) } }, take: 100 }) : [];
    return {
      month: m, wallets: ws,
      entries: tx.map((t) => ({ id: t.id, walletId: t.walletId, toWalletId: t.toWalletId, memberId: t.memberId, memberName: t.memberName, type: t.type, amount: Number(t.amount), category: t.category, note: dec(t.noteEnc), date: dstr(t.date), kind: t.kind, split: t.split, mine: t.memberId === c.me.id, canEdit: canEditEntry(c.me, t.memberId, c.s) })),
      sharedEntries: ptx.map((t) => ({ id: t.id, accountId: t.accountId, type: t.type, amount: Number(t.amount), note: t.note, date: dstr(t.date) })),
    };
  }

  @Feature('family.wallets') @Post('tx') async addTx(@Uid() uid: string, @Body() b: { walletId?: string; toWalletId?: string; type?: string; amount: number; category?: string; note?: string; date?: string; kind?: string; split?: boolean }) {
    need(b, 'amount');
    const c = await this.ctx(uid);
    const amount = Math.round(Number(b.amount) * 100) / 100;
    if (!(amount > 0) || amount > 1e9) throw new BadRequestException('Enter an amount');
    const date = b.date && DATE_RE.test(b.date) ? b.date : c.today;
    const type = ['INCOME', 'EXPENSE', 'TRANSFER'].includes(b.type ?? '') ? b.type! : 'EXPENSE';
    const kind = ['NORMAL', 'CONTRIBUTION', 'REMITTANCE', 'SPLIT'].includes(b.kind ?? '') ? b.kind! : 'NORMAL';
    if (b.split || kind === 'SPLIT') {
      // paid from someone's own pocket, shared among adults later in settle-up
      this.must(isAdult(c.me));
      const t = await this.db.familyTransaction.create({ data: { familyId: c.fam.id, memberId: c.me.id, memberName: c.me.name, type: 'EXPENSE', amount: String(amount), category: b.category ?? 'other', noteEnc: enc(b.note), date: toDate(date), kind: 'SPLIT', split: true } });
      await this.checkBudget(c, t.category, date);
      return { id: t.id };
    }
    const w = await this.db.familyWallet.findFirst({ where: { id: b.walletId ?? '', familyId: c.fam.id } });
    if (!w) throw new BadRequestException('Choose a wallet');
    const ok = canAddTo(c.me, w, c.s, type === 'EXPENSE' ? amount : 0);
    if (ok === 'ASK') throw new ForbiddenException('ASK: above the limit the owner set. Send a spend request instead.');
    this.must(ok);
    let to = null;
    if (type === 'TRANSFER') {
      to = await this.db.familyWallet.findFirst({ where: { id: b.toWalletId ?? '', familyId: c.fam.id, archived: false } });
      if (!to || to.id === w.id || to.kind === 'SHARED') throw new BadRequestException('Choose where the money goes');
      this.must(isAdult(c.me));
    }
    const t = await this.db.familyTransaction.create({ data: { familyId: c.fam.id, walletId: w.id, toWalletId: to?.id, memberId: c.me.id, memberName: c.me.name, type: type as any, amount: String(amount), category: type === 'INCOME' ? (kind === 'NORMAL' ? b.category ?? 'other' : 'contribution') : type === 'TRANSFER' ? 'transfer' : b.category ?? 'other', noteEnc: enc(b.note), date: toDate(date), kind } });
    if (type === 'EXPENSE') await this.checkBudget(c, t.category, date);
    return { id: t.id };
  }
  @Feature('family.wallets') @Patch('tx/:id') async editTx(@Uid() uid: string, @Param('id') id: string, @Body() b: { amount?: number; category?: string; note?: string; date?: string }) {
    const c = await this.ctx(uid);
    const t = await this.db.familyTransaction.findFirst({ where: { id, familyId: c.fam.id } });
    if (!t) throw new NotFoundException('Entry not found');
    this.must(canEditEntry(c.me, t.memberId, c.s));
    const data: any = { editedAt: new Date() };
    if (b.amount != null && Number(b.amount) > 0) data.amount = String(Number(b.amount));
    if (b.category) data.category = b.category;
    if (b.note != null) data.noteEnc = enc(b.note);
    if (b.date && DATE_RE.test(b.date)) data.date = toDate(b.date);
    await this.db.familyTransaction.update({ where: { id }, data });
    if (t.type === 'EXPENSE') await this.checkBudget(c, data.category ?? t.category, b.date ?? dstr(t.date));
    return { ok: true };
  }
  @Feature('family.wallets') @Delete('tx/:id') async delTx(@Uid() uid: string, @Param('id') id: string) {
    const c = await this.ctx(uid);
    const t = await this.db.familyTransaction.findFirst({ where: { id, familyId: c.fam.id } });
    if (!t) throw new NotFoundException('Entry not found');
    this.must(canEditEntry(c.me, t.memberId, c.s));
    await this.db.familyTransaction.delete({ where: { id } });
    return { ok: true };
  }

  @Feature('family.contributions') @Get('settle') async settle(@Uid() uid: string, @Query('month') month?: string) {
    const c = await this.ctx(uid);
    this.must(isAdult(c.me));
    const m = month ?? c.month;
    const to = dstr(new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7), 0)));
    const tx = await this.db.familyTransaction.findMany({ where: { familyId: c.fam.id, split: true, date: { gte: toDate(`${m}-01`), lte: toDate(to) } } });
    const adults = c.members.filter((x) => isAdult(x)).map((x) => ({ id: x.id, name: x.name }));
    const r = settleUp(adults, tx.map((t) => ({ memberId: t.memberId, amount: Number(t.amount) })));
    const nm = (id: string) => adults.find((a) => a.id === id)?.name ?? '';
    return { month: m, ...r, transfers: r.transfers.map((t) => ({ ...t, fromName: nm(t.from), toName: nm(t.to) })), contributions: await this.contributions({ ...c, month: m }) };
  }

  // ---- budget ---------------------------------------------------------------------------------------------------------
  @Feature('family.budgets') @Get('budget') async budget(@Uid() uid: string, @Query('month') month?: string) {
    const c = await this.ctx(uid);
    this.must(canSeeShared(c.me));
    return this.budgetView(c, month && /^\d{4}-\d{2}$/.test(month) ? month : c.month);
  }
  @Feature('family.budgets') @Put('budget') async setBudget(@Uid() uid: string, @Body() b: { month?: string; lines: { cat: string; amount: number }[] }) {
    const c = await this.ctx(uid);
    this.must(canManage(c.me, c.s));
    const month = b.month && /^\d{4}-\d{2}$/.test(b.month) ? b.month : c.month;
    const lines = (b.lines ?? []).filter((l) => l.cat && Number(l.amount) > 0).slice(0, 30).map((l) => ({ cat: String(l.cat).slice(0, 30), amount: Math.round(Number(l.amount)) }));
    const prem = await this.premium(c.fam.ownerId);
    if (!prem && (await this.db.familyBudget.count({ where: { familyId: c.fam.id, month: { not: month } } })) && !(await this.db.familyBudget.findUnique({ where: { familyId_month: { familyId: c.fam.id, month } } }))) {
      // free families keep one budget: it moves to the new month
      await this.db.familyBudget.deleteMany({ where: { familyId: c.fam.id, month: { lt: addDays(`${c.month}-01`, -62).slice(0, 7) } } });
    }
    await this.db.familyBudget.upsert({ where: { familyId_month: { familyId: c.fam.id, month } }, create: { familyId: c.fam.id, month, lines }, update: { lines } });
    return this.budgetView(c, month);
  }

  // ---- bills ----------------------------------------------------------------------------------------------------------
  @Feature('family.bills') @Get('bills') async bills(@Uid() uid: string) {
    const c = await this.ctx(uid);
    this.must(canSeeShared(c.me));
    const rows = await this.db.familyBill.findMany({ where: { familyId: c.fam.id }, orderBy: { dueDay: 'asc' } });
    return rows.map((b) => ({ ...b, amount: Number(b.amount), paid: b.paidMonth === c.month, assignee: c.members.find((m) => m.id === b.assigneeId)?.name ?? null }));
  }
  @Feature('family.bills') @Post('bills') async addBill(@Uid() uid: string, @Body() b: { title: string; amount: number; dueDay: number; kind?: string; category?: string; assigneeId?: string }) {
    need(b, 'title', 'amount', 'dueDay');
    const c = await this.ctx(uid);
    this.must(canManage(c.me, c.s));
    const assignee = c.members.find((m) => m.id === b.assigneeId && isAdult(m));
    return this.db.familyBill.create({ data: { familyId: c.fam.id, title: String(b.title).slice(0, 60), amount: String(Number(b.amount)), dueDay: Math.min(28, Math.max(1, Number(b.dueDay))), kind: b.kind ?? 'BILL', category: b.category ?? 'home', assigneeId: assignee?.id ?? null } });
  }
  @Feature('family.bills') @Patch('bills/:id') async editBill(@Uid() uid: string, @Param('id') id: string, @Body() b: { title?: string; amount?: number; dueDay?: number; assigneeId?: string | null }) {
    const c = await this.ctx(uid);
    this.must(canManage(c.me, c.s));
    const data: any = {};
    if (b.title) data.title = String(b.title).slice(0, 60);
    if (b.amount != null) data.amount = String(Number(b.amount));
    if (b.dueDay) data.dueDay = Math.min(28, Math.max(1, Number(b.dueDay)));
    if ('assigneeId' in b) data.assigneeId = c.members.find((m) => m.id === b.assigneeId && isAdult(m))?.id ?? null;
    await this.db.familyBill.updateMany({ where: { id, familyId: c.fam.id }, data });
    return this.bills(uid);
  }
  @Feature('family.bills') @Delete('bills/:id') async delBill(@Uid() uid: string, @Param('id') id: string) {
    const c = await this.ctx(uid);
    this.must(canManage(c.me, c.s));
    await this.db.familyBill.deleteMany({ where: { id, familyId: c.fam.id } });
    return { ok: true };
  }
  /** The assignee or anyone who may manage marks it paid; the amount posts from the chosen wallet. */
  @Feature('family.bills') @Post('bills/:id/pay') async payBill(@Uid() uid: string, @Param('id') id: string, @Body() b: { walletId?: string; amount?: number }) {
    const c = await this.ctx(uid);
    const bill = await this.db.familyBill.findFirst({ where: { id, familyId: c.fam.id } });
    if (!bill) throw new NotFoundException('Bill not found');
    this.must(isAdult(c.me) && (bill.assigneeId === c.me.id || canManage(c.me, c.s) || !bill.assigneeId));
    if (b.walletId) {
      const w = await this.db.familyWallet.findFirst({ where: { id: b.walletId, familyId: c.fam.id } });
      if (!w || canAddTo(c.me, w, { ...c.s, adultRequestOver: null }) !== true) throw new BadRequestException('Choose a family wallet');
      await this.db.familyTransaction.create({ data: { familyId: c.fam.id, walletId: w.id, memberId: c.me.id, memberName: c.me.name, type: 'EXPENSE', amount: String(Number(b.amount ?? bill.amount)), category: bill.category, noteEnc: enc(bill.title), date: toDate(c.today), kind: 'BILL' } });
      await this.checkBudget(c, bill.category, c.today);
    }
    await this.db.familyBill.update({ where: { id }, data: { paidMonth: c.month } });
    return this.bills(uid);
  }

  // ---- goals ----------------------------------------------------------------------------------------------------------
  private async goalsView(c: Ctx) {
    const goals = await this.db.familyGoal.findMany({ where: { familyId: c.fam.id }, orderBy: { createdAt: 'asc' } });
    const deps = goals.length ? await this.db.familyDeposit.findMany({ where: { goalId: { in: goals.map((g) => g.id) } } }) : [];
    return goals.map((g) => {
      const ds = deps.filter((d) => d.goalId === g.id);
      const saved = ds.reduce((s, d) => s + P(d.amount), 0);
      const by = new Map<string, { name: string; amount: number }>();
      for (const d of ds) { const k = d.match ? 'match' : d.memberId; const e = by.get(k) ?? { name: d.match ? 'Match' : d.memberName, amount: 0 }; e.amount += P(d.amount); by.set(k, e); }
      return { id: g.id, title: g.title, icon: g.icon, target: Number(g.target), saved: T(saved), pct: Number(g.target) ? Math.min(100, Math.round((T(saved) / Number(g.target)) * 100)) : 0, deadline: g.deadline ? dstr(g.deadline) : null, forMemberId: g.forMemberId, matchPct: g.matchPct, done: !!g.doneAt, by: [...by.values()].map((x) => ({ ...x, amount: T(x.amount) })) };
    });
  }
  @Feature('family.goals') @Get('goals') async goals(@Uid() uid: string) { const c = await this.ctx(uid); return (await this.goalsView(c)).filter((g) => isAdult(c.me) || g.forMemberId === c.me.id); }
  @Feature('family.goals') @Post('goals') async addGoal(@Uid() uid: string, @Body() b: { title: string; target: number; icon?: string; deadline?: string; forMemberId?: string; matchPct?: number }) {
    need(b, 'title', 'target');
    const c = await this.ctx(uid);
    this.must(canManage(c.me, c.s));
    const kid = b.forMemberId ? c.members.find((m) => m.id === b.forMemberId && (m.role === 'TEEN' || m.role === 'CHILD')) : null;
    return this.db.familyGoal.create({ data: { familyId: c.fam.id, title: String(b.title).slice(0, 60), target: String(Number(b.target)), icon: b.icon ?? 'target', deadline: b.deadline && DATE_RE.test(b.deadline) ? toDate(b.deadline) : null, forMemberId: kid?.id ?? null, matchPct: kid ? Math.min(100, Math.max(0, Number(b.matchPct ?? 0))) : 0 } });
  }
  @Feature('family.goals') @Delete('goals/:id') async delGoal(@Uid() uid: string, @Param('id') id: string) {
    const c = await this.ctx(uid);
    this.must(canManage(c.me, c.s));
    await this.db.familyDeposit.deleteMany({ where: { goalId: id, familyId: c.fam.id } });
    await this.db.familyGoal.deleteMany({ where: { id, familyId: c.fam.id } });
    return { ok: true };
  }
  /** Each member's deposits show on the ring. A kid's goal can carry a parent match, paid from a family wallet. */
  @Feature('family.goals') @Post('goals/:id/deposit') async deposit(@Uid() uid: string, @Param('id') id: string, @Body() b: { amount: number; walletId?: string; forMemberId?: string }) {
    need(b, 'amount');
    const c = await this.ctx(uid);
    const g = await this.db.familyGoal.findFirst({ where: { id, familyId: c.fam.id } });
    if (!g) throw new NotFoundException('Goal not found');
    const amount = Number(b.amount);
    if (!(amount > 0)) throw new BadRequestException('Enter an amount');
    // a parent can deposit on behalf of a child profile
    let who = c.me;
    if (b.forMemberId && b.forMemberId !== c.me.id) { this.must(isAdult(c.me)); who = c.members.find((m) => m.id === b.forMemberId && m.role === 'CHILD' && !m.leftAt) ?? null; if (!who) throw new BadRequestException('Member not found'); }
    this.must(isAdult(c.me) || g.forMemberId === c.me.id);
    const src = b.walletId ? await this.db.familyWallet.findFirst({ where: { id: b.walletId, familyId: c.fam.id } }) : null;
    if (src) {
      this.must(canAddTo(c.me, src, { ...c.s, adultRequestOver: null }) === true || (who.role === 'CHILD' && isAdult(c.me) && src.memberId === who.id));
      await this.db.familyTransaction.create({ data: { familyId: c.fam.id, walletId: src.id, memberId: c.me.id, memberName: c.me.name, type: 'EXPENSE', amount: String(amount), category: 'savings', noteEnc: enc(g.title), date: toDate(c.today), kind: 'GOAL' } });
    }
    await this.db.familyDeposit.create({ data: { goalId: g.id, familyId: c.fam.id, memberId: who.id, memberName: who.name, amount: String(amount), date: toDate(c.today) } });
    if (g.matchPct > 0 && g.forMemberId === who.id) {
      const match = Math.round((amount * g.matchPct) / 100);
      if (match > 0) await this.db.familyDeposit.create({ data: { goalId: g.id, familyId: c.fam.id, memberId: c.fam.ownerId, memberName: 'Match', amount: String(match), match: true, date: toDate(c.today) } });
    }
    const v = (await this.goalsView(c)).find((x) => x.id === g.id)!;
    if (v.saved >= v.target && !g.doneAt) {
      await this.db.familyGoal.update({ where: { id: g.id }, data: { doneAt: new Date() } });
      await this.notify(c.members.filter((m) => !m.leftAt && m.userId).map((m) => m.userId), 'FAMILY', { en: `Goal reached: ${g.title}`, bn: `লক্ষ্য পূরণ: ${g.title}` }, await this.p2.coach(uid, 'FAMILY_GOAL', { title: g.title }));
    }
    return v;
  }

  // ---- pocket money and requests --------------------------------------------------------------------------------------
  @Feature('family.pocketMoney') @Get('allowances') async allowances(@Uid() uid: string) {
    const c = await this.ctx(uid);
    const rows = await this.db.allowance.findMany({ where: { familyId: c.fam.id, active: true, ...(isAdult(c.me) ? {} : { memberId: c.me.id }) } });
    const cfg = await this.db.appConfig.findUnique({ where: { key: 'family.allowancePresets' } });
    return { rows: rows.map((a) => ({ ...a, amount: Number(a.amount), nextDate: dstr(a.nextDate), memberName: c.members.find((m) => m.id === a.memberId)?.name })), presets: cfg?.value ?? allowancePresets };
  }
  @Feature('family.pocketMoney') @Post('allowances') async addAllowance(@Uid() uid: string, @Body() b: { memberId: string; amount: number; period?: string; fromWalletId: string; start?: string }) {
    need(b, 'memberId', 'amount', 'fromWalletId');
    const c = await this.ctx(uid);
    this.must(canManage(c.me, c.s));
    const kid = c.members.find((m) => m.id === b.memberId && !m.leftAt && (m.role === 'TEEN' || m.role === 'CHILD'));
    if (!kid) throw new BadRequestException('Pocket money is for teens and children');
    const w = await this.db.familyWallet.findFirst({ where: { id: b.fromWalletId, familyId: c.fam.id, archived: false, kind: { in: KINDS } } });
    if (!w) throw new BadRequestException('Choose a family wallet');
    await this.pocketOf(c.fam.id, kid.id);
    await this.db.allowance.updateMany({ where: { familyId: c.fam.id, memberId: kid.id, active: true }, data: { active: false } });
    const start = b.start && DATE_RE.test(b.start) && b.start >= c.today ? b.start : c.today;
    return this.db.allowance.create({ data: { familyId: c.fam.id, memberId: kid.id, fromWalletId: w.id, amount: String(Math.max(1, Number(b.amount))), period: b.period === 'MONTHLY' ? 'MONTHLY' : 'WEEKLY', nextDate: toDate(start) } });
  }
  @Feature('family.pocketMoney') @Delete('allowances/:id') async stopAllowance(@Uid() uid: string, @Param('id') id: string) {
    const c = await this.ctx(uid);
    this.must(canManage(c.me, c.s));
    await this.db.allowance.updateMany({ where: { id, familyId: c.fam.id }, data: { active: false } });
    return { ok: true };
  }
  /** "How much did you spend and save today" for a teen's own pocket. */
  @Feature('family.pocketMoney') @Get('pocket') async pocket(@Uid() uid: string, @Query('memberId') memberId?: string) {
    const c = await this.ctx(uid);
    const target = memberId && isAdult(c.me) ? c.members.find((m) => m.id === memberId) : c.me;
    if (!target) throw new NotFoundException('Member not found');
    const w = await this.pocketOf(c.fam.id, target.id);
    const bal = (await this.wallets(c.fam.id)).find((x) => x.id === w.id);
    const tx = await this.db.familyTransaction.findMany({ where: { familyId: c.fam.id, OR: [{ walletId: w.id }, { toWalletId: w.id }] }, orderBy: { date: 'desc' }, take: 50 });
    const today = tx.filter((t) => dstr(t.date) === c.today);
    const spentToday = today.filter((t) => t.walletId === w.id && t.type === 'EXPENSE').reduce((s, t) => s + Number(t.amount), 0);
    const goals = (await this.goalsView(c)).filter((g) => g.forMemberId === target.id);
    return { wallet: bal, spentToday, entries: tx.map((t) => ({ id: t.id, type: t.walletId === w.id ? t.type : 'INCOME', amount: Number(t.amount), category: t.category, note: dec(t.noteEnc), date: dstr(t.date), kind: t.kind })), goals, line: target.userId ? await this.p2.coach(target.userId, 'FAMILY_TEEN') : null };
  }

  @Feature('family.requests') @Get('requests') async requests(@Uid() uid: string) {
    const c = await this.ctx(uid);
    const rows = await this.db.spendRequest.findMany({ where: { familyId: c.fam.id, ...(isAdult(c.me) ? {} : { memberId: c.me.id }) }, orderBy: { createdAt: 'desc' }, take: 60 });
    return rows.map((r) => ({ id: r.id, memberId: r.memberId, memberName: c.members.find((m) => m.id === r.memberId)?.name ?? '', amount: Number(r.amount), category: r.category, reason: dec(r.reasonEnc), status: r.status, createdAt: r.createdAt, decidedAt: r.decidedAt, mine: r.memberId === c.me.id, canDecide: r.status === 'PENDING' && canApprove(c.me, c.s, r.memberId) }));
  }
  @Feature('family.requests') @Post('requests') async ask(@Uid() uid: string, @Body() b: { amount: number; reason: string; category?: string }) {
    need(b, 'amount', 'reason');
    const c = await this.ctx(uid);
    this.must(canRequest(c.me, c.s), 'Requests are for teens, or adults when the owner set a limit');
    const r = await this.db.spendRequest.create({ data: { familyId: c.fam.id, memberId: c.me.id, amount: String(Math.max(1, Number(b.amount))), category: b.category ?? 'other', reasonEnc: enc(String(b.reason).slice(0, 140))! } });
    const approvers = c.members.filter((m) => m.userId && canApprove(m, c.s, c.me.id)).map((m) => m.userId);
    await this.notify(approvers, 'FAMILY', { en: `${c.me.name} asks for ৳${Number(b.amount)}`, bn: `${c.me.name} ৳${Number(b.amount)} চাইছে` }, { en: String(b.reason).slice(0, 140), bn: String(b.reason).slice(0, 140) });
    return { id: r.id };
  }
  /** One tap: approve posts the amount from the chosen wallet (into the teen's pocket, or as the adult's expense). */
  @Feature('family.requests') @Post('requests/:id/decide') async decide(@Uid() uid: string, @Param('id') id: string, @Body() b: { approve: boolean; walletId?: string }) {
    const c = await this.ctx(uid);
    const r = await this.db.spendRequest.findFirst({ where: { id, familyId: c.fam.id, status: 'PENDING' } });
    if (!r) throw new NotFoundException('Request not found or already decided');
    this.must(canApprove(c.me, c.s, r.memberId));
    const asker = c.members.find((m) => m.id === r.memberId);
    let txId: string | null = null;
    if (b.approve) {
      const w = await this.db.familyWallet.findFirst({ where: { id: b.walletId ?? '', familyId: c.fam.id, archived: false, kind: { in: KINDS } } });
      if (!w) throw new BadRequestException('Choose the wallet to pay from');
      if (asker && asker.role === 'TEEN') {
        const pocket = await this.pocketOf(c.fam.id, asker.id);
        txId = (await this.db.familyTransaction.create({ data: { familyId: c.fam.id, walletId: w.id, toWalletId: pocket.id, memberId: c.me.id, memberName: c.me.name, type: 'TRANSFER', amount: r.amount, category: 'pocket', noteEnc: r.reasonEnc, date: toDate(c.today), kind: 'REQUEST' } })).id;
      } else {
        txId = (await this.db.familyTransaction.create({ data: { familyId: c.fam.id, walletId: w.id, memberId: r.memberId, memberName: asker?.name ?? '', type: 'EXPENSE', amount: r.amount, category: r.category, noteEnc: r.reasonEnc, date: toDate(c.today), kind: 'REQUEST' } })).id;
        await this.checkBudget(c, r.category, c.today);
      }
    }
    await this.db.spendRequest.update({ where: { id }, data: { status: b.approve ? 'APPROVED' : 'DECLINED', walletId: b.walletId ?? null, decidedBy: c.me.id, decidedAt: new Date(), txId } });
    if (asker?.userId) await this.notify([asker.userId], 'FAMILY', b.approve ? { en: 'Your request was approved', bn: 'আপনার অনুরোধ মঞ্জুর হয়েছে' } : { en: 'Your request was not approved this time', bn: 'এবার অনুরোধটি মঞ্জুর হয়নি' }, await this.p2.coach(asker.userId, b.approve ? 'FAMILY_REQUEST_OK' : 'FAMILY_REQUEST_NO'));
    return this.requests(uid);
  }
  @Feature('family.requests') @Post('requests/:id/cancel') async cancel(@Uid() uid: string, @Param('id') id: string) {
    const c = await this.ctx(uid);
    await this.db.spendRequest.updateMany({ where: { id, familyId: c.fam.id, memberId: c.me.id, status: 'PENDING' }, data: { status: 'CANCELLED' } });
    return this.requests(uid);
  }

  // ---- chores rota ----------------------------------------------------------------------------------------------------
  @Feature('family.routines') @Get('chores') async chores(@Uid() uid: string) {
    const c = await this.ctx(uid);
    const rows = await this.db.familyChoreAssignment.findMany({ where: { familyId: c.fam.id, active: true }, orderBy: { createdAt: 'asc' } });
    return rows.map((ch) => ({ id: ch.id, title: ch.title, icon: ch.icon, days: ch.days, reward: ch.reward, rota: ch.rota.map((id) => ({ id, name: c.members.find((m) => m.id === id)?.name ?? '' })), today: rotaFor(ch.rota, c.today, dstr(ch.createdAt)), log: ((ch.log ?? []) as any[]).slice(-14) }));
  }
  @Feature('family.routines') @Post('chores') async addChore(@Uid() uid: string, @Body() b: { title: L | string; icon?: string; rota?: string[]; days?: number[]; reward?: number }) {
    need(b, 'title');
    const c = await this.ctx(uid);
    this.must(canManage(c.me, c.s));
    const title = typeof b.title === 'string' ? { en: b.title, bn: b.title } : b.title;
    const rota = (b.rota ?? []).filter((id) => c.members.some((m) => m.id === id && !m.leftAt));
    return this.db.familyChoreAssignment.create({ data: { familyId: c.fam.id, title, icon: b.icon ?? 'home', rota: rota.length ? rota : [c.me.id], days: (b.days ?? []).filter((d) => d >= 0 && d <= 6), reward: Math.max(0, Math.round(Number(b.reward ?? 0))) } });
  }
  @Feature('family.routines') @Patch('chores/:id') async editChore(@Uid() uid: string, @Param('id') id: string, @Body() b: { rota?: string[]; days?: number[]; reward?: number }) {
    const c = await this.ctx(uid);
    this.must(canManage(c.me, c.s));
    const data: any = {};
    if (b.rota) data.rota = b.rota.filter((x) => c.members.some((m) => m.id === x && !m.leftAt));
    if (b.days) data.days = b.days.filter((d) => d >= 0 && d <= 6);
    if (b.reward != null) data.reward = Math.max(0, Math.round(Number(b.reward)));
    await this.db.familyChoreAssignment.updateMany({ where: { id, familyId: c.fam.id }, data });
    return this.chores(uid);
  }
  @Feature('family.routines') @Delete('chores/:id') async delChore(@Uid() uid: string, @Param('id') id: string) {
    const c = await this.ctx(uid);
    this.must(canManage(c.me, c.s));
    await this.db.familyChoreAssignment.updateMany({ where: { id, familyId: c.fam.id }, data: { active: false } });
    return { ok: true };
  }
  /** The doer (or a parent for a child profile) ticks it; a parent confirms, and only then a reward posts to the pocket. */
  @Feature('family.routines') @Post('chores/:id/done') async doneChore(@Uid() uid: string, @Param('id') id: string, @Body() b: { date?: string; memberId?: string }) {
    const c = await this.ctx(uid);
    const ch = await this.db.familyChoreAssignment.findFirst({ where: { id, familyId: c.fam.id, active: true } });
    if (!ch) throw new NotFoundException('Chore not found');
    const date = b.date && DATE_RE.test(b.date) && b.date <= c.today ? b.date : c.today;
    const doer = b.memberId && isAdult(c.me) ? b.memberId : c.me.id;
    const log = ((ch.log ?? []) as any[]).filter((l) => l.date !== date);
    log.push({ date, memberId: doer, confirmed: isAdult(c.me) && doer !== c.me.id });
    await this.db.familyChoreAssignment.update({ where: { id }, data: { log: log.slice(-120) } });
    if (log[log.length - 1].confirmed) await this.reward(c, ch, doer, date);
    return this.chores(uid);
  }
  @Feature('family.routines') @Post('chores/:id/confirm') async confirmChore(@Uid() uid: string, @Param('id') id: string, @Body() b: { date: string }) {
    const c = await this.ctx(uid);
    const ch = await this.db.familyChoreAssignment.findFirst({ where: { id, familyId: c.fam.id } });
    if (!ch) throw new NotFoundException('Chore not found');
    const log = (ch.log ?? []) as any[];
    const e = log.find((l) => l.date === b.date);
    if (!e) throw new BadRequestException('Not ticked yet');
    this.must(canConfirmChore(c.me, e.memberId));
    if (!e.confirmed) { e.confirmed = true; await this.db.familyChoreAssignment.update({ where: { id }, data: { log } }); await this.reward(c, ch, e.memberId, b.date); }
    return this.chores(uid);
  }
  private async reward(c: Ctx, ch: { reward: number; title: any }, memberId: string, date: string) {
    const m = c.members.find((x) => x.id === memberId);
    if (!ch.reward || !m || (m.role !== 'TEEN' && m.role !== 'CHILD')) return;
    const from = await this.db.familyWallet.findFirst({ where: { familyId: c.fam.id, archived: false, kind: { in: KINDS } }, orderBy: { createdAt: 'asc' } });
    const pocket = await this.pocketOf(c.fam.id, m.id);
    await this.db.familyTransaction.create({ data: { familyId: c.fam.id, walletId: from?.id ?? null, toWalletId: pocket.id, memberId: c.me.id, memberName: c.me.name, type: from ? 'TRANSFER' : 'INCOME', amount: String(ch.reward), category: 'pocket', noteEnc: enc((ch.title as L).bn ?? ''), date: toDate(date), kind: 'REWARD', ...(from ? {} : { walletId: pocket.id, toWalletId: null }) } });
  }

  // ---- family bazar (shared Phase 2 planner) --------------------------------------------------------------------------
  private famKey(familyId: string) { return `family:${familyId}`; }
  private async bazarPlan(familyId: string, month: string, create = true): Promise<any> {
    const key = this.famKey(familyId);
    let plan = await this.db.bazarPlan.findUnique({ where: { userId_month: { userId: key, month } }, include: { items: { orderBy: [{ run: 'asc' }, { sortOrder: 'asc' }] } } });
    if (!plan && create) {
      const size = await this.db.familyMember.count({ where: { familyId, leftAt: null } });
      const staples = await this.db.bazarStaple.findMany({ orderBy: { sortOrder: 'asc' } });
      const p = await this.db.bazarPlan.create({ data: { userId: key, month, familySize: Math.max(1, size) } });
      await this.db.bazarItem.createMany({ data: staples.map((s, i) => { const qty = Math.round(s.perPerson * Math.max(1, size) * 100) / 100; return { planId: p.id, stapleId: s.id, name: (s.name as L).en, qty, unit: s.unit, run: s.run, price: Math.round(s.pricePerUnit * qty), sortOrder: i }; }) });
      plan = await this.db.bazarPlan.findUnique({ where: { id: p.id }, include: { items: { orderBy: [{ run: 'asc' }, { sortOrder: 'asc' }] } } });
    }
    if (!plan) return null;
    const est = plan.items.reduce((s, i) => s + (i.run === 'WEEKLY' ? i.price * 4 : i.price), 0);
    return { ...plan, estimate: est, bought: plan.items.filter((i) => i.done).reduce((s, i) => s + (i.run === 'WEEKLY' ? i.price * 4 : i.price), 0) };
  }
  @Feature('family.bazar') @Get('bazar') async bazar(@Uid() uid: string, @Query('month') month?: string) {
    const c = await this.ctx(uid);
    this.must(isAdult(c.me));
    const plan = await this.bazarPlan(c.fam.id, month ?? c.month);
    const stapleNames = new Map((await this.db.bazarStaple.findMany({ select: { id: true, name: true } })).map((s) => [s.id, s.name]));
    return { ...plan, items: plan.items.map((i: any) => ({ ...i, label: i.stapleId ? stapleNames.get(i.stapleId) : { en: i.name, bn: i.name } })) };
  }
  @Feature('family.bazar') @Put('bazar') async setBazar(@Uid() uid: string, @Body() b: { familySize?: number; budget?: number }) {
    const c = await this.ctx(uid);
    this.must(canManage(c.me, c.s));
    const key = this.famKey(c.fam.id);
    const plan = await this.db.bazarPlan.findUnique({ where: { userId_month: { userId: key, month: c.month } } });
    if (plan) { await this.db.bazarItem.deleteMany({ where: { planId: plan.id } }); await this.db.bazarPlan.delete({ where: { id: plan.id } }); }
    await this.bazarPlan(c.fam.id, c.month);
    const size = Math.max(1, Math.min(20, Number(b.familySize ?? 0))) || undefined;
    if (size) {
      const p = await this.db.bazarPlan.findUniqueOrThrow({ where: { userId_month: { userId: key, month: c.month } }, include: { items: true } });
      const staples = new Map((await this.db.bazarStaple.findMany()).map((s) => [s.id, s]));
      await this.db.bazarPlan.update({ where: { id: p.id }, data: { familySize: size, budget: String(Number(b.budget ?? 0)) } });
      for (const i of p.items) { const s = i.stapleId ? staples.get(i.stapleId) : null; if (s) { const qty = Math.round(s.perPerson * size * 100) / 100; await this.db.bazarItem.update({ where: { id: i.id }, data: { qty, price: Math.round(s.pricePerUnit * qty) } }); } }
    }
    return this.bazar(uid);
  }
  /** Any adult ticks items live in bazar mode; the app polls every few seconds while the list is open. */
  @Feature('family.bazar') @Patch('bazar/items/:id') async tick(@Uid() uid: string, @Param('id') id: string, @Body() b: { done?: boolean; price?: number; qty?: number; unit?: string }) {
    const c = await this.ctx(uid);
    this.must(isAdult(c.me));
    const it = await this.db.bazarItem.findFirst({ where: { id, plan: { userId: this.famKey(c.fam.id) } } });
    if (!it) throw new NotFoundException('Item not found');
    const data: any = {};
    if (typeof b.done === 'boolean') data.done = b.done;
    if (b.price != null) data.price = Math.max(0, Math.round(Number(b.price)));
    if (b.qty != null && Number(b.qty) > 0) data.qty = Math.round(Number(b.qty) * 100) / 100;
    if (typeof b.unit === 'string' && b.unit.trim()) data.unit = b.unit.trim().slice(0, 12);
    return this.db.bazarItem.update({ where: { id }, data });
  }
  @Feature('family.bazar') @Post('bazar/items') async addItem(@Uid() uid: string, @Body() b: { name: string; qty?: number; unit?: string; price?: number }) {
    need(b, 'name');
    const c = await this.ctx(uid);
    this.must(isAdult(c.me));
    const plan = await this.bazarPlan(c.fam.id, c.month);
    return this.db.bazarItem.create({ data: { planId: plan.id, name: String(b.name).slice(0, 40), qty: Number(b.qty ?? 1), unit: b.unit ?? 'piece', price: Math.round(Number(b.price ?? 0)), sortOrder: 999 } });
  }
  /** After shopping, the spend posts to the family budget under বাজার. */
  @Feature('family.bazar') @Post('bazar/post') async postBazar(@Uid() uid: string, @Body() b: { walletId: string; amount: number; note?: string }) {
    need(b, 'walletId', 'amount');
    return this.addTx(uid, { walletId: b.walletId, amount: b.amount, category: 'bazar', note: b.note ?? 'Bazar', type: 'EXPENSE' }).then(async (r) => {
      await this.db.familyTransaction.update({ where: { id: r.id }, data: { kind: 'BAZAR' } });
      return r;
    });
  }
}

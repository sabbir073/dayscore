import { BadRequestException, Body, Controller, Get, Header, NotFoundException, Param, Patch, Post, Query } from '@nestjs/common';
import { Uid, addDays, dstr, need, toDate } from './common';
import { Feature } from './features';
import { Db } from './db';
import { P2 } from './p2';

const P = (v: unknown) => Math.round(Number(v ?? 0) * 100);
const T = (p: number) => (p / 100).toFixed(2);

@Controller('finance')
export class MoneyController2 {
  constructor(private db: Db, private p2: P2) {}

  /** Balance = opening + income - expense - transfers out (with fee) + transfers in. */
  @Feature('money.accounts') @Get('accounts') async accounts(@Uid() uid: string) {
    const [accs, tx] = await Promise.all([
      this.db.account.findMany({ where: { userId: uid, archived: false }, orderBy: { createdAt: 'asc' } }),
      this.db.transaction.findMany({ where: { userId: uid, OR: [{ accountId: { not: null } }, { toAccountId: { not: null } }] }, select: { type: true, amount: true, fee: true, accountId: true, toAccountId: true } }),
    ]);
    const rows = accs.map((a) => {
      let p = P(a.opening);
      for (const t of tx) {
        if (t.accountId === a.id) p += t.type === 'INCOME' ? P(t.amount) : -(P(t.amount) + (t.type === 'TRANSFER' ? P(t.fee) : 0));
        if (t.toAccountId === a.id && t.type === 'TRANSFER') p += P(t.amount);
      }
      return { ...a, userId: undefined, balance: T(p) };
    });
    return { accounts: rows, total: T(rows.reduce((s, a) => s + P(a.balance), 0)) };
  }
  @Feature('money.accounts') @Post('accounts') async addAccount(@Uid() uid: string, @Body() b: { name: string; kind?: string; opening?: number; number?: string; note?: string }) {
    need(b, 'name');
    return this.db.account.create({ data: { userId: uid, name: String(b.name).slice(0, 40), kind: b.kind ?? 'CASH', opening: String(b.opening ?? 0), number: b.number ? String(b.number).replace(/[^0-9]/g, '').slice(-14) || null : null, note: b.note ? String(b.note).slice(0, 40) : null } });
  }
  @Feature('money.accounts') @Patch('accounts/:id') async editAccount(@Uid() uid: string, @Param('id') id: string, @Body() b: { name?: string; number?: string | null; note?: string | null }) {
    const a = await this.db.account.findFirst({ where: { id, userId: uid } });
    if (!a) throw new NotFoundException('Account not found');
    const row = await this.db.account.update({ where: { id }, data: {
      ...(b.name ? { name: String(b.name).slice(0, 40) } : {}),
      ...(b.number !== undefined ? { number: b.number ? String(b.number).replace(/[^0-9]/g, '').slice(-14) || null : null } : {}),
      ...(b.note !== undefined ? { note: b.note ? String(b.note).slice(0, 40) : null } : {}),
    } });
    return { ...row, userId: undefined };
  }
  @Feature('money.accounts') @Post('accounts/:id/archive') async archive(@Uid() uid: string, @Param('id') id: string) {
    await this.db.account.updateMany({ where: { id, userId: uid }, data: { archived: true } });
    return { ok: true };
  }

  @Feature('money.accounts') @Post('transfer') async transfer(@Uid() uid: string, @Body() b: { from: string; to: string; amount: number; fee?: number; note?: string; date?: string }) {
    need(b, 'from', 'to', 'amount');
    if (b.from === b.to) throw new BadRequestException('Pick two different accounts');
    const n = await this.db.account.count({ where: { userId: uid, id: { in: [b.from, b.to] } } });
    if (n !== 2) throw new NotFoundException('Account not found');
    const tx = await this.db.transaction.create({ data: { userId: uid, type: 'TRANSFER', amount: String(b.amount), fee: b.fee ? String(b.fee) : null, accountId: b.from, toAccountId: b.to, note: b.note ?? '', date: toDate(b.date ?? (await this.p2.today(uid))) } });
    // A transfer fee is a real cost, so it is also booked as an expense.
    if (b.fee && Number(b.fee) > 0) await this.db.transaction.create({ data: { userId: uid, type: 'EXPENSE', amount: String(b.fee), categoryId: 'cat_other', note: 'Transfer fee', date: tx.date, tags: ['fee'] } });
    return { ...tx, date: dstr(tx.date) };
  }

  @Feature('money.debts') @Get('debts') async debts(@Uid() uid: string) {
    const today = await this.p2.today(uid);
    const rows = await this.db.debt.findMany({ where: { userId: uid }, include: { payments: { orderBy: { date: 'desc' } } }, orderBy: [{ closed: 'asc' }, { dueDate: 'asc' }] });
    const out = rows.map((d) => {
      const paid = d.payments.reduce((s, p) => s + P(p.amount), 0);
      return { ...d, userId: undefined, dueDate: d.dueDate ? dstr(d.dueDate) : null, paid: T(paid), left: T(Math.max(0, P(d.amount) - paid)), dueInDays: d.dueDate ? Math.round((d.dueDate.getTime() - toDate(today).getTime()) / 86_400_000) : null, payments: d.payments.map((p) => ({ ...p, date: dstr(p.date) })) };
    });
    const open = out.filter((d) => !d.closed);
    return { debts: out, owedToMe: T(open.filter((d) => d.direction === 'LENT').reduce((s, d) => s + P(d.left), 0)), iOwe: T(open.filter((d) => d.direction === 'BORROWED').reduce((s, d) => s + P(d.left), 0)) };
  }
  @Feature('money.debts') @Post('debts') async addDebt(@Uid() uid: string, @Body() b: { direction: string; person: string; amount: number; dueDate?: string; note?: string }) {
    need(b, 'direction', 'person', 'amount');
    return this.db.debt.create({ data: { userId: uid, direction: b.direction === 'BORROWED' ? 'BORROWED' : 'LENT', person: String(b.person).slice(0, 40), amount: String(b.amount), dueDate: b.dueDate ? toDate(b.dueDate) : null, note: b.note ?? '' } });
  }
  @Feature('money.debts') @Post('debts/:id/pay') async pay(@Uid() uid: string, @Param('id') id: string, @Body() b: { amount: number; date?: string }) {
    const d = await this.db.debt.findFirst({ where: { id, userId: uid }, include: { payments: true } });
    if (!d) throw new NotFoundException('Not found');
    await this.db.debtPayment.create({ data: { debtId: id, amount: String(b.amount), date: toDate(b.date ?? (await this.p2.today(uid))) } });
    const paid = d.payments.reduce((s, p) => s + P(p.amount), 0) + P(b.amount);
    const closed = paid >= P(d.amount);
    if (closed) await this.db.debt.update({ where: { id }, data: { closed: true } });
    return { ok: true, closed, earned: closed ? await this.p2.award(uid, ['DEBT_CLEARED']) : [] };
  }

  @Feature('money.savings') @Post('savings/:id/deposit') async deposit(@Uid() uid: string, @Param('id') id: string, @Body() b: { amount: number; date?: string }) {
    const g = await this.db.savingsGoal.findFirst({ where: { id, userId: uid } });
    if (!g) throw new NotFoundException('Goal not found');
    await this.db.savingsDeposit.create({ data: { userId: uid, goalId: id, amount: String(b.amount), date: toDate(b.date ?? (await this.p2.today(uid))) } });
    const row = await this.db.savingsGoal.update({ where: { id }, data: { saved: T(P(g.saved) + P(b.amount)) } });
    const reached = P(row.saved) >= P(row.target);
    return { ...row, percent: Math.round((Number(row.saved) / Number(row.target)) * 100), earned: reached ? await this.p2.award(uid, ['SAVINGS_GOAL']) : [] };
  }
  @Feature('money.savings') @Get('savings/:id/deposits') async deposits(@Uid() uid: string, @Param('id') id: string) {
    const rows = await this.db.savingsDeposit.findMany({ where: { userId: uid, goalId: id }, orderBy: { date: 'desc' } });
    return rows.map((r) => ({ ...r, date: dstr(r.date) }));
  }

  /** Recurring items that are due. Auto-post ones are booked; the rest are returned for one-tap confirmation. */
  @Feature('money.recurring') @Post('recurring/run') async runRecurring(@Uid() uid: string) {
    const today = await this.p2.today(uid);
    const due = await this.db.recurringRule.findMany({ where: { userId: uid, active: true, nextDate: { lte: toDate(today) } } });
    const posted = [];
    for (const r of due.filter((x) => x.autoPost)) {
      posted.push(await this.db.transaction.create({ data: { userId: uid, type: r.type, amount: r.amount, categoryId: r.categoryId, accountId: r.accountId, note: r.title, date: r.nextDate, recurringId: r.id } }));
      await this.db.recurringRule.update({ where: { id: r.id }, data: { nextDate: this.next(r.nextDate, r.freq, r.day) } });
    }
    return { posted: posted.length, waiting: due.filter((x) => !x.autoPost).map((r) => ({ ...r, nextDate: dstr(r.nextDate) })) };
  }
  @Feature('money.recurring') @Post('recurring/:id/confirm') async confirm(@Uid() uid: string, @Param('id') id: string) {
    const r = await this.db.recurringRule.findFirst({ where: { id, userId: uid } });
    if (!r) throw new NotFoundException('Not found');
    await this.db.transaction.create({ data: { userId: uid, type: r.type, amount: r.amount, categoryId: r.categoryId, accountId: r.accountId, note: r.title, date: r.nextDate, recurringId: r.id } });
    await this.db.recurringRule.update({ where: { id }, data: { nextDate: this.next(r.nextDate, r.freq, r.day) } });
    return { ok: true };
  }
  private next(d: Date, freq: string, day: number) {
    if (freq === 'WEEKLY') return toDate(addDays(dstr(d), 7));
    const n = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + (freq === 'YEARLY' ? 12 : 1), 1));
    const last = new Date(Date.UTC(n.getUTCFullYear(), n.getUTCMonth() + 1, 0)).getUTCDate();
    n.setUTCDate(Math.min(day, last));
    return n;
  }

  @Feature('money.occasions') @Get('occasions') async occasions(@Uid() uid: string) {
    const rows = await this.db.occasionBudget.findMany({ where: { userId: uid }, orderBy: { startDate: 'desc' } });
    const spent = await this.db.transaction.groupBy({ by: ['occasionId'], where: { userId: uid, occasionId: { in: rows.map((r) => r.id) }, type: 'EXPENSE' }, _sum: { amount: true } });
    const by = new Map(spent.map((s) => [s.occasionId, P(s._sum.amount)]));
    return rows.map((r) => ({ ...r, userId: undefined, startDate: dstr(r.startDate), endDate: dstr(r.endDate), spent: T(by.get(r.id) ?? 0), percent: P(r.amount) ? Math.round(((by.get(r.id) ?? 0) / P(r.amount)) * 100) : 0 }));
  }
  @Feature('money.occasions') @Post('occasions') async addOccasion(@Uid() uid: string, @Body() b: { occasion: string; title: string; amount: number; startDate?: string; days?: number }) {
    need(b, 'title', 'amount');
    const start = b.startDate ?? (await this.p2.today(uid));
    return this.db.occasionBudget.create({ data: { userId: uid, occasion: b.occasion ?? 'CUSTOM', title: b.title, amount: String(b.amount), startDate: toDate(start), endDate: toDate(addDays(start, Number(b.days ?? 30))) } });
  }

  /** Zakat at 2.5% when zakatable wealth is at or above nisab (silver standard by default, as most Bangladeshi scholars advise). */
  @Feature('money.zakat') @Post('zakat') async zakat(@Uid() uid: string, @Body() b: Record<string, number | string>) {
    const cfg = ((await this.db.appConfig.findUnique({ where: { key: 'zakat' } }))?.value ?? {}) as any;
    const n = (k: string) => Math.max(0, Number(b[k] ?? 0));
    const goldPrice = n('goldPricePerGram') || cfg.goldPricePerGram; const silverPrice = n('silverPricePerGram') || cfg.silverPricePerGram;
    const assets = n('cash') + n('bank') + n('mobile') + n('goldGram') * goldPrice + n('silverGram') * silverPrice + n('business') + n('receivables') + n('investments');
    const net = Math.max(0, assets - n('debtsDue'));
    const nisab = b.standard === 'GOLD' ? cfg.nisabGoldGram * goldPrice : cfg.nisabSilverGram * silverPrice;
    const zakat = net >= nisab ? net * (cfg.rate ?? 0.025) : 0;
    const row = await this.db.zakatCalc.create({ data: { userId: uid, inputs: b as object, nisab: nisab.toFixed(2), zakat: zakat.toFixed(2) } });
    return { id: row.id, assets: assets.toFixed(2), net: net.toFixed(2), nisab: nisab.toFixed(2), due: net >= nisab, zakat: zakat.toFixed(2), note: { en: 'This is an estimate. Ask a scholar for your situation.', bn: 'এটি একটি আনুমানিক হিসাব। আপনার অবস্থার জন্য একজন আলেমকে জিজ্ঞেস করুন।' } };
  }

  @Feature('money.reports') @Get('export.csv') @Header('Content-Type', 'text/csv; charset=utf-8') @Header('Content-Disposition', 'attachment; filename="dayscore-money.csv"')
  async csv(@Uid() uid: string, @Query('from') from?: string, @Query('to') to?: string) {
    const [tx, cats, accs] = await Promise.all([
      this.db.transaction.findMany({ where: { userId: uid, ...(from || to ? { date: { ...(from ? { gte: toDate(from) } : {}), ...(to ? { lte: toDate(to) } : {}) } } : {}) }, orderBy: { date: 'asc' } }),
      this.db.finCategory.findMany({ where: { OR: [{ userId: null }, { userId: uid }] } }), this.db.account.findMany({ where: { userId: uid } }),
    ]);
    const c = new Map(cats.map((x) => [x.id, (x.name as any)?.en ?? x.id])); const a = new Map(accs.map((x) => [x.id, x.name]));
    const q = (s: unknown) => `"${String(s ?? '').replace(/"/g, '""')}"`;
    return '﻿' + ['date,type,amount,category,account,to_account,fee,note', ...tx.map((t) => [dstr(t.date), t.type, t.amount, q(c.get(t.categoryId ?? '')), q(a.get(t.accountId ?? '')), q(a.get(t.toAccountId ?? '')), t.fee ?? '', q(t.note)].join(','))].join('\n');
  }
}

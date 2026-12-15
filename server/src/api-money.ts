import { Body, Controller, Get, NotFoundException, Param, Post, Put, Query } from '@nestjs/common';
import { Uid, addDays, dstr, need, toDate } from './common';
import { Feature } from './features';
import { DayService } from './days';
import { Db } from './db';
import { OwnLists } from './api-own';
import { rootOf } from './own-lists';

const monthOf = (d: string) => d.slice(0, 7);
function monthRange(month: string) {
  const [y, m] = month.split('-').map(Number);
  return { gte: new Date(Date.UTC(y, m - 1, 1)), lt: new Date(Date.UTC(y, m, 1)) };
}

@Controller('finance')
export class MoneyController {
  constructor(private db: Db, private days: DayService, private own: OwnLists) {}

  /** All money maths happens in whole poisha (integers) so nothing is ever lost to rounding. */
  private poisha = (v: unknown) => Math.round(Number(v ?? 0) * 100);
  private taka = (p: number) => (p / 100).toFixed(2);

  @Feature('area.money') @Get('summary') async summary(@Uid() uid: string, @Query('month') month?: string) {
    const { today } = await this.days.ctx(uid);
    const m = month ?? monthOf(today);
    const [tx, budget, bills, goals, cats, deposits] = await Promise.all([
      this.db.transaction.findMany({ where: { userId: uid, date: monthRange(m) }, orderBy: [{ date: 'desc' }, { createdAt: 'desc' }] }),
      this.db.budget.findUnique({ where: { userId_month: { userId: uid, month: m } } }),
      this.db.bill.findMany({ where: { userId: uid }, orderBy: { dueDay: 'asc' } }),
      this.db.savingsGoal.findMany({ where: { userId: uid } }),
      this.own.cats(uid, 'MONEY'),
      this.db.savingsDeposit.findMany({ where: { userId: uid, date: monthRange(m) }, select: { amount: true } }),
    ]);
    let income = 0; let expense = 0;
    const byCat = new Map<string, number>();
    for (const t of tx) {
      const p = this.poisha(t.amount);
      if (t.type === 'INCOME') income += p;
      else if (t.type === 'EXPENSE') { expense += p; const top = rootOf(cats, t.categoryId) ?? '-'; byCat.set(top, (byCat.get(top) ?? 0) + p); }
    }
    const lines = ((budget?.lines ?? []) as { categoryId: string; amount: string | number }[]).map((x) => {
      const planned = this.poisha(x.amount); const spent = byCat.get(rootOf(cats, x.categoryId) ?? x.categoryId) ?? 0;
      return { categoryId: x.categoryId, planned: this.taka(planned), spent: this.taka(spent), percent: planned ? Math.round((spent / planned) * 100) : 0 };
    });
    const day = Number(today.slice(8, 10));
    return {
      month: m, income: this.taka(income), expense: this.taka(expense), balance: this.taka(income - expense),
      budget: budget ? { income: budget.income, lines, planned: this.taka(lines.reduce((s, x) => s + this.poisha(x.planned), 0)) } : null,
      byCategory: [...byCat.entries()].map(([categoryId, p]) => ({ categoryId, amount: this.taka(p), percent: expense ? Math.round((p / expense) * 100) : 0 })).sort((a, b) => Number(b.amount) - Number(a.amount)),
      recent: tx.slice(0, 8).map((t) => ({ ...t, userId: undefined, date: dstr(t.date) })),
      bills: bills.map((b) => ({ ...b, userId: undefined, paid: b.paidMonth === m, dueInDays: b.dueDay - day })),
      goals: goals.map((g) => ({ ...g, userId: undefined, percent: Number(g.target) ? Math.round((Number(g.saved) / Number(g.target)) * 100) : 0 })),
      categories: cats,
      savedThisMonth: this.taka(deposits.reduce((a, d) => a + this.poisha(d.amount), 0)),
    };
  }

  @Feature('money.budgets') @Put('budget') async setBudget(@Uid() uid: string, @Body() b: Record<string, any>) {
    need(b, 'income');
    const { today } = await this.days.ctx(uid);
    const month = b.month ?? monthOf(today);
    // The app's budget screen sends `planned`; older callers send `amount`. Both are stored as `amount`.
    const lines = (Array.isArray(b.lines) ? b.lines : []).filter((l: any) => l?.categoryId).map((l: any) => ({ categoryId: String(l.categoryId), amount: Number(l.amount ?? l.planned ?? 0) || 0 }));
    const data = { income: String(b.income), lines };
    await this.db.budget.upsert({ where: { userId_month: { userId: uid, month } }, create: { userId: uid, month, ...data }, update: data });
    return this.summary(uid, month);
  }

  @Feature('money.reports') @Get('report') async report(@Uid() uid: string, @Query('range') range?: string) {
    const { today } = await this.days.ctx(uid);
    const months: string[] = [];
    const [y, m] = today.split('-').map(Number);
    for (let i = 5; i >= 0; i--) months.push(new Date(Date.UTC(y, m - 1 - i, 1)).toISOString().slice(0, 7));
    const tx = await this.db.transaction.findMany({ where: { userId: uid, date: { gte: toDate(`${months[0]}-01`) } } });
    const rows = months.map((mo) => {
      const inM = tx.filter((t) => dstr(t.date).startsWith(mo));
      const sum = (type: string) => inM.filter((t) => t.type === type).reduce((s, t) => s + this.poisha(t.amount), 0);
      return { month: mo, income: this.taka(sum('INCOME')), expense: this.taka(sum('EXPENSE')), saved: this.taka(sum('INCOME') - sum('EXPENSE')) };
    });
    const week = await this.db.transaction.findMany({ where: { userId: uid, type: 'EXPENSE', date: { gte: toDate(addDays(today, -6)), lte: toDate(today) } } });
    const daily = Array.from({ length: 7 }, (_, i) => {
      const d = addDays(today, i - 6);
      return { date: d, amount: this.taka(week.filter((t) => dstr(t.date) === d).reduce((s, t) => s + this.poisha(t.amount), 0)) };
    });
    return { months: rows, daily, ...(await this.range(uid, today, range ?? 'month')) };
  }

  /** Spending by category for this week, month or year, against the one before it. */
  private async range(uid: string, today: string, range: string) {
    const [y, m] = today.split('-').map(Number);
    let from: string; let prevFrom: string; let prevTo: string;
    if (range === 'week') { from = addDays(today, -6); prevFrom = addDays(today, -13); prevTo = addDays(today, -7); }
    else if (range === 'year') { from = `${y}-01-01`; prevFrom = `${y - 1}-01-01`; prevTo = `${y - 1}-${today.slice(5)}`; }
    else {
      from = `${today.slice(0, 7)}-01`;
      const pm = new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 7);
      const last = new Date(Date.UTC(y, m - 1, 0)).getUTCDate();
      prevFrom = `${pm}-01`; prevTo = `${pm}-${String(Math.min(Number(today.slice(8, 10)), last)).padStart(2, '0')}`;
    }
    const tx = await this.db.transaction.findMany({ where: { userId: uid, type: 'EXPENSE', date: { gte: toDate(prevFrom), lte: toDate(today) } }, select: { amount: true, categoryId: true, date: true } });
    const byCat = new Map<string, number>(); let total = 0; let prev = 0;
    for (const t of tx) {
      const d = dstr(t.date); const p = this.poisha(t.amount);
      if (d >= from) { total += p; byCat.set(t.categoryId ?? '-', (byCat.get(t.categoryId ?? '-') ?? 0) + p); }
      else if (d >= prevFrom && d <= prevTo) prev += p;
    }
    const year = range === 'year' ? Array.from({ length: m }, (_, i) => {
      const mo = `${y}-${String(i + 1).padStart(2, '0')}`;
      return { month: mo, expense: this.taka(tx.filter((t) => dstr(t.date).startsWith(mo)).reduce((s, t) => s + this.poisha(t.amount), 0)) };
    }) : undefined;
    return {
      range, from, total: this.taka(total), prevTotal: this.taka(prev), year,
      byCategory: [...byCat.entries()].map(([categoryId, p]) => ({ categoryId, amount: this.taka(p), percent: total ? Math.round((p / total) * 100) : 0 })).sort((a, b) => Number(b.amount) - Number(a.amount)),
    };
  }

  /** Mark a bill paid for this month; an instalment also counts one more payment. */
  @Feature('money.bills') @Post('bills/:id/pay') async payBill(@Uid() uid: string, @Param('id') id: string, @Body() b: { undo?: boolean; log?: boolean; accountId?: string }) {
    const { today } = await this.days.ctx(uid);
    const bill = await this.db.bill.findFirst({ where: { id, userId: uid } });
    if (!bill) throw new NotFoundException('Bill not found');
    const m = monthOf(today);
    if (b?.undo) {
      if (bill.paidMonth !== m) return { ...bill, userId: undefined };
      const logged = await this.db.transaction.findFirst({ where: { userId: uid, type: 'EXPENSE', note: bill.title, amount: bill.amount, date: monthRange(m) }, orderBy: { createdAt: 'desc' } });
      if (logged) await this.db.transaction.delete({ where: { id: logged.id } });
      const back = await this.db.bill.update({ where: { id }, data: { paidMonth: null, paidCount: Math.max(0, bill.paidCount - (bill.kind === 'EMI' ? 1 : 0)) } });
      return { ...back, userId: undefined };
    }
    if (bill.paidMonth === m) return { ...bill, userId: undefined };
    const done = await this.db.bill.update({ where: { id }, data: { paidMonth: m, paidCount: bill.kind === 'EMI' ? bill.paidCount + 1 : bill.paidCount } });
    if (b?.log) await this.db.transaction.create({ data: { userId: uid, type: 'EXPENSE', amount: bill.amount, categoryId: 'cat_rent', note: bill.title, date: toDate(today), accountId: b.accountId ?? null } });
    return { ...done, userId: undefined };
  }
}

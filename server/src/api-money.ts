import { Body, Controller, Get, Put, Query } from '@nestjs/common';
import { Uid, addDays, dstr, need, toDate } from './common';
import { Feature } from './features';
import { DayService } from './days';
import { Db } from './db';

const monthOf = (d: string) => d.slice(0, 7);
function monthRange(month: string) {
  const [y, m] = month.split('-').map(Number);
  return { gte: new Date(Date.UTC(y, m - 1, 1)), lt: new Date(Date.UTC(y, m, 1)) };
}

@Controller('finance')
export class MoneyController {
  constructor(private db: Db, private days: DayService) {}

  /** All money maths happens in whole poisha (integers) so nothing is ever lost to rounding. */
  private poisha = (v: unknown) => Math.round(Number(v ?? 0) * 100);
  private taka = (p: number) => (p / 100).toFixed(2);

  @Feature('area.money') @Get('summary') async summary(@Uid() uid: string, @Query('month') month?: string) {
    const { today } = await this.days.ctx(uid);
    const m = month ?? monthOf(today);
    const [tx, budget, bills, goals, cats] = await Promise.all([
      this.db.transaction.findMany({ where: { userId: uid, date: monthRange(m) }, orderBy: [{ date: 'desc' }, { createdAt: 'desc' }] }),
      this.db.budget.findUnique({ where: { userId_month: { userId: uid, month: m } } }),
      this.db.bill.findMany({ where: { userId: uid }, orderBy: { dueDay: 'asc' } }),
      this.db.savingsGoal.findMany({ where: { userId: uid } }),
      this.db.finCategory.findMany({ where: { OR: [{ userId: null }, { userId: uid }] }, orderBy: { sortOrder: 'asc' } }),
    ]);
    let income = 0; let expense = 0;
    const byCat = new Map<string, number>();
    for (const t of tx) {
      const p = this.poisha(t.amount);
      if (t.type === 'INCOME') income += p;
      else if (t.type === 'EXPENSE') { expense += p; byCat.set(t.categoryId ?? '-', (byCat.get(t.categoryId ?? '-') ?? 0) + p); }
    }
    const lines = ((budget?.lines ?? []) as { categoryId: string; amount: string | number }[]).map((x) => {
      const planned = this.poisha(x.amount); const spent = byCat.get(x.categoryId) ?? 0;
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
    };
  }

  @Feature('money.budgets') @Put('budget') async setBudget(@Uid() uid: string, @Body() b: Record<string, any>) {
    need(b, 'income');
    const { today } = await this.days.ctx(uid);
    const month = b.month ?? monthOf(today);
    const data = { income: String(b.income), lines: Array.isArray(b.lines) ? b.lines : [] };
    await this.db.budget.upsert({ where: { userId_month: { userId: uid, month } }, create: { userId: uid, month, ...data }, update: data });
    return this.summary(uid, month);
  }

  @Feature('money.reports') @Get('report') async report(@Uid() uid: string) {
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
    return { months: rows, daily };
  }
}

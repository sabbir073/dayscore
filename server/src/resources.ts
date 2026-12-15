import { BadRequestException, Body, Controller, Delete, Get, NotFoundException, Param, Patch, Post, Query } from '@nestjs/common';
import { Uid, dstr, pick, toDate } from './common';
import { Feature } from './features';
import { Db } from './db';

type Res = { model: string; fields: string[]; dates?: string[]; required: string[]; order: Record<string, 'asc' | 'desc'>; rangeOn?: string };

/** Simple user-owned lists. Every row belongs to one user and is only ever read or changed by that user. */
export const RESOURCES: Record<string, Res> = {
  notes: { model: 'note', fields: ['title', 'body', 'tag', 'pinned'], required: ['title'], order: { updatedAt: 'desc' } },
  todos: { model: 'todo', fields: ['title', 'done', 'dueDate', 'dueTime', 'priority', 'countsToScore'], dates: ['dueDate'], required: ['title'], order: { createdAt: 'desc' } },
  goals: { model: 'goal', fields: ['scope', 'title', 'icon', 'target', 'progress', 'unit'], required: ['title', 'target'], order: { scope: 'asc' } },
  dates: { model: 'importantDate', fields: ['title', 'date', 'kind', 'greeting', 'repeatYearly'], dates: ['date'], required: ['title', 'date'], order: { date: 'asc' } },
  transactions: { model: 'transaction', fields: ['type', 'amount', 'categoryId', 'note', 'date', 'accountId', 'tags', 'occasionId'], dates: ['date'], required: ['type', 'amount', 'date'], order: { date: 'desc' }, rangeOn: 'date' },
  bills: { model: 'bill', fields: ['title', 'amount', 'dueDay', 'paidMonth', 'remind', 'kind', 'icon', 'installments', 'paidCount'], required: ['title', 'amount', 'dueDay'], order: { dueDay: 'asc' } },
  savings: { model: 'savingsGoal', fields: ['title', 'target', 'saved', 'deadline', 'preset', 'icon'], dates: ['deadline'], required: ['title', 'target'], order: { title: 'asc' } },
  shopping: { model: 'shoppingItem', fields: ['title', 'qty', 'unit', 'group', 'price', 'done'], required: ['title'], order: { group: 'asc' } },
  meals: { model: 'meal', fields: ['date', 'slot', 'title', 'planned', 'kcal'], dates: ['date'], required: ['date', 'slot', 'title'], order: { date: 'asc' }, rangeOn: 'date' },
  moods: { model: 'moodLog', fields: ['date', 'mood', 'note'], dates: ['date'], required: ['date', 'mood'], order: { createdAt: 'desc' }, rangeOn: 'date' },
  study: { model: 'studySession', fields: ['date', 'subject', 'minutes', 'kind'], dates: ['date'], required: ['date', 'subject', 'minutes'], order: { date: 'desc' }, rangeOn: 'date' },
  reminders: { model: 'reminder', fields: ['area', 'kind', 'title', 'note', 'times', 'days', 'channel', 'active', 'refId'], required: ['title'], order: { createdAt: 'desc' } },
  vitals: { model: 'vitalLog', fields: ['date', 'kind', 'value', 'value2'], dates: ['date'], required: ['date', 'kind', 'value'], order: { date: 'desc' }, rangeOn: 'date' },
  recurring: { model: 'recurringRule', fields: ['type', 'title', 'amount', 'categoryId', 'accountId', 'freq', 'day', 'nextDate', 'autoPost', 'active'], dates: ['nextDate'], required: ['title', 'amount', 'nextDate'], order: { nextDate: 'asc' } },
  workouts: { model: 'workoutLog', fields: ['date', 'title', 'minutes'], dates: ['date'], required: ['date', 'title', 'minutes'], order: { date: 'desc' }, rangeOn: 'date' },
};

export function plain(row: any, dates: string[] = []) {
  if (!row) return row;
  const out: Record<string, unknown> = { ...row };
  for (const d of dates) if (out[d] instanceof Date) out[d] = dstr(out[d] as Date);
  delete out.userId;
  return out;
}

@Controller('r/:name')
export class ResourceController {
  constructor(private db: Db) {}

  private res(name: string) {
    const r = RESOURCES[name];
    if (!r) throw new NotFoundException('Unknown list');
    return { r, m: (this.db as any)[r.model] };
  }
  private data(r: Res, body: Record<string, unknown>) {
    const d = pick(body, r.fields);
    for (const f of r.dates ?? []) if (typeof d[f] === 'string') d[f] = toDate(d[f] as string);
    if (r.model === 'importantDate' && typeof d.title === 'string') d.title = { en: d.title, bn: d.title };
    return d;
  }

  @Feature('r:name') @Get() async list(@Uid() uid: string, @Param('name') name: string, @Query() q: Record<string, string>) {
    const { r, m } = this.res(name);
    const where: any = r.model === 'importantDate' ? { OR: [{ userId: uid }, { userId: null }] } : { userId: uid };
    if (r.rangeOn && (q.from || q.to)) where[r.rangeOn] = { ...(q.from ? { gte: toDate(q.from) } : {}), ...(q.to ? { lte: toDate(q.to) } : {}) };
    const rows = await m.findMany({ where, orderBy: r.order, take: 500 });
    return rows.map((x: any) => plain(x, r.dates));
  }

  @Feature('r:name') @Post() async create(@Uid() uid: string, @Param('name') name: string, @Body() body: Record<string, unknown>) {
    const { r, m } = this.res(name);
    const d = this.data(r, body);
    for (const f of r.required) if (d[f] === undefined || d[f] === '') throw new BadRequestException(`${f} is required`);
    return plain(await m.create({ data: { ...d, userId: uid } }), r.dates);
  }

  @Feature('r:name') @Patch(':id') async update(@Uid() uid: string, @Param('name') name: string, @Param('id') id: string, @Body() body: Record<string, unknown>) {
    const { r, m } = this.res(name);
    if (!(await m.findFirst({ where: { id, userId: uid } }))) throw new NotFoundException('Not found');
    return plain(await m.update({ where: { id }, data: this.data(r, body) }), r.dates);
  }

  @Feature('r:name') @Delete(':id') async remove(@Uid() uid: string, @Param('name') name: string, @Param('id') id: string) {
    const { m } = this.res(name);
    await m.deleteMany({ where: { id, userId: uid } });
    return { ok: true };
  }
}

import { Injectable, NotFoundException } from '@nestjs/common';
import { addDays, dstr, ruleMatches, toDate, todayStr } from './common';
import { Db } from './db';
import { CATEGORY_KEY, Features } from './features';

export type DayTask = {
  id: string; title: unknown; category: string; timeOfDay: string; time: string | null; weight: number; icon: string;
  status: 'PENDING' | 'DONE' | 'RESTED' | 'MOVED'; points: number; enrollmentId: string | null;
  areaId?: string | null; circleId?: string | null; routineId?: string | null; hifzId?: string | null; adjusted?: unknown; hidden?: boolean;
};

const STREAK_BADGES: [number, string][] = [[3, 'STREAK_3'], [7, 'STREAK_7'], [30, 'STREAK_30']];

@Injectable()
export class DayService {
  constructor(private db: Db, private features: Features) {}

  async ctx(userId: string) {
    const user = await this.db.user.findUnique({ where: { id: userId }, include: { profile: true } });
    if (!user) throw new NotFoundException('Account not found');
    const profile = user.profile ?? (await this.db.profile.create({ data: { userId } }));
    return { user, profile, today: todayStr(profile.timezone) };
  }

  /** The task list of one calendar day, with each task's status. */
  async tasks(userId: string, date: string): Promise<DayTask[]> {
    const [tasks, logs] = await Promise.all([
      this.db.userTask.findMany({ where: { userId, active: true }, orderBy: [{ time: 'asc' }, { createdAt: 'asc' }] }),
      this.db.taskLog.findMany({ where: { userId, date: toDate(date) } }),
    ]);
    const byTask = new Map(logs.map((x) => [x.userTaskId, x]));
    // Tasks of a feature admin turned off leave the day (and its possible points), so nobody loses score or streak.
    const off = await this.features.offSet(userId);
    const keyOff = (t: { category: string; routineId: string | null; circleId: string | null; enrollmentId: string | null }) =>
      off.has(CATEGORY_KEY[t.category] ?? '') || (!!t.routineId && off.has('programs.player')) || (!!t.circleId && off.has('social.circles')) || (!!t.enrollmentId && off.has('programs.list'));
    return tasks
      .filter((t) => (ruleMatches(t.rrule, dstr(t.startDate), date) || (t.rrule === 'FREQ=DUE' && byTask.has(t.id))) && (!keyOff(t) || byTask.get(t.id)?.status === 'DONE'))
      .map((t) => {
        const log = byTask.get(t.id);
        return {
          ...(keyOff(t) ? { hidden: true } : {}),
          id: t.id, title: t.title, category: t.category, timeOfDay: t.timeOfDay, time: t.time, weight: t.weight, icon: t.icon,
          status: log?.status ?? 'PENDING', points: log?.points ?? 0, enrollmentId: t.enrollmentId,
          areaId: t.areaId, circleId: t.circleId, routineId: t.routineId, hifzId: t.hifzId, adjusted: t.adjusted,
        };
      });
  }

  /** Rested and moved tasks leave the total, so a rest day never lowers the score. */
  static score(tasks: Pick<DayTask, 'status' | 'weight'>[]) {
    const counted = tasks.filter((t) => t.status === 'DONE' || t.status === 'PENDING');
    const total = counted.reduce((s, t) => s + t.weight, 0);
    const got = counted.filter((t) => t.status === 'DONE').reduce((s, t) => s + t.weight, 0);
    return { score: total === 0 ? 0 : Math.round((got / total) * 100), done: counted.filter((t) => t.status === 'DONE').length, total: counted.length };
  }

  async recompute(userId: string, date: string) {
    const s = DayService.score(await this.tasks(userId, date));
    const key = { userId_date: { userId, date: toDate(date) } };
    const row = await this.db.daySummary.upsert({ where: key, create: { userId, date: toDate(date), ...s }, update: s });
    return row;
  }

  async log(userId: string, taskId: string, date: string, status: 'DONE' | 'RESTED' | 'MOVED' | 'PENDING') {
    const task = await this.db.userTask.findFirst({ where: { id: taskId, userId } });
    if (!task) throw new NotFoundException('Task not found');
    const key = { userTaskId_date: { userTaskId: taskId, date: toDate(date) } };
    if (status === 'PENDING') await this.db.taskLog.deleteMany({ where: { userTaskId: taskId, date: toDate(date) } });
    else {
      const data = { status, points: status === 'DONE' ? task.weight : 0, doneAt: new Date() };
      await this.db.taskLog.upsert({ where: key, create: { userId, userTaskId: taskId, date: toDate(date), ...data }, update: data });
    }
    const summary = await this.recompute(userId, date);
    const earned = await this.award(userId, date, summary);
    return { score: summary.score, done: summary.done, total: summary.total, earned };
  }

  private async award(userId: string, date: string, summary: { score: number; done: number }) {
    const codes: string[] = [];
    if (summary.done > 0) codes.push('FIRST_TASK');
    if (summary.score === 100) codes.push('PERFECT_DAY');
    const { streak } = await this.stats(userId, date);
    for (const [n, code] of STREAK_BADGES) if (streak >= n) codes.push(code);
    const have = new Set((await this.db.userAchievement.findMany({ where: { userId } })).map((a) => a.code));
    const fresh = codes.filter((c) => !have.has(c));
    if (fresh.length) await this.db.userAchievement.createMany({ data: fresh.map((code) => ({ userId, code })), skipDuplicates: true });
    return fresh;
  }

  async range(userId: string, from: string, to: string) {
    const rows = await this.db.daySummary.findMany({ where: { userId, date: { gte: toDate(from), lte: toDate(to) } }, orderBy: { date: 'asc' } });
    return rows.map((r) => ({ date: dstr(r.date), score: r.score, done: r.done, total: r.total, closed: r.closed, feel: r.feel, note: r.note }));
  }

  /** Streak, 30 day consistency and the companion's mood. An untouched today never breaks a streak. */
  async stats(userId: string, today: string) {
    const from = addDays(today, -59);
    const map = new Map((await this.range(userId, from, today)).map((r) => [r.date, r]));
    let streak = 0;
    let cursor = (map.get(today)?.done ?? 0) > 0 ? today : addDays(today, -1);
    while ((map.get(cursor)?.done ?? 0) > 0) { streak++; cursor = addDays(cursor, -1); }
    let active = 0; let sum = 0; let n = 0;
    for (let i = 0; i < 30; i++) {
      const r = map.get(addDays(today, -i));
      if ((r?.done ?? 0) > 0) active++;
      if (i < 3 && r) { sum += r.score; n++; }
    }
    const recent = n ? sum / n : 0;
    const mood = recent >= 80 ? 'JOYFUL' : recent >= 55 ? 'GOOD' : recent >= 25 ? 'CALM' : 'QUIET';
    const avg = [...map.values()].slice(-30);
    return {
      streak, activeDays30: active, consistency30: Math.round((active / 30) * 100), companionMood: mood,
      avgScore30: avg.length ? Math.round(avg.reduce((s, r) => s + r.score, 0) / avg.length) : 0,
    };
  }
}

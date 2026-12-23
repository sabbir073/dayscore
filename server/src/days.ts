import { tripClock, tripFor } from './travel';
import { Change, LOOP_DEFAULTS, mergeCfg, pointsFor, restsFor } from './loop';
import { Injectable, NotFoundException, Optional } from '@nestjs/common';
import { Cycle } from './cycle-service';
import { pausable } from './cycle-engine';
import { addDays, dstr, ruleMatches, toDate, todayStr } from './common';
import { Db } from './db';
import { sickDays } from './sick';
import { prayerKey, prayerTimes, tzOffset } from './prayer-times';
import { CATEGORY_KEY, Features } from './features';
import { coordsFor } from './bd-places';
import { followsFaith } from './faith-follow';

export type DayTask = {
  id: string; title: unknown; category: string; timeOfDay: string; time: string | null; weight: number; icon: string;
  status: 'PENDING' | 'DONE' | 'DONE_LATE' | 'RESTED' | 'MOVED' | 'PAUSED'; points: number; enrollmentId: string | null;
  areaId?: string | null; circleId?: string | null; routineId?: string | null; hifzId?: string | null; adjusted?: unknown; hidden?: boolean;
  catalogId?: string | null; source?: string | null;
};

const STREAK_BADGES: [number, string][] = [[3, 'STREAK_3'], [7, 'STREAK_7'], [30, 'STREAK_30']];

@Injectable()
export class DayService {
  constructor(private db: Db, private features: Features, @Optional() private cycle?: Cycle) {}

  async ctx(userId: string) {
    const user = await this.db.user.findUnique({ where: { id: userId }, include: { profile: true } });
    if (!user) throw new NotFoundException('Account not found');
    const profile = user.profile ?? (await this.db.profile.create({ data: { userId } }));
    // QA center time travel (Phase 4 Part 5.2): only test accounts ever have an offset.
    // A trip abroad: while the place's own date is inside the trip, the day and "now" follow the place's clock.
    const home = todayStr(profile.timezone);
    const abroad = await this.db.tour.findMany({
      where: { timezone: { not: null }, members: { some: { userId } }, startDate: { lte: toDate(addDays(home, 1)) }, endDate: { gte: toDate(addDays(home, -1)) } },
      select: { timezone: true, startDate: true, endDate: true }, orderBy: { startDate: 'desc' }, take: 3,
    }).catch(() => []);
    const clock = abroad.length ? tripClock(abroad.map((t) => ({ timezone: t.timezone, startDate: dstr(t.startDate), endDate: dstr(t.endDate) })), profile.timezone) : { tz: profile.timezone, today: home };
    const today = clock.today;
    const here = clock.tz === profile.timezone ? profile : { ...profile, timezone: clock.tz, homeTimezone: profile.timezone };
    return { user, profile: here, today: user.qaDayOffset ? addDays(today, user.qaDayOffset) : today };
  }

  /** True on a logged period day (cycle tracking on): the coach speaks in its gentlest tone (Part 4.3). */
  async softToday(userId: string) {
    if (!this.cycle) return false;
    const { today } = await this.ctx(userId);
    return !!(await this.cycle.dayState(userId, today))?.period;
  }

  /** The task list of one calendar day, with each task's status. */
  async tasks(userId: string, date: string): Promise<DayTask[]> {
    const [tasks, logs, counts] = await Promise.all([
      this.db.userTask.findMany({ where: { userId, active: true }, orderBy: [{ time: 'asc' }, { createdAt: 'asc' }] }),
      this.db.taskLog.findMany({ where: { userId, date: toDate(date) } }),
      this.db.taskProgress.findMany({ where: { userId, date: toDate(date) } }),
    ]);
    const countOf = new Map(counts.map((c) => [c.userTaskId, c.count]));
    const byTask = new Map(logs.map((x) => [x.userTaskId, x]));
    // Tasks of a feature admin turned off leave the day (and its possible points), so nobody loses score or streak.
    const off = await this.features.offSet(userId);
    const keyOff = (t: { category: string; routineId: string | null; circleId: string | null; enrollmentId: string | null }) =>
      off.has(CATEGORY_KEY[t.category] ?? '') || (!!t.routineId && off.has('programs.player')) || (!!t.circleId && off.has('social.circles')) || (!!t.enrollmentId && off.has('programs.list'));
    // Cycle (Part 4.4): on a period day with the faith pause on, prayer and fasting tasks show "বিরতি" (not missed).
    const cyc = this.cycle ? await this.cycle.dayState(userId, date, todayStr((await this.db.profile.findUnique({ where: { userId }, select: { timezone: true } }))?.timezone ?? 'Asia/Dhaka')) : null;
    const pause = (t: { templateId: string | null; title: unknown; category: string }) => !!cyc && (cyc.pauseFaith || cyc.pauseOther) && pausable(t, { faith: !!cyc.pauseFaith, other: !!cyc.pauseOther });
    // 4.15: while the person is sick, exercise tasks freeze (shown as paused, out of the score), so being ill never costs points.
    const sick = !!(await this.db.healthProfile.findUnique({ where: { userId }, select: { sick: true } }))?.sick && date >= todayStr('Asia/Dhaka', new Date(Date.now() - 86_400_000));
    // M48 F.7 point 6: for 2 days after "I am well" exercise stays resting, so the plan comes back gently.
    const ended = sick ? null : await this.db.sickEpisode.findFirst({ where: { userId, endedAt: { gte: new Date(toDate(date).getTime() - 2 * 86_400_000), lte: new Date(toDate(date).getTime() + 86_400_000) } }, select: { endedAt: true } });
    const frozen = (t: { category: string }) => (sick || !!ended) && t.category === 'FITNESS';
    // M47 E.5: an accepted night check-in rests some items on that day (off day, travel, fasting, sick); never missed.
    const night = await this.db.tomorrowChange.findUnique({ where: { userId_date: { userId, date: toDate(date) } } });
    const rests = night?.acceptedAt ? restsFor(night.changes as Change[]) : new Set<string>();
    const nightRest = (t: { category: string; source: string | null }) => rests.has(t.category) || (!!t.source && rests.has(t.source.toUpperCase()));
    // K.2: the five prayers show at their real time for this date and place, never a fixed seed time.
    const prof = await this.db.profile.findUnique({ where: { userId }, select: { timezone: true, settings: true, wakeTime: true, city: true, religionCode: true } });
    // Faith is opt-in: faith tasks join the day (and the score) only for people who follow them; a done one stays in history.
    const follow = followsFaith(prof?.religionCode, prof?.settings);
    const faithOut = (t: { category: string; id: string }) => !follow && t.category === 'FAITH' && byTask.get(t.id)?.status !== 'DONE';
    const ps = (prof?.settings ?? {}) as { prayerMethod?: string; madhab?: string; lat?: number; lng?: number };
    // M52 H.4 travel mode: on trip days the prayer times are those of the destination, and exercise rests.
    const trip = await tripFor(this.db, userId, date);
    const pt = prayerTimes(date, { method: ps.prayerMethod, madhab: ps.madhab, ...coordsFor(trip?.lat != null ? trip : ps, prof?.city), tz: tzOffset(trip?.tz ?? prof?.timezone ?? 'Asia/Dhaka', date) });
    const timeOf = (t: { anchor: string | null; time: string | null; templateId: string | null; title: unknown }) => {
      if (t.anchor !== 'PRAYER') return t.time;
      const k = prayerKey(t);
      return k ? pt[k] : t.time;
    };
    // Order by the person's own day (from wake time), after prayer times moved, so Asr never sits before Dhuhr.
    const hm = (x: string | null | undefined) => (x && /^\d\d:\d\d/.test(x) ? Number(x.slice(0, 2)) * 60 + Number(x.slice(3, 5)) : null);
    const wake = hm(prof?.wakeTime) ?? 360;
    const rel = (x: string | null) => { const m = hm(x); return m == null ? 9999 : (m - wake + 1440) % 1440; };
    return tasks
      .filter((t) => (ruleMatches(t.rrule, dstr(t.startDate), date) || (t.rrule === 'FREQ=DUE' && byTask.has(t.id))) && (!keyOff(t) || byTask.get(t.id)?.status === 'DONE') && !faithOut(t))
      .map((t) => {
        const log = byTask.get(t.id);
        return {
          ...(keyOff(t) ? { hidden: true } : {}),
          id: t.id, title: t.title, category: t.category, catalogId: t.catalogId, source: t.source, templateId: t.templateId, timeOfDay: t.timeOfDay, time: timeOf(t), weight: t.weight, icon: t.icon, anchor: t.anchor, link: t.link,
          status: (log?.status ?? (pause(t) || frozen(t) ? 'PAUSED' : nightRest(t) || (!!trip && t.category === 'FITNESS') ? 'RESTED' : 'PENDING')) as DayTask['status'], points: log?.points ?? 0, enrollmentId: t.enrollmentId,
          areaId: t.areaId, circleId: t.circleId, routineId: t.routineId, hifzId: t.hifzId, adjusted: t.adjusted,
          mode: t.mode, target: t.target, remind: t.remind, progress: countOf.get(t.id) ?? (log?.status === 'DONE' && t.target ? t.target : 0),
        };
      })
      .sort((a, b) => rel(a.time) - rel(b.time));
  }

  /** Rested and moved tasks leave the total, so a rest day never lowers the score. */
  static score(tasks: Pick<DayTask, 'status' | 'weight'>[], lateShare = LOOP_DEFAULTS.lateShare) {
    const counted = tasks.filter((t) => t.status === 'DONE' || t.status === 'DONE_LATE' || t.status === 'PENDING');
    const total = counted.reduce((s, t) => s + t.weight, 0);
    // M47 E.2d: done after the deadline earns the admin share of its weight (50% by default).
    const got = counted.reduce((s, t) => s + (t.status === 'DONE' ? t.weight : t.status === 'DONE_LATE' ? t.weight * lateShare : 0), 0);
    return { score: total === 0 ? 0 : Math.round((got / total) * 100), done: counted.filter((t) => t.status === 'DONE' || t.status === 'DONE_LATE').length, total: counted.length };
  }

  /** The admin's late share (AppConfig 'loop.defaults'.lateShare). */
  async lateShare() {
    const row = await this.db.appConfig.findUnique({ where: { key: 'loop.defaults' } });
    return mergeCfg(row?.value).lateShare;
  }

  async recompute(userId: string, date: string) {
    const s = DayService.score(await this.tasks(userId, date), await this.lateShare());
    const key = { userId_date: { userId, date: toDate(date) } };
    const row = await this.db.daySummary.upsert({ where: key, create: { userId, date: toDate(date), ...s }, update: s });
    return row;
  }

  async log(userId: string, taskId: string, date: string, status: 'DONE' | 'DONE_LATE' | 'RESTED' | 'MOVED' | 'PENDING', reason?: string | null) {
    const task = await this.db.userTask.findFirst({ where: { id: taskId, userId } });
    if (!task) throw new NotFoundException('Task not found');
    const key = { userTaskId_date: { userTaskId: taskId, date: toDate(date) } };
    if (status === 'PENDING') await this.db.taskLog.deleteMany({ where: { userTaskId: taskId, date: toDate(date) } });
    else {
      const data = { status, points: pointsFor(status, task.weight, await this.lateShare()), doneAt: new Date(), reason: reason ?? null };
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
    // Period days with the faith pause on are neutral: they never break a streak (Part 4.4).
    const neutral = this.cycle ? await this.cycle.pausedDays(userId, from, today) : new Set<string>();
    // M48 F.7: days in sick-day mode freeze the streak (they are skipped, never counted as missed).
    const eps = await this.db.sickEpisode.findMany({ where: { userId, OR: [{ endedAt: null }, { endedAt: { gte: toDate(from) } }] }, select: { startedAt: true, endedAt: true } });
    for (const d of sickDays(eps.map((e) => ({ startedOn: dstr(e.startedAt), endedOn: e.endedAt ? dstr(e.endedAt) : null })), from, today)) neutral.add(d);
    // Streak freezes (PRD forgiveness model): each month gives `freezes` days (2 free, 4 premium, admin-set in AppConfig
    // 'streak.freezes'), used up by themselves on a missed day so one bad day does not end the streak.
    const [cfg, user, prof] = await Promise.all([
      this.db.appConfig.findUnique({ where: { key: 'streak.freezes' } }),
      this.db.user.findUnique({ where: { id: userId }, select: { plan: true } }),
      this.db.profile.findUnique({ where: { userId }, select: { settings: true } }),
    ]);
    // Figma P02: days the person chose to rest with a freeze ("use freeze today"); they count as freezes used.
    const chosen = new Set<string>(((prof?.settings as { freezeDays?: string[] } | null)?.freezeDays ?? []).filter((d) => typeof d === 'string'));
    const conf = (cfg?.value ?? {}) as { free?: number; premium?: number };
    const freezes = user?.plan && user.plan !== 'FREE' ? conf.premium ?? 4 : conf.free ?? 2;
    const used = new Map<string, number>(); // month -> freezes used
    const did = (d: string) => (map.get(d)?.done ?? 0) > 0;
    const earliest = [...map.keys()].find((d) => did(d)) ?? today;
    let cursor = did(today) ? today : addDays(today, -1);
    for (const d of chosen) used.set(d.slice(0, 7), (used.get(d.slice(0, 7)) ?? 0) + 1);
    if (chosen.has(today) && !did(today)) cursor = addDays(today, -1);
    for (;;) {
      if (did(cursor)) { streak++; cursor = addDays(cursor, -1); continue; }
      if (chosen.has(cursor) && cursor >= from) { cursor = addDays(cursor, -1); continue; }
      if (neutral.has(cursor) && cursor >= from) { cursor = addDays(cursor, -1); continue; }
      const m = cursor.slice(0, 7);
      if (cursor > earliest && (used.get(m) ?? 0) < freezes && did(addDays(cursor, -1))) { used.set(m, (used.get(m) ?? 0) + 1); cursor = addDays(cursor, -1); continue; }
      break;
    }
    const month = today.slice(0, 7);
    const freezesLeft = Math.max(0, freezes - (used.get(month) ?? 0));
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
      streak, freezes, freezesLeft, frozenToday: chosen.has(today), activeDays30: active, consistency30: Math.round((active / 30) * 100), companionMood: mood,
      avgScore30: avg.length ? Math.round(avg.reduce((s, r) => s + r.score, 0) / avg.length) : 0,
    };
  }
}

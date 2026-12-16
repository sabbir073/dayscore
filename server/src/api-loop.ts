/**
 * Master Prompt Part E (M47): the daily loop. Today's items with their windows and live state ("এখন যা করার", "আসছে",
 * "আজ সময়মতো হয়নি"), the 48-hour reminder plan the phone schedules locally, done / late / skip / move, the motivation
 * room, the night check-in that changes tomorrow, and level-up offers. Rules live in loop.ts.
 */
import { BackupReminder, Push, backupDue, needsBackup } from './push';
import { tripFor } from './travel';
import { BadRequestException, Body, Controller, Get, NotFoundException, Param, Post, Query } from '@nestjs/common';
import { Ai } from './ai';
import { SickService } from './api-sick';
import { addDays, ADMIN_ROLES, AuthUser, dstr, L, Me, Roles, toDate, Uid } from './common';
import { Db } from './db';
import { DayService } from './days';
import { Feature, FeatureExempt, Features } from './features';
import { PlanController } from './plan-catalog';
import { prayerTimes, prayerKey, tzOffset } from './prayer-times';
import { timeOfDay } from './anchors';
import { bnNum, Change, changesFor, clock, hm, kindOf, LEVELS, offerFor, LoopCfg, mergeCfg, remindersFor, roomHint, stateOf, windowOf } from './loop';
import { coordsFor } from './bd-places';

const REASONS = ['NO_TIME', 'SICK', 'FORGOT', 'NOT_FELT', 'OTHER'];
const AREA_OF: Record<string, string> = { FAITH: 'FAITH', FITNESS: 'FITNESS', FOOD: 'FOOD', SLEEP: 'HEALTH', PHONE: 'MIND', FINANCE: 'MONEY', MIND: 'MIND', FAMILY: 'PEOPLE', WORK: 'WORK', STUDY: 'WORK', CUSTOM: 'HOME' };

const WHY: Record<string, L> = {
  PRAYER: { en: 'Prayer time', bn: 'নামাজের সময়' }, MEDICINE: { en: 'Your medicine', bn: 'আপনার ওষুধ' }, MEAL: { en: 'Eat on time', bn: 'সময়মতো খাবার' },
  WATER: { en: 'A glass of water', bn: 'এক গ্লাস পানি' }, EXERCISE: { en: 'Move your body', bn: 'শরীরটা একটু নাড়ান' }, OTHER: { en: 'From your plan', bn: 'আপনার প্ল্যান থেকে' },
};

@Controller('loop')
export class LoopController {
  constructor(private db: Db, private days: DayService, private ai: Ai, private sick: SickService, private features: Features, private push: Push) {}

  private async isSick(uid: string) { return !!(await this.db.healthProfile.findUnique({ where: { userId: uid }, select: { sick: true } }))?.sick; }

  private async cfg(): Promise<LoopCfg> {
    return mergeCfg((await this.db.appConfig.findUnique({ where: { key: 'loop.defaults' } }))?.value);
  }

  private nowMin(tz: string) {
    const s = new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date());
    return hm(s.replace('24:', '00:'))!;
  }

  /** One day's items with window, tier, state and a reason line. */
  private async dayItems(uid: string, date: string, now: number | null, past: boolean, lang: 'bn' | 'en') {
    const cfg = await this.cfg();
    const [tasks, prof, meds] = await Promise.all([
      this.days.tasks(uid, date),
      this.db.profile.findUnique({ where: { userId: uid } }),
      this.db.onboardingAnswer.findUnique({ where: { userId_key: { userId: uid, key: 'medicines' } } }),
    ]);
    const s = (prof?.settings ?? {}) as any;
    const trip = await tripFor(this.db, uid, date);
    const pt = prayerTimes(date, { method: s.prayerMethod, madhab: s.madhab, ...coordsFor(trip?.lat != null ? trip : s, prof?.city), tz: tzOffset(trip?.tz ?? prof?.timezone ?? 'Asia/Dhaka', date) });
    const food = new Map(((meds?.value ?? []) as any[]).map((m) => [`med:${m.id}`, m.food ?? null]));
    // M49: each picked time of a medicine is its own item; "before food" gets the earlier warning and the meal as its deadline.
    for (const m of await this.db.medicineStock.findMany({ where: { userId: uid, active: true }, select: { id: true, schedule: true } }))
      for (const sl of (((m.schedule as any)?.slots ?? []) as { key: string; food?: string }[])) food.set(`med:${m.id}:${sl.key}`, sl.food === 'BEFORE' || sl.food === 'AFTER' ? sl.food : null);
    const meals = { b: prof?.breakfastTime ?? null, l: prof?.lunchTime ?? null, d: prof?.dinnerTime ?? null };
    const off = new Set(((s.prayerRemindersOff ?? []) as string[]).map((x) => String(x).toLowerCase()));
    return { cfg, pt, meals, prof, items: tasks.filter((t) => !t.hidden).map((t: any) => {
      const prayer = t.anchor === 'PRAYER' || prayerKey(t) ? prayerKey(t) : null;
      const it = { ...t, prayer, food: food.get(t.catalogId) ?? null };
      const w = windowOf(it, cfg, pt, meals);
      const kind = kindOf(it);
      return {
        id: t.id, title: t.title, icon: t.icon, category: t.category, link: t.link ?? null, weight: t.weight, time: t.time, mode: t.mode, target: t.target, progress: t.progress,
        status: t.status, kind, prayer, catalogId: t.catalogId ?? null, source: t.source ?? null, tier: w?.tier ?? 3, windowStart: w?.start ?? null, deadline: w?.deadline ?? null,
        state: stateOf(t.status, w, now ?? 0, past), why: WHY[kind][lang], food: it.food, prayerOff: !!prayer && off.has(prayer), label: (t.title as L)?.[lang] ?? (t.title as L)?.en ?? '',
      };
    }) };
  }

  /** Home (E.2d/E.3): open cards by deadline, the next three coming, what was not done on time, and the full day. */
  @Feature('loop.now') @Get('today') async today(@Uid() uid: string) {
    const { today, user, profile } = await this.days.ctx(uid);
    const lang = user.locale === 'en' ? 'en' : 'bn';
    const now = this.nowMin(profile.timezone);
    const { items } = await this.dayItems(uid, today, now, false, lang);
    const open = items.filter((i) => i.state === 'OPEN').sort((a, b) => hm(a.deadline)! - hm(b.deadline)!);
    const coming = items.filter((i) => i.state === 'COMING').sort((a, b) => hm(a.windowStart)! - hm(b.windowStart)!);
    // M48 F.7 point 4: while the person is sick, nothing lands in the motivation room.
    const sick = await this.isSick(uid);
    const missed = sick ? [] : items.filter((i) => i.state === 'MISSED').sort((a, b) => hm(a.deadline)! - hm(b.deadline)!);
    const timed = items.filter((i) => i.time).sort((a, b) => hm(a.time)! - hm(b.time)!);
    return {
      date: today, now: clock(now), open, coming: coming.slice(0, 3), missed, items, sick,
      summary: { count: items.length, first: timed.find((i) => i.state !== 'DONE') ?? null, left: items.filter((i) => ['OPEN', 'COMING', 'ANYTIME', 'MISSED'].includes(i.state)).length },
    };
  }

  /** E.2b: the next `hours` (default 48) of reminders for the phone to schedule locally; ids are stable. */
  @Feature('loop.now') @Get('reminders') async reminders(@Uid() uid: string, @Query('hours') hours?: string) {
    const r = await this.buildReminders(uid, hours);
    await this.db.profile.update({ where: { userId: uid }, data: { settings: { ...r.settings, remindersFetchedAt: new Date().toISOString() } } });
    return { tz: r.tz, generatedAt: new Date().toISOString(), reminders: r.reminders };
  }
  /** The reminder list itself; `back` minutes moves "now" back so the push backup also sees what just became due. */
  private async buildReminders(uid: string, hours?: string, back = 0) {
    const { today, user, profile } = await this.days.ctx(uid);
    const lang = user.locale === 'en' ? 'en' : 'bn';
    const s = (profile.settings ?? {}) as any;
    const clockNow = this.nowMin(profile.timezone);
    const now = Math.max(0, clockNow - back);
    const span = Math.max(1, Math.min(3, Math.ceil(Number(hours ?? 48) / 24)));
    const out: unknown[] = [];
    for (let d = 0; d < span; d++) {
      const date = addDays(today, d);
      const { cfg, pt, meals, items } = await this.dayItems(uid, date, d === 0 ? now : null, false, lang);
      const budget = Math.max(3, Math.min(20, Number(s.notifyBudget ?? cfg.budget)));
      const quiet = s.quietFrom && s.quietTo ? { from: s.quietFrom, to: s.quietTo } : null;
      const list = items.filter((i) => !i.prayerOff);
      out.push(...remindersFor({ date, items: list as any, now: d === 0 ? now : null, pt, meals, quiet, prayersOn: s.prayerReminders !== false, lang, name: user.name ?? '' }, { ...cfg, budget }));
      // E.2d point 0: one morning summary at wake time (a nudge).
      const wake = profile.wakeTime ?? '06:00';
      const first = items.filter((i) => i.time && i.state !== 'DONE').sort((a, b) => hm(a.time)! - hm(b.time)!)[0];
      if (items.length && (d > 0 || hm(wake)! > now)) out.push({
        key: 'summary', nid: 9000 + d, date, at: wake, deadline: null, tier: 3, kind: 'SUMMARY', items: [], critical: false,
        title: lang === 'bn' ? `আজ আপনার ${bnNum(items.length)}টা কাজ` : `${items.length} things today`,
        body: first ? (lang === 'bn' ? `প্রথমটা ${bnNum(first.time!)}-এ ${first.label}` : `First: ${first.label} at ${first.time}`) : '',
      });
    }
    // M48 F.7: sick-day mode adds a quiet drink reminder every waking hour and the two daily check-ins (today and tomorrow).
    const st = (await this.sick.state(uid)) as any;
    if (st.active || st.watching) for (let d = 0; d < Math.min(2, span); d++) {
      const date = addDays(today, d);
      const later = (at: string) => d > 0 || hm(at)! > now;
      for (const [k, at] of [['am', '09:00'], ['pm', '19:00']] as const) if (later(at)) out.push({ key: `sick-ask-${k}`, nid: 9190 + d * 2 + (k === 'am' ? 0 : 1), date, at, deadline: null, tier: 2, kind: 'SICK', items: [], critical: false, title: lang === 'bn' ? 'আজ কেমন লাগছে?' : 'How do you feel today?', body: lang === 'bn' ? 'ভালো, একই, না খারাপ? এক ট্যাপে জানান।' : 'Better, the same or worse? One tap.', link: '/sick' });
      for (const [i, p] of ((st.plan ?? []) as { key: string; at: string; kind: string; title: L }[]).filter((p) => p.kind === 'FLUID').entries()) if (later(p.at)) out.push({ key: `sick-${p.key}`, nid: 9200 + d * 30 + i, date, at: p.at, deadline: null, tier: 3, kind: 'SICK', items: [], critical: false, quiet: true, title: p.title[lang], body: '', link: '/sick' });
    }
    return { tz: profile.timezone, settings: s as Record<string, unknown>, reminders: out as BackupReminder[], today, clockNow };
  }

  // ---- E.2b point 4: server push backup ---------------------------------------------------------------------------------
  private timer?: ReturnType<typeof setInterval>;
  private sentPush = new Map<string, number>();
  static readonly TICK_MIN = 2;
  onModuleInit() { if (process.env.NODE_ENV !== 'test') this.timer = setInterval(() => void this.pushBackup().catch(() => undefined), LoopController.TICK_MIN * 60_000); }
  onModuleDestroy() { if (this.timer) clearInterval(this.timer); }

  /**
   * Every two minutes: for people whose phone registered for push but has not refreshed its local schedule for 24 hours,
   * send the critical reminders that just became due. One push per reminder per day.
   */
  async pushBackup(at = new Date()): Promise<{ users: number; sent: number }> {
    if (!(await this.push.ready())) return { users: 0, sent: 0 };
    for (const [k, t] of this.sentPush) if (at.getTime() - t > 36 * 3_600_000) this.sentPush.delete(k);
    const sessions = await this.db.session.findMany({ where: { pushToken: { not: null }, lastSeenAt: { gte: new Date(at.getTime() - 30 * 86_400_000) } }, select: { userId: true }, distinct: ['userId'], take: 5000 });
    if (!sessions.length) return { users: 0, sent: 0 };
    const profiles = await this.db.profile.findMany({ where: { userId: { in: sessions.map((x) => x.userId) } }, select: { userId: true, settings: true } });
    const stale = profiles.filter((p) => needsBackup((p.settings as { localScheduleSyncedAt?: string } | null)?.localScheduleSyncedAt, at));
    let sent = 0;
    for (const p of stale) {
      try {
        if (!(await this.features.isOn(p.userId, 'loop.pushBackup'))) continue;
        const r = await this.buildReminders(p.userId, '24', LoopController.TICK_MIN);
        const mine = new Set([...this.sentPush.keys()].filter((k) => k.startsWith(`${p.userId}|`)).map((k) => k.slice(p.userId.length + 1)));
        for (const d of backupDue(r.reminders, r.today, r.clockNow - LoopController.TICK_MIN, r.clockNow, mine)) {
          this.sentPush.set(`${p.userId}|${d.date}|${d.key}`, at.getTime());
          sent += (await this.push.toUser(p.userId, { title: d.title, body: d.body, link: '/home', quiet: d.quiet })).sent;
        }
      } catch { /* one person's plan must not stop the others */ }
    }
    return { users: stale.length, sent };
  }

  /** The app's Firebase start values (public), or ready: false. */
  @FeatureExempt('push setup') @Get('push/config') pushConfig() { return this.push.clientConfig(); }
  /** The phone hands in its push token for this sign-in; an empty token removes it. */
  @FeatureExempt('push setup') @Post('push/token') async pushToken(@Me() me: AuthUser, @Body() b: { token?: string }) {
    const token = typeof b?.token === 'string' && b.token.length >= 20 && b.token.length <= 4096 ? b.token : null;
    // One phone, one sign-in: the same token on an older session is cleared so a reminder is not sent twice.
    if (token) await this.db.session.updateMany({ where: { pushToken: token, id: { not: me.sid } }, data: { pushToken: null } });
    await this.db.session.updateMany({ where: { id: me.sid, userId: me.id }, data: { pushToken: token } });
    return { ok: true, registered: !!token };
  }
  /** Sends one test notification to the person's own phones (Settings → Notifications). */
  @FeatureExempt('push setup') @Post('push/test') async pushTest(@Uid() uid: string) {
    const u = await this.db.user.findUnique({ where: { id: uid }, select: { locale: true } });
    return this.push.toUser(uid, u?.locale === 'en' ? { title: 'DayScore', body: 'Push works on this phone.' } : { title: 'DayScore', body: 'এই ফোনে পুশ নোটিফিকেশন কাজ করছে।' });
  }

  /** The phone reports when it last scheduled locally (E.2b point 4). */
  @Feature('loop.now') @Post('synced') async synced(@Uid() uid: string, @Body() b: { at?: string }) {
    const p = await this.db.profile.findUniqueOrThrow({ where: { userId: uid } });
    await this.db.profile.update({ where: { userId: uid }, data: { settings: { ...((p.settings ?? {}) as object), localScheduleSyncedAt: b?.at ?? new Date().toISOString() } } });
    return { ok: true };
  }

  /** Done from a card, the notification or the room. `late` (or a tick after the deadline from the room) earns the late share. */
  @Feature('core.today') @Post('done/:id') async done(@Uid() uid: string, @Param('id') id: string, @Body() b: { date?: string; late?: boolean; source?: string }) {
    const { today } = await this.days.ctx(uid);
    const date = b?.date ?? today;
    return this.days.log(uid, id, date, b?.late ? 'DONE_LATE' : 'DONE', b?.source ?? null);
  }

  /** "আজ না" / "বাদ দিই" with a reason chip. Rested items leave the score's total, so nobody loses points. */
  @Feature('core.today') @Post('skip/:id') async skip(@Uid() uid: string, @Param('id') id: string, @Body() b: { date?: string; reason?: string }) {
    const { today } = await this.days.ctx(uid);
    const reason = REASONS.includes(String(b?.reason)) ? String(b.reason) : 'OTHER';
    return this.days.log(uid, id, b?.date ?? today, 'RESTED', reason);
  }

  /** "পরে করি": a one-off copy at the new time (today or tomorrow); the original rests today. */
  @Feature('core.today') @Post('move/:id') async move(@Uid() uid: string, @Param('id') id: string, @Body() b: { to?: string; day?: 'today' | 'tomorrow'; date?: string }) {
    const { today } = await this.days.ctx(uid);
    if (!b?.to || hm(b.to) == null) throw new BadRequestException('New time is HH:MM');
    const t = await this.db.userTask.findFirst({ where: { id, userId: uid } });
    if (!t) throw new NotFoundException('Task not found');
    const from = b.date ?? today;
    const date = b.day === 'tomorrow' ? addDays(from, 1) : from;
    const out = await this.days.log(uid, id, from, 'MOVED', 'ROOM');
    const copy = await this.db.userTask.create({ data: {
      userId: uid, title: t.title as object, category: t.category, weight: t.weight, icon: t.icon, link: t.link, source: t.source, catalogId: null,
      time: b.to, anchor: 'CLOCK', offsetMin: 0, timeOfDay: timeOfDay(b.to) as any, rrule: 'FREQ=ONCE', startDate: toDate(date), areaId: t.areaId, mode: t.mode, target: t.target,
    } });
    await this.days.recompute(uid, date);
    return { ...out, moved: { id: copy.id, date, time: b.to } };
  }

  /** E.4 the motivation room: today's items whose time passed, by area, with a hint from the week's skip reasons. */
  @Feature('loop.room') @Get('room') async room(@Uid() uid: string) {
    const { today, user, profile } = await this.days.ctx(uid);
    const lang = user.locale === 'en' ? 'en' : 'bn';
    const { items } = await this.dayItems(uid, today, this.nowMin(profile.timezone), false, lang);
    const missed = (await this.isSick(uid)) ? [] : items.filter((i) => i.state === 'MISSED').sort((a, b) => hm(b.deadline)! - hm(a.deadline)!);
    const week = await this.db.taskLog.findMany({ where: { userId: uid, date: { gte: toDate(addDays(today, -6)) }, status: 'RESTED', reason: { not: null } }, select: { reason: true } });
    const groups = new Map<string, typeof missed>();
    for (const m of missed) { const a = AREA_OF[m.category] ?? 'HOME'; groups.set(a, [...(groups.get(a) ?? []), m]); }
    const st = await this.days.stats(uid, today);
    return {
      date: today, count: missed.length, hint: roomHint(week.map((w) => w.reason!), lang),
      areas: [...groups.entries()].map(([area, list]) => ({ area, items: list.map((m) => ({ ...m, medicineNote: m.kind === 'MEDICINE' })) })),
      line: lang === 'bn' ? (missed.length ? 'সব কাজ সময়মতো হয় না, এটা স্বাভাবিক। একটা দিয়ে শুরু করি?' : 'আজ সব সময়মতো হয়েছে। দারুণ!') : (missed.length ? 'Not everything happens on time, and that is normal. Shall we start with one?' : 'Everything was on time today. Great!'),
      recovery: (st as any).recovery ?? null,
    };
  }

  /** E.5 night check-in: chips and free text become tomorrow's changes, shown for one tap to accept. */
  @Feature('loop.night') @Post('tomorrow') async tomorrow(@Uid() uid: string, @Body() b: { chips?: string[]; text?: string }) {
    const { today } = await this.days.ctx(uid);
    const date = addDays(today, 1);
    const chips = (Array.isArray(b?.chips) ? b.chips : []).map(String).slice(0, 8);
    const text = String(b?.text ?? '').trim().slice(0, 500);
    let extra: { time: string | null; title: string | null }[] = [];
    if (text) {
      const out = await this.ai.ask<{ items: { title: string; time: string | null }[] }>({
        system: 'Read a short note (Bangla or English) about tomorrow and list the extra things to do, each with a short title in the note\'s language and its clock time as 24-hour HH:MM or null. Do not invent anything not in the note.',
        text, maxTokens: 300,
        schema: { type: 'object', properties: { items: { type: 'array', items: { type: 'object', properties: { title: { type: 'string' }, time: { type: ['string', 'null'] } }, required: ['title', 'time'], additionalProperties: false } } }, required: ['items'], additionalProperties: false },
      });
      extra = out?.items?.slice(0, 5) ?? [{ title: text.slice(0, 60), time: (text.match(/\b([01]?\d|2[0-3])[:.]([0-5]\d)\b/) ?? [])[0]?.replace('.', ':') ?? null }];
    }
    const changes = changesFor(chips, extra);
    const row = await this.db.tomorrowChange.upsert({
      where: { userId_date: { userId: uid, date: toDate(date) } },
      create: { userId: uid, date: toDate(date), chips, text: text || null, changes: changes as any },
      update: { chips, text: text || null, changes: changes as any, acceptedAt: null },
    });
    return this.preview(uid, row.id, date, changes);
  }

  private async preview(uid: string, id: string, date: string, changes: Change[]) {
    const { restsFor } = await import('./loop.js');
    const rests = restsFor(changes);
    const tasks = await this.days.tasks(uid, date);
    const rest = tasks.filter((t: any) => t.status === 'PENDING' && (rests.has(t.category) || (t.source && rests.has(String(t.source).toUpperCase()))));
    return { id, date, changes, resting: rest.map((t) => ({ id: t.id, title: t.title, time: t.time })), adding: changes.filter((c) => c.title).map((c) => ({ title: c.title, time: c.time ?? null })) };
  }

  @Feature('loop.night') @Post('tomorrow/accept') async accept(@Uid() uid: string) {
    const { today } = await this.days.ctx(uid);
    const date = addDays(today, 1);
    const row = await this.db.tomorrowChange.findUnique({ where: { userId_date: { userId: uid, date: toDate(date) } } });
    if (!row) throw new NotFoundException('Nothing to accept');
    if (!row.acceptedAt) {
      for (const c of row.changes as Change[]) if (c.title && ['ADD', 'DOCTOR', 'EXAM', 'GUESTS', 'FAST'].includes(c.type)) {
        const time = c.time ?? null;
        await this.db.userTask.create({ data: { userId: uid, title: c.title as object, category: c.type === 'FAST' ? 'FAITH' : 'CUSTOM', weight: 4, icon: c.type === 'DOCTOR' ? 'stethoscope' : 'calendar',
          time, anchor: time ? 'CLOCK' : null, timeOfDay: time ? (timeOfDay(time) as any) : 'ANY', rrule: 'FREQ=ONCE', startDate: toDate(date), source: 'night' } });
      }
      await this.db.tomorrowChange.update({ where: { id: row.id }, data: { acceptedAt: new Date() } });
    }
    return { ok: true, date };
  }

  @Feature('loop.night') @Get('tomorrow') async pending(@Uid() uid: string) {
    const { today } = await this.days.ctx(uid);
    const date = addDays(today, 1);
    const row = await this.db.tomorrowChange.findUnique({ where: { userId_date: { userId: uid, date: toDate(date) } } });
    return row ? { ...(await this.preview(uid, row.id, date, row.changes as Change[])), accepted: !!row.acceptedAt } : null;
  }

  /**
   * E.6: per area, the level (শুরু, নিয়মিত, এগিয়ে), the last 14 days' done share and, when earned, an offer:
   * step up (>= 80% over 14 days) with up to three things to add, or ease off (< 50% over 7 days) with the items to pause.
   * The person always chooses; an answer rests the question for 14 days.
   */
  @Feature('loop.levels') @Get('levels') async levels(@Uid() uid: string) {
    const { today, profile } = await this.days.ctx(uid);
    const from = addDays(today, -14);
    const [tasks, logs] = await Promise.all([
      this.db.userTask.findMany({ where: { userId: uid, active: true, paused: false }, select: { id: true, category: true, rrule: true, startDate: true, title: true, icon: true, catalogId: true, templateId: true, areaId: true } }),
      this.db.taskLog.findMany({ where: { userId: uid, date: { gte: toDate(from), lt: toDate(today) } }, select: { userTaskId: true, status: true, date: true } }),
    ]);
    const { ruleMatches } = await import('./common.js');
    const area = new Map(tasks.map((t) => [t.id, t.areaId ?? AREA_OF[t.category] ?? 'HOME']));
    const plan = new Map<string, { planned: number; done: number; days: Set<string>; planned7: number; done7: number }>();
    const perTask = new Map<string, { planned7: number; done7: number }>();
    for (let i = 1; i <= 14; i++) {
      const d = addDays(today, -i);
      for (const t of tasks) if (ruleMatches(t.rrule, dstr(t.startDate), d)) {
        const a = area.get(t.id)!;
        const p = plan.get(a) ?? { planned: 0, done: 0, days: new Set<string>(), planned7: 0, done7: 0 };
        p.planned++; p.days.add(d);
        if (i <= 7) { p.planned7++; const q = perTask.get(t.id) ?? { planned7: 0, done7: 0 }; q.planned7++; perTask.set(t.id, q); }
        plan.set(a, p);
      }
    }
    for (const g of logs) if (g.status === 'DONE' || g.status === 'DONE_LATE') {
      const a = area.get(g.userTaskId); const p = a ? plan.get(a) : null; if (!p) continue;
      p.done++;
      if (dstr(g.date) >= addDays(today, -7)) { p.done7++; const q = perTask.get(g.userTaskId); if (q) q.done7++; }
    }
    const saved = ((profile.settings as any)?.levels ?? {}) as Record<string, { level?: number; answered?: string }>;
    const out = [...plan.entries()].map(([a, p]) => {
      const level = Math.min(3, Math.max(1, saved[a]?.level ?? 1));
      const offer = offerFor({ rate14: p.planned ? p.done / p.planned : 0, days14: p.days.size, rate7: p.planned7 ? p.done7 / p.planned7 : 0, planned7: p.planned7, level, answered: saved[a]?.answered, today });
      return { area: a, rate: p.planned ? Math.round((p.done / p.planned) * 100) : 0, days: p.days.size, level, levelName: LEVELS[level - 1], offer, choices: [] as { id: string; title: unknown; icon: string | null; note?: unknown }[] };
    });
    if (out.some((o) => o.offer === 'UP')) {
      const have = new Set(tasks.flatMap((t) => [t.catalogId, t.templateId ? `tpl:${t.templateId}` : null]).filter(Boolean) as string[]);
      const items = (await new PlanController(this.db, this.days, this.features).itemsFor(uid)).filter((i) => !have.has(i.id));
      for (const o of out) if (o.offer === 'UP') {
        // A medicine is taken because a doctor said so, never as a "next step".
        o.choices = items.filter((i) => i.area === o.area && !/^med(icine)?[:.]/.test(i.id) && !/^med(icine)?[:.]/.test(i.source ?? '')).slice(0, 3).map((i) => ({ id: i.id, title: i.title, icon: i.icon ?? null }));
        if (!o.choices.length) o.offer = null;
      }
    }
    for (const o of out) if (o.offer === 'DOWN') {
      o.choices = tasks.filter((t) => area.get(t.id) === o.area && (perTask.get(t.id)?.planned7 ?? 0) > 0)
        .map((t) => ({ t, q: perTask.get(t.id)! })).sort((x, y) => x.q.done7 / x.q.planned7 - y.q.done7 / y.q.planned7).slice(0, 3)
        .map(({ t, q }) => ({ id: t.id, title: t.title, icon: t.icon, note: { en: `Done ${q.done7} of ${q.planned7} times this week`, bn: `এ সপ্তাহে ${bnNum(q.planned7)} বারের মধ্যে ${bnNum(q.done7)} বার হয়েছে` } }));
      if (!o.choices.length) o.offer = null;
    }
    return out;
  }

  /** The person's answer to a level offer: add one thing (UP), pause one thing (DOWN) or keep the plan as it is (STAY). */
  @Feature('loop.levels') @Post('levels/:area') async answer(@Uid() uid: string, @Param('area') areaKey: string, @Body() b: { answer?: string; id?: string }) {
    const { today, profile } = await this.days.ctx(uid);
    const row = (await this.levels(uid)).find((o) => o.area === areaKey);
    if (!row) throw new NotFoundException('Nothing is planned in this area.');
    let level = row.level;
    if (b.answer === 'UP' || b.answer === 'DOWN') {
      if (row.offer !== b.answer || !row.choices.some((c) => c.id === b.id)) throw new BadRequestException('This offer is no longer open.');
      if (b.answer === 'UP') { await new PlanController(this.db, this.days, this.features).add(uid, { id: b.id! }); level = Math.min(3, level + 1); }
      else { await this.db.userTask.updateMany({ where: { id: b.id, userId: uid }, data: { paused: true } }); level = Math.max(1, level - 1); await this.days.recompute(uid, today); }
    } else if (b.answer !== 'STAY') throw new BadRequestException('Choose up, down or stay.');
    const settings = { ...((profile.settings as object) ?? {}) } as Record<string, any>;
    settings.levels = { ...(settings.levels ?? {}), [areaKey]: { level, answered: today } };
    await this.db.profile.update({ where: { userId: uid }, data: { settings } });
    return { area: areaKey, level, levelName: LEVELS[level - 1] };
  }
}


/** Admin: see which phones of a person can get push, and send them a test (optionally after a delay, so the app can be closed first). */
@FeatureExempt('admin push test')
@Roles(...ADMIN_ROLES)
@Controller('admin/push')
export class AdminPushController {
  constructor(private db: Db, private push: Push) {}

  @Get('phones') async phones(@Query('email') email: string) {
    const u = await this.db.user.findFirst({ where: { email: String(email ?? '').trim().toLowerCase() }, select: { id: true } });
    if (!u) throw new NotFoundException('No account with this email');
    const rows = await this.db.session.findMany({ where: { userId: u.id, pushToken: { not: null } }, select: { id: true, createdAt: true } });
    return { ready: await this.push.ready(), phones: rows.length, sessions: rows.map((r) => ({ id: r.id.slice(-6), since: r.createdAt })) };
  }

  @Post('test') async test(@Me() me: AuthUser, @Body() b: { email?: string; delaySec?: number; body?: string }) {
    const u = await this.db.user.findFirst({ where: { email: String(b?.email ?? '').trim().toLowerCase() }, select: { id: true } });
    if (!u) throw new NotFoundException('No account with this email');
    const delay = Math.max(0, Math.min(120, Number(b?.delaySec) || 0));
    const msg = { title: 'DayScore', body: (b?.body || 'Test notification from DayScore Admin').slice(0, 200) };
    await this.db.auditLog.create({ data: { actorId: me.id, action: 'push.test', entity: 'User', entityId: u.id, after: { delay } } }).catch(() => undefined);
    if (!delay) return this.push.toUser(u.id, msg);
    setTimeout(() => void this.push.toUser(u.id, msg).catch(() => undefined), delay * 1000);
    return { queued: true, delaySec: delay };
  }
}

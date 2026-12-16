import { BadRequestException, Body, Controller, Get, NotFoundException, Param, Patch, Post, Put, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import { L, Uid, addDays, dstr, l, need, pick, toDate } from './common';
import { Feature, Features } from './features';
import { detectDistress, distressReply } from './distress';
import { keepFitting, whoOf } from './eligibility';
import { DayService } from './days';
import { Db } from './db';
import { Ai } from './ai';
import { BD_PLACES, coordsFor } from './bd-places';

const BYDAY = ['SA', 'SU', 'MO', 'TU', 'WE', 'TH', 'FR'];

@Controller()
export class LifeController {
  constructor(private db: Db, private days: DayService, private ai: Ai, private features: Features) {}

  // ---- Programs -------------------------------------------------------------------------------------------------

  @Feature('programs.list') @Get('programs') async programs(@Uid() uid: string, @Query('category') category?: string) {
    const [rows, mine] = await Promise.all([
      this.db.program.findMany({ where: { status: 'PUBLISHED', variantOf: null, ...(category ? { category: category as any } : {}) }, orderBy: { sortOrder: 'asc' } }),
      this.db.programEnrollment.findMany({ where: { userId: uid, status: { in: ['ACTIVE', 'PAUSED'] } } }),
    ]);
    const { today } = await this.days.ctx(uid);
    const by = new Map(mine.map((m) => [m.programId, m]));
    // K.4: programs for another sex or life stage are not sent.
    const who = await whoOf(this.db, uid);
    const fit = keepFitting(who, rows, (p) => `${p.id} ${JSON.stringify(p.title)}`, (p: any) => (p.audience === 'WOMEN' ? { sex: 'FEMALE', optIn: true } : p.audience === 'MEN' ? { sex: 'MALE', optIn: true } : null))
      // Faith mapping: a program of one faith is only for people of that faith.
      .filter((p: any) => !p.religionCode || p.religionCode === who.religion || who.religion == null);
    return fit.map((p) => ({ ...p, enrollment: by.has(p.id) ? this.progress(by.get(p.id)!, p.durationDays, today) : null }));
  }
  private progress(e: { id: string; startDate: Date; status: string; minutes: number; days: unknown; time: string }, duration: number, today: string) {
    const day = Math.min(duration, Math.max(1, Math.round((toDate(today).getTime() - e.startDate.getTime()) / 86_400_000) + 1));
    return { id: e.id, status: e.status, day, of: duration, percent: Math.round((day / duration) * 100), minutes: e.minutes, days: e.days, time: e.time, startDate: dstr(e.startDate) };
  }
  @Feature('programs.list') @Get('programs/:id') async program(@Uid() uid: string, @Param('id') id: string) {
    const p = await this.db.program.findFirst({ where: { OR: [{ id }, { slug: id }] }, include: { steps: { orderBy: [{ week: 'asc' }, { sortOrder: 'asc' }] } } });
    if (!p) throw new NotFoundException('Program not found');
    const e = await this.db.programEnrollment.findFirst({ where: { userId: uid, programId: p.id, status: { in: ['ACTIVE', 'PAUSED'] } } });
    const { today } = await this.days.ctx(uid);
    return { ...p, enrollment: e ? this.progress(e, p.durationDays, today) : null };
  }
  /** Step 4 of the wizard: starts the program and puts its session into the user's day on the chosen weekdays. */
  @Feature('programs.list') @Post('programs/:id/enroll') async enroll(@Uid() uid: string, @Param('id') id: string, @Body() b: Record<string, any>) {
    const p = await this.db.program.findFirst({ where: { OR: [{ id }, { slug: id }] } });
    if (!p) throw new NotFoundException('Program not found');
    const { today } = await this.days.ctx(uid);
    const days: string[] = (Array.isArray(b.days) && b.days.length ? b.days : BYDAY.slice(0, 5)).filter((d: string) => BYDAY.includes(d));
    const start = b.startDate ?? today;
    await this.db.programEnrollment.updateMany({ where: { userId: uid, programId: p.id, status: 'ACTIVE' }, data: { status: 'ENDED' } });
    const e = await this.db.programEnrollment.create({
      data: { userId: uid, programId: p.id, startDate: toDate(start), days, minutes: Number(b.minutes ?? p.minutes), timeOfDay: b.timeOfDay ?? 'MORNING', time: b.time ?? '06:30', answers: b.answers ?? {} },
    });
    // Figma 30 "Arrange exercises": the person's own order and picks become a private routine played on program days.
    const custom = Array.isArray(b.custom) ? (b.custom as any[]).filter((x) => typeof x?.itemSlug === 'string').slice(0, 30) : [];
    if (custom.length) {
      const known = new Set((await this.db.activityItem.findMany({ where: { slug: { in: custom.map((x) => x.itemSlug) } }, select: { slug: true } })).map((x) => x.slug));
      const steps = custom.filter((x) => known.has(x.itemSlug));
      if (steps.length) {
        const int = (v: any, max: number) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Math.min(max, Math.round(Number(v))) : null);
        const slug = `u-${e.id}`;
        await this.db.guidedRoutine.create({
          data: {
            slug, type: 'EXERCISE', status: 'DRAFT', title: p.title as object, summary: { en: 'Your own order', bn: 'আপনার সাজানো ক্রম' },
            durationMin: Number(b.minutes ?? p.minutes),
            steps: { create: steps.map((x, i) => ({ order: i + 1, itemSlug: x.itemSlug, reps: int(x.reps, 200), sets: int(x.sets, 10), durationSec: int(x.durationSec, 3600) })) },
          },
        });
        await this.db.programEnrollment.update({ where: { id: e.id }, data: { answers: { ...((b.answers as object) ?? {}), routine: slug } } });
      }
    }
    if (b.addToDay !== false) {
      await this.db.userTask.create({
        data: {
          userId: uid, title: p.title as object, category: p.category, timeOfDay: e.timeOfDay as any, time: e.time, weight: 8, icon: 'flame',
          rrule: `FREQ=WEEKLY;BYDAY=${days.join(',')}`, enrollmentId: e.id, startDate: toDate(start),
        },
      });
    }
    await this.days.recompute(uid, today);
    return this.progress(e, p.durationDays, today);
  }
  @Feature('programs.list') @Patch('enrollments/:id') async enrollment(@Uid() uid: string, @Param('id') id: string, @Body() b: Record<string, any>) {
    const status = ['ACTIVE', 'PAUSED', 'ENDED'].includes(b?.status) ? b.status : 'ACTIVE';
    const r = await this.db.programEnrollment.updateMany({ where: { id, userId: uid }, data: { status } });
    if (!r.count) throw new NotFoundException('Not found');
    await this.db.userTask.updateMany({ where: { userId: uid, enrollmentId: id }, data: { active: status === 'ACTIVE' } });
    return { ok: true, status };
  }

  @Feature('fitness.routines') @Get('exercises') exercises() { return this.db.exercise.findMany({ orderBy: { sortOrder: 'asc' } }); }
  @Feature('fitness.routines') @Get('exercises/:slug') async exercise(@Param('slug') slug: string) {
    const e = await this.db.exercise.findFirst({ where: { OR: [{ slug }, { id: slug }] } });
    if (!e) throw new NotFoundException('Exercise not found');
    return e;
  }

  // ---- Faith ----------------------------------------------------------------------------------------------------

  /** Prayer times are worked out on the phone (they must work offline); the server sends the content and settings. */
  @Feature('faith.dailyVerse') @Get('faith/today') async faith(@Uid() uid: string) {
    const { profile, today } = await this.days.ctx(uid);
    const code = profile.religionCode && profile.religionCode !== 'NONE' ? profile.religionCode : 'OTHER';
    const dayIdx = Math.floor(toDate(today).getTime() / 86_400_000);
    const of = async (types: string[], religion = code) =>
      this.db.faithContent.findMany({ where: { religionCode: religion, type: { in: types as any }, status: 'PUBLISHED' }, orderBy: { sortOrder: 'asc' } });
    let daily = await of(['VERSE', 'HADITH', 'REFLECTION']);
    if (!daily.length) daily = await of(['REFLECTION'], 'OTHER');
    const [guides, practice, religion] = await Promise.all([of(['PRAYER_GUIDE']), of(['READING', 'LESSON']), this.db.religion.findUnique({ where: { code } })]);
    const tasks = (await this.days.tasks(uid, today)).filter((t) => t.category === 'FAITH');
    const read = await this.readState(uid, today);
    return {
      read,
      religionCode: code, religion, layout: code === 'ISLAM' ? 'PRAYER_TIMES' : 'REFLECTION',
      prayer: { method: (profile.settings as any)?.prayerMethod ?? 'KARACHI', madhab: (profile.settings as any)?.madhab ?? 'HANAFI', city: (profile.settings as any)?.lat != null && (profile.settings as any)?.placeName ? (profile.settings as any).placeName : profile.city, ...coordsFor(profile.settings as any, profile.city) },
      daily: daily.length ? daily[dayIdx % daily.length] : null, guides, practice, tasks,
    };
  }
  /** District towns for the prayer-time location picker (Prayer settings → Location). */
  @Feature('faith.prayerTimes') @Get('faith/places') places() {
    return BD_PLACES.map((p) => ({ en: p.en, bn: p.bn, lat: p.lat, lng: p.lng }));
  }
  /** Figma F1D "Read done": a daily reading streak for today's message (kept per person, last 90 days). */
  private async readState(uid: string, today: string) {
    const row = await this.db.userBadgeContext.findUnique({ where: { userId_code: { userId: uid, code: 'FAITH_READ' } } });
    const days = new Set<string>(((row?.context as any)?.days as string[]) ?? []);
    let streak = 0;
    for (let d = days.has(today) ? today : addDays(today, -1); days.has(d); d = addDays(d, -1)) streak++;
    const notes = ((row?.context as any)?.notes as Record<string, string>) ?? {};
    return { today: days.has(today), streak, count: days.size, note: notes[today] ?? null };
  }
  /** Marks today's reading done; with `note` (only) it saves the person's own note for today's lesson (Figma 22). */
  @Feature('faith.dailyVerse') @Post('faith/read') async faithRead(@Uid() uid: string, @Body() b: { note?: string; onlyNote?: boolean } = {}) {
    const { today } = await this.days.ctx(uid);
    const key = { userId_code: { userId: uid, code: 'FAITH_READ' } };
    const row = await this.db.userBadgeContext.findUnique({ where: key });
    const prev = ((row?.context as any) ?? {}) as { days?: string[]; notes?: Record<string, string> };
    const days = b?.onlyNote ? (prev.days ?? []) : [...new Set([...(prev.days ?? []), today])].sort().slice(-90);
    const notes = { ...(prev.notes ?? {}) };
    if (typeof b?.note === 'string') { const v = b.note.trim().slice(0, 2000); if (v) notes[today] = v; else delete notes[today]; }
    for (const k of Object.keys(notes)) if (k < addDays(today, -90)) delete notes[k];
    const context = { days, notes };
    await this.db.userBadgeContext.upsert({ where: key, create: { userId: uid, code: 'FAITH_READ', context }, update: { context } });
    return this.readState(uid, today);
  }
  @Feature('area.faith') @Get('faith/content') async faithContent(@Uid() uid: string, @Query('type') type?: string, @Query('category') category?: string) {
    const { profile } = await this.days.ctx(uid);
    const code = profile.religionCode && profile.religionCode !== 'NONE' ? profile.religionCode : 'OTHER';
    return this.db.faithContent.findMany({
      where: { religionCode: code, status: 'PUBLISHED', ...(type ? { type: type as any } : {}), ...(category ? { category } : {}) }, orderBy: { sortOrder: 'asc' },
    });
  }
  @Feature('area.faith') @Get('faith/content/:id') async faithItem(@Param('id') id: string) {
    const c = await this.db.faithContent.findUnique({ where: { id } });
    if (!c || c.status !== 'PUBLISHED') throw new NotFoundException('Not found');
    return c;
  }

  // ---- Water, sleep, mind ---------------------------------------------------------------------------------------

  @Feature('food.water') @Get('water') async water(@Uid() uid: string, @Query('date') date?: string) {
    const { today } = await this.days.ctx(uid);
    const d = date ?? today;
    const [row, week] = await Promise.all([
      this.db.waterLog.findUnique({ where: { userId_date: { userId: uid, date: toDate(d) } } }),
      this.db.waterLog.findMany({ where: { userId: uid, date: { gte: toDate(addDays(d, -6)), lte: toDate(d) } }, orderBy: { date: 'asc' } }),
    ]);
    return { date: d, glasses: row?.glasses ?? 0, goal: row?.goal ?? 8, times: (row?.times as string[] | null) ?? [], week: week.map((w) => ({ date: dstr(w.date), glasses: w.glasses, goal: w.goal })) };
  }
  @Feature('food.water') @Put('water') async setWater(@Uid() uid: string, @Body() b: Record<string, any>) {
    const { today } = await this.days.ctx(uid);
    const date = toDate(b?.date ?? today);
    const data = pick(b, ['glasses', 'goal']) as { glasses?: number; goal?: number };
    if (data.glasses !== undefined) data.glasses = Math.max(0, Math.min(30, Number(data.glasses)));
    const row = await this.db.waterLog.findUnique({ where: { userId_date: { userId: uid, date } } });
    let times = ((row?.times as string[] | null) ?? []).slice();
    if (data.glasses !== undefined) {
      const at = typeof b?.at === 'string' && /^\d{1,2}:\d{2}$/.test(b.at) ? b.at : null;
      while (times.length < data.glasses) times.push(at ?? '');
      times = times.slice(0, data.glasses);
    }
    const save = { ...data, times };
    await this.db.waterLog.upsert({ where: { userId_date: { userId: uid, date } }, create: { userId: uid, date, ...save }, update: save });
    return this.water(uid, dstr(date));
  }

  @Feature('area.health') @Get('sleep') async sleep(@Uid() uid: string) {
    const { today } = await this.days.ctx(uid);
    const rows = await this.db.sleepLog.findMany({ where: { userId: uid, date: { gte: toDate(addDays(today, -6)), lte: toDate(today) } }, orderBy: { date: 'asc' } });
    const avg = rows.length ? Number((rows.reduce((s, r) => s + r.hours, 0) / rows.length).toFixed(1)) : 0;
    return { avgHours: avg, nights: rows.map((r) => ({ ...r, userId: undefined, date: dstr(r.date) })) };
  }
  @Feature('area.health') @Put('sleep') async setSleep(@Uid() uid: string, @Body() b: Record<string, any>) {
    need(b, 'bedTime', 'wakeTime');
    const { today } = await this.days.ctx(uid);
    const date = toDate(b.date ?? today);
    const mins = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
    const hours = Number((((mins(b.wakeTime) - mins(b.bedTime) + 1440) % 1440) / 60).toFixed(1));
    const data = { bedTime: b.bedTime, wakeTime: b.wakeTime, hours, quality: Number(b.quality ?? 3) };
    await this.db.sleepLog.upsert({ where: { userId_date: { userId: uid, date } }, create: { userId: uid, date, ...data }, update: data });
    return this.sleep(uid);
  }

  /** Mood check-in. Never a diagnosis: three low days in a week only surfaces the gentle help card. */
  @Feature('mind.mood') @Get('mind') async mind(@Uid() uid: string) {
    const { today } = await this.days.ctx(uid);
    const rows = await this.db.moodLog.findMany({ where: { userId: uid, date: { gte: toDate(addDays(today, -29)), lte: toDate(today) } }, orderBy: { date: 'asc' } });
    const last7 = rows.filter((r) => dstr(r.date) >= addDays(today, -6));
    const low = new Set(last7.filter((r) => r.mood <= 2).map((r) => dstr(r.date))).size;
    return {
      today: rows.filter((r) => dstr(r.date) === today).pop() ?? null, showSupport: low >= 3,
      history: rows.map((r) => ({ id: r.id, date: dstr(r.date), mood: r.mood, note: r.note })),
      help: low >= 3 ? await this.db.helpResource.findMany({ orderBy: { sortOrder: 'asc' } }) : [],
    };
  }

  // ---- Companion chat -------------------------------------------------------------------------------------------

  private async usage(uid: string) {
    const { user, today, profile } = await this.days.ctx(uid);
    const limits = ((await this.db.appConfig.findUnique({ where: { key: 'limits' } }))?.value ?? {}) as Record<string, number>;
    const limit = user.plan === 'PREMIUM' ? limits.aiPremium ?? 100 : limits.aiFree ?? 10;
    const used = await this.db.aiMessage.count({ where: { userId: uid, role: 'user', createdAt: { gte: new Date(`${today}T00:00:00+06:00`) } } });
    return { used, limit, left: Math.max(0, limit - used), plan: user.plan, user, today, profile };
  }
  @Feature('ai.chat') @Get('companion') async companion(@Uid() uid: string) {
    const [u, messages] = await Promise.all([this.usage(uid), this.db.aiMessage.findMany({ where: { userId: uid }, orderBy: { createdAt: 'desc' }, take: 40 })]);
    const rows = messages.reverse();
    // The safety card stays with its reply when the chat is opened again (only for the newest day's talk, so old cards do not pile up).
    const on = await this.features.isOn(uid, 'ai.distress');
    const kinds = rows.map((m, i) => (on && m.role === 'assistant' && rows[i - 1]?.role === 'user' && Date.now() - m.createdAt.getTime() < 86400000 ? detectDistress(rows[i - 1].content) : null));
    const sheet = kinds.some(Boolean) ? (await this.db.appConfig.findUnique({ where: { key: 'safety' } }))?.value ?? {} : null;
    return { used: u.used, limit: u.limit, left: u.left, plan: u.plan, messages: rows.map((m, i) => ({ id: m.id, role: m.role, content: m.content, createdAt: m.createdAt, ...(kinds[i] ? { safety: { kind: kinds[i], sheet } } : {}) })) };
  }

  private async aiReply(uid: string, text: string, lang: 'en' | 'bn', name: string, pending: L[], score: number, profile: unknown): Promise<string | null> {
    if (!(await this.ai.ready())) return null;
    const settings = ((profile as { settings?: Record<string, unknown> } | null)?.settings ?? {}) as Record<string, unknown>;
    const buddy = String(settings.companionName ?? (lang === 'en' ? 'Mithu' : 'মিঠু'));
    const style = String(settings.companionTone ?? 'FRIEND');
    // "Chat remembers" off (Figma 73): the model sees only the new message, not earlier ones.
    const recent = settings.aiMemory === false ? [] : (await this.db.aiMessage.findMany({ where: { userId: uid }, orderBy: { createdAt: 'desc' }, take: 8 })).reverse();
    const system = [
      `You are ${buddy}, the friendly companion inside the DayScore daily-life app. You talk with ${name}.`,
      `Reply in ${lang === 'en' ? 'English' : 'Bangla (Bengali script)'} in 1-3 short, warm sentences. Tone: ${style === 'COACH' ? 'a clear, encouraging coach' : style === 'ELDER' ? 'a caring elder sibling' : 'a close friend'}.`,
      'Never give medicine doses or diagnoses; for health worries suggest seeing a doctor. Never quote scripture from memory. Never shame the user.',
      `Today's score: ${score}/100. Pending tasks: ${pending.map((p) => p[lang]).slice(0, 8).join('; ') || 'none'}.`,
    ].join('\n');
    const convo = recent.map((m) => `${m.role === 'user' ? name : buddy}: ${m.content}`).join('\n');
    const out = await this.ai.ask({ system, text: convo || text, maxTokens: 400 });
    return out?.trim() || null;
  }

  /** Streams the reply as server-sent events: `data: {"delta": "..."}` chunks, then `data: {"done": true, ...}`. */
  @Feature('ai.chat') @Post('companion/chat') async chat(@Uid() uid: string, @Body() b: Record<string, any>, @Res() res: Response) {
    const text = String(b?.text ?? '').trim().slice(0, 2000);
    if (!text) throw new BadRequestException('Write a message first');
    const u = await this.usage(uid);
    if (u.left <= 0) { res.status(429).json({ limitReached: true, used: u.used, limit: u.limit, plan: u.plan }); return; }
    await this.db.aiMessage.create({ data: { userId: uid, role: 'user', content: text } });
    const tasks = await this.days.tasks(uid, u.today);
    const lang = u.user.locale === 'en' ? 'en' : 'bn';
    const first = u.user.name.split(' ')[0];
    const pending = tasks.filter((t) => t.status === 'PENDING').map((t) => t.title as L);
    const score = DayService.score(tasks).score;
    // M48 F.5: words of self-harm or an emergency stop coaching. The AI is not called; the reply is fixed and the app opens the safety card.
    const distress = (await this.features.isOn(uid, 'ai.distress')) ? detectDistress(text) : null;
    const safety = distress ? { kind: distress, sheet: (await this.db.appConfig.findUnique({ where: { key: 'safety' } }))?.value ?? {} } : null;
    // With the admin's AI key saved, the companion answers with the model; otherwise the built-in replies are used.
    // M48 F.2 and F.7: asking for a diet chart, or saying "I am sick", answers with a card inside the chat (not a wall of text).
    const card = distress ? null : /diet ?chart|meal plan|ডায়েট ?চার্ট|ডায়েট ?প্ল্যান|খাবারের (চার্ট|তালিকা|প্ল্যান)|diet chart dao/i.test(text) && (await this.features.isOn(uid, 'food.chart')) ? 'DIET_CHART'
      : /\b(i am|i'm|im|feeling) (sick|ill|unwell)\b|i have (a )?(fever|diarrh|cold)|আমি অসুস্থ|শরীর (ভালো|ভাল) (নেই|না)|জ্বর (হয়েছে|এসেছে|আসছে)|পাতলা পায়খানা (হচ্ছে|হয়েছে)/i.test(text) && (await this.features.isOn(uid, 'health.sickCare')) ? 'SICK' : null;
    const cardReply = card === 'DIET_CHART' ? (lang === 'en' ? `Here is your chart for today, ${first}. It is built from your own health answers and checked against your conditions.` : `${first}, এই নিন আপনার আজকের চার্ট। আপনার নিজের স্বাস্থ্য তথ্য থেকে বানানো, আর আপনার সমস্যাগুলো মিলিয়ে যাচাই করা।`)
      : card === 'SICK' ? (lang === 'en' ? `I am sorry you are unwell, ${first}. Tell me what you feel and I will switch today to a rest plan with a care guide.` : `${first}, শরীর খারাপ শুনে খারাপ লাগছে। কী হচ্ছে জানান, আজকের দিনটা বিশ্রামের প্ল্যানে বদলে যত্নের গাইড দেখাব।`) : null;
    const reply = distress ? distressReply(distress, lang, first) : cardReply ?? (await this.aiReply(uid, text, lang, first, pending, score, u.profile)) ?? localReply(text, lang, first, pending, score);
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();
    for (const word of reply.split(/(?<=\s)/)) {
      res.write(`data: ${JSON.stringify({ delta: word })}\n\n`);
      await new Promise((r) => setTimeout(r, 25));
    }
    const saved = await this.db.aiMessage.create({ data: { userId: uid, role: 'assistant', content: reply } });
    res.write(`data: ${JSON.stringify({ done: true, id: saved.id, left: u.left - 1, limit: u.limit, safety, card })}\n\n`);
    res.end();
  }
}

/**
 * Built-in reply writer used until an AI provider key is configured (AI_PROVIDER env). It only uses the user's own
 * plan for the day and fixed supportive wording, so it can never invent scripture or medical advice.
 */
export function localReply(text: string, lang: 'en' | 'bn', name: string, pending: L[], score: number): string {
  const t = text.toLowerCase();
  const next = pending[0]?.[lang];
  const has = (...w: string[]) => w.some((x) => t.includes(x));
  const say = (en: string, b: string) => (lang === 'en' ? en : b);
  if (has('sad', 'tired', 'stress', 'anxious', 'lonely', 'মন খারাপ', 'ক্লান্ত', 'চিন্তা', 'একা'))
    return say(
      `I hear you, ${name}. Hard days happen to everyone, and you still showed up. Try two slow minutes of breathing, then pick the smallest thing on your list. If the heavy feeling stays for many days, talking to someone you trust really helps.`,
      `বুঝতে পারছি, ${name}। কঠিন দিন সবারই আসে, তবু আপনি চেষ্টা করছেন। দুই মিনিট ধীরে শ্বাস নিন, তারপর তালিকার সবচেয়ে ছোট কাজটি বেছে নিন। মন খারাপ অনেক দিন থাকলে বিশ্বাসী কারও সঙ্গে কথা বললে সত্যিই উপকার হয়।`,
    );
  if (has('plan', 'today', 'next', 'what should', 'আজ', 'পরিকল্পনা', 'এখন কী'))
    return next
      ? say(`You are at ${score} today, ${name}. ${pending.length} left. I would start with “${next}”. It is small, and finishing it makes the next one easier.`, `${name}, আজ আপনার স্কোর ${score}। বাকি আছে ${pending.length}টি কাজ। “${next}” দিয়ে শুরু করুন। ছোট কাজ, শেষ হলে পরেরটি সহজ লাগবে।`)
      : say(`Everything for today is done, ${name}. Rest well. You earned it.`, `${name}, আজকের সব কাজ শেষ। ভালো করে বিশ্রাম নিন, এটা আপনার প্রাপ্য।`);
  if (has('money', 'save', 'budget', 'টাকা', 'সঞ্চয়', 'বাজেট'))
    return say(`A simple way to save: note every expense for one week without judging it. Then pick one category to trim by a little. Your Money page shows where it goes.`, `সঞ্চয়ের সহজ উপায়: এক সপ্তাহ প্রতিটি খরচ লিখে রাখুন, নিজেকে দোষ না দিয়ে। তারপর একটি খাত থেকে সামান্য কমান। টাকা কোথায় যাচ্ছে তা হিসাব পাতায় দেখা যাবে।`);
  if (has('sleep', 'ঘুম'))
    return say(`For better sleep, keep the same bedtime for a week and put the phone away 30 minutes before. Small and steady works best.`, `ভালো ঘুমের জন্য এক সপ্তাহ একই সময়ে শুতে যান এবং তার ৩০ মিনিট আগে ফোন দূরে রাখুন। ছোট কিন্তু নিয়মিত চেষ্টাই সবচেয়ে কাজের।`);
  return say(
    `Thank you for telling me, ${name}. ${next ? `One small step now: “${next}”.` : 'Your list is clear for today.'} I am here whenever you want to plan, reflect, or just talk.`,
    `বলার জন্য ধন্যবাদ, ${name}। ${next ? `এখন একটি ছোট পদক্ষেপ: “${next}”।` : 'আজকের তালিকা শেষ।'} পরিকল্পনা, ভাবনা বা শুধু কথা বলার জন্য আমি সবসময় আছি।`,
  );
}
export { l };

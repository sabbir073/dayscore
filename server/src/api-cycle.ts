import { logConsent } from './api-privacy';
import { BadRequestException, Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { Cycle } from './cycle-service';
import { DayService } from './days';
import { DATE_RE, Uid, addDays, dstr, todayStr, toDate } from './common';
import { CycleEntry, CyclePrefs, cleanPrefs, isPeriodDay, periodDaysBetween, phaseOn, predict, qadaApply, redFlags, stats } from './cycle-engine';
import { Db } from './db';
import { Feature, Features } from './features';
import { dec, enc } from './sealed';

/**
 * Cycle-aware wellness (Phase 3 Part 4). Every personal value is encrypted; nothing here is returned by any admin,
 * circle, share or analytics route. The day list, guided player and coach read only "period day" / "phase" from here.
 */
const FLOWS = ['LIGHT', 'MEDIUM', 'HEAVY'];
const sealPrefs = (p: CyclePrefs) => enc(JSON.stringify(p));

@Controller('health/cycle')
export class CycleController {
  constructor(private db: Db, private cycle: Cycle, private features: Features, private days: DayService) {}

  private async today(uid: string) {
    const p = await this.db.profile.findUnique({ where: { userId: uid } });
    return todayStr(p?.timezone ?? 'Asia/Dhaka');
  }
  /** Offered to women aged 13+ only (health profile), never to child profiles. */
  private async eligible(uid: string) {
    const hp = await this.db.healthProfile.findUnique({ where: { userId: uid }, select: { sex: true, ageBand: true, pregnancy: true, conditions: true } });
    // The health profile is optional, so fall back to what she chose when she signed up (as pregnancy does).
    const p = await this.db.profile.findUnique({ where: { userId: uid }, select: { settings: true } });
    const g = (p?.settings ?? {}) as { gender?: string; dob?: string };
    const born = g.dob ? new Date(g.dob) : null, old = new Date();
    old.setFullYear(old.getFullYear() - 13);
    return { ok: (hp?.sex ?? g.gender) === 'FEMALE' && !(born && born > old), hp };
  }

  @Feature('health.cycle') @Get() async overview(@Uid() uid: string) {
    const today = await this.today(uid);
    const { ok, hp } = await this.eligible(uid);
    const c = await this.cycle.load(uid, today);
    const user = await this.db.user.findUnique({ where: { id: uid }, include: { profile: true } });
    const faithOn = await this.features.isOn(uid, 'health.cycle.faith');
    const symptoms = await this.db.cycleSymptom.findMany({ where: { isActive: true }, orderBy: { sortOrder: 'asc' } });
    return {
      available: ok, enabled: c.on, today,
      settings: c.on ? { ...c.prefs, plans: c.s.plans, faithPause: c.s.faithPause, quietAlternatives: c.s.quietAlternatives, otherPause: c.s.otherPause, coachAdapt: c.s.coachAdapt } : null,
      faith: { shown: faithOn && user?.profile?.religionCode === 'ISLAM', other: faithOn && !!user?.profile?.religionCode && user.profile.religionCode !== 'ISLAM' },
      pcos: (hp?.conditions ?? []).includes('PCOS'),
      symptoms,
    };
  }

  /** One screen of explanation and an explicit consent tick, then the setup values. */
  @Feature('health.cycle') @Post('enable') async enable(@Uid() uid: string, @Body() b: { consent?: boolean; lastStart?: string; periodLength?: number; cycleLength?: number; irregular?: boolean }) {
    if (b.consent !== true) throw new BadRequestException('Please tick the consent box first');
    if (!(await this.eligible(uid)).ok) throw new BadRequestException('Cycle tracking is offered from the health profile for women aged 13 and over.');
    if (b.lastStart && (!DATE_RE.test(b.lastStart) || b.lastStart > (await this.today(uid)))) throw new BadRequestException('Last period date must be today or earlier');
    const prefs = cleanPrefs(b);
    const data = { enabled: true, consentAt: new Date(), dataEnc: sealPrefs(prefs) };
    await logConsent(this.db, uid, 'CYCLE', true);
    await this.db.cycleSettings.upsert({ where: { userId: uid }, create: { userId: uid, ...data }, update: data });
    return this.todayView(uid);
  }

  @Feature('health.cycle') @Patch('settings') async settings(@Uid() uid: string, @Body() b: Partial<CyclePrefs> & { plans?: boolean; faithPause?: string; quietAlternatives?: boolean; otherPause?: boolean; coachAdapt?: boolean }) {
    const today = await this.today(uid);
    const c = await this.cycle.load(uid, today);
    if (!c.on) throw new BadRequestException('Turn cycle tracking on first');
    const data: any = {};
    if (['lastStart', 'periodLength', 'cycleLength', 'irregular'].some((k) => k in b)) data.dataEnc = sealPrefs(cleanPrefs({ ...c.prefs, ...b }));
    for (const k of ['plans', 'quietAlternatives', 'otherPause', 'coachAdapt'] as const) if (typeof b[k] === 'boolean') data[k] = b[k];
    if (b.faithPause && ['ASK', 'ON', 'OFF'].includes(b.faithPause)) data.faithPause = b.faithPause;
    await this.db.cycleSettings.update({ where: { userId: uid }, data });
    await this.days.recompute(uid, today);
    return { ok: true };
  }

  /** Two taps: start or end, with optional flow, symptom chips, energy 1-5 and a private note. Merges into the day. */
  @Feature('health.cycle') @Post('log') async log(@Uid() uid: string, @Body() b: Partial<CycleEntry>) {
    const today = await this.today(uid);
    const date = b.date ?? today;
    if (!DATE_RE.test(date) || date > today || date < addDays(today, -400)) throw new BadRequestException('Pick a date in the past year');
    const c = await this.cycle.load(uid, today);
    if (!c.on) throw new BadRequestException('Turn cycle tracking on first');
    const codes = new Set((await this.db.cycleSymptom.findMany({ select: { code: true } })).map((s) => s.code));
    const cur = c.entries.find((e) => e.date === date) ?? { date };
    const next: CycleEntry = { ...cur, date };
    if (b.start !== undefined) { next.start = !!b.start; if (b.start) next.end = false; }
    if (b.end !== undefined) { next.end = !!b.end; if (b.end) next.start = false; }
    if (b.flow !== undefined) next.flow = b.flow && FLOWS.includes(b.flow) ? b.flow : null;
    if (b.symptoms !== undefined) next.symptoms = (Array.isArray(b.symptoms) ? b.symptoms : []).filter((s) => codes.has(s)).slice(0, 12);
    if (b.energy !== undefined) next.energy = b.energy == null ? null : Math.min(5, Math.max(1, Math.round(Number(b.energy))));
    if (b.note !== undefined) next.note = b.note ? String(b.note).slice(0, 500) : null;
    const { date: _d, ...payload } = next;
    const key = { userId_date: { userId: uid, date: toDate(date) } };
    await this.db.cycleLog.upsert({ where: key, create: { userId: uid, date: toDate(date), dataEnc: enc(JSON.stringify(payload))! }, update: { dataEnc: enc(JSON.stringify(payload))! } });
    if (date === today) await this.days.recompute(uid, today);
    return this.todayView(uid);
  }

  @Feature('health.cycle') @Delete('log/:date') async unlog(@Uid() uid: string, @Param('date') date: string) {
    if (!DATE_RE.test(date)) throw new BadRequestException('Bad date');
    await this.db.cycleLog.deleteMany({ where: { userId: uid, date: toDate(date) } });
    return this.todayView(uid);
  }

  /** Today: phase, the next period as a range, tips from the reviewed rules, a coach line, red flags and faith choices. */
  @Feature('health.cycle') @Get('today') today_(@Uid() uid: string) { return this.todayView(uid); }

  async todayView(uid: string) {
    const today = await this.today(uid);
    const c = await this.cycle.load(uid, today);
    if (!c.on) return { enabled: false };
    const { hp } = await this.eligible(uid);
    const past = c.ps.filter((p) => p.start <= today);
    const ph = phaseOn(past, c.prefs, today);
    const pcos = (hp?.conditions ?? []).includes('PCOS');
    const pr = predict(past, c.prefs, today);
    const st = stats(past, c.prefs);
    const plansOn = c.s.plans && (await this.features.isOn(uid, 'health.cycle.plans'));
    const rules = plansOn && ph.phase !== 'UNKNOWN' ? await this.db.cycleRule.findMany({ where: { phase: ph.phase, status: { in: ['PUBLISHED', 'REVIEW'] } }, orderBy: { sortOrder: 'asc' } }) : [];
    const effects = rules.reduce((e: any, r) => {
      const a = r.action as any;
      if (a.dose) e.dose = Math.min(e.dose ?? 1, a.dose);
      if (a.waterDelta) e.waterDelta = (e.waterDelta ?? 0) + a.waterDelta;
      if (a.sleepShiftMin) e.sleepShiftMin = Math.min(e.sleepShiftMin ?? 0, a.sleepShiftMin);
      if (a.swap) e.swap = true;
      if (a.moodCheck) e.moodCheck = true;
      return e;
    }, {});
    const redCodes = new Set((await this.db.cycleSymptom.findMany({ where: { kind: { startsWith: 'RED_FLAG' } } })).map((s) => s.code));
    const flags = redFlags(c.entries, past, today, { pregnant: !!hp?.pregnancy && hp.pregnancy !== 'NONE', redCodes });
    const flagRows = flags.length ? await this.db.cycleSymptom.findMany({ where: { code: { in: flags } } }) : [];
    const user = await this.db.user.findUnique({ where: { id: uid }, select: { coachStyle: true }, });
    const tone = ph.phase === 'PERIOD' ? 'GENTLE' : user?.coachStyle ?? 'GENTLE';
    const lines = ph.phase !== 'UNKNOWN' ? await this.db.messageTemplate.findMany({ where: { moment: `CYCLE_${ph.phase}`, tone, isActive: true } }) : [];
    const line = lines.length ? lines[Number(today.replace(/-/g, '')) % lines.length].body : null;
    const faithOn = await this.features.isOn(uid, 'health.cycle.faith');
    const period = ph.phase === 'PERIOD';
    const ramadan = await this.db.festival.findFirst({ where: { mode: 'RAMADAN', kind: 'SEASON', date: { lte: toDate(addDays(today, 10)) }, endDate: { gte: toDate(addDays(today, -40)) } }, orderBy: { date: 'desc' } });
    const qada = faithOn ? await this.db.qadaFast.findUnique({ where: { userId: uid } }) : null;
    const todayEntry = c.entries.find((e) => e.date === today) ?? null;
    const open = past.at(-1);
    return {
      enabled: true, today, phase: ph.phase, day: ph.day, period,
      inPeriod: !!open && open.start <= today && today <= open.end, periodStart: open && today <= open.end ? open.start : null,
      prediction: pr && { ...pr, reliable: pr.reliable && !pcos }, learning: st.learning, irregular: st.irregular, avgCycle: st.avg, avgPeriod: st.avgPeriod, pcos,
      tips: rules.map((r) => ({ id: r.id, domain: r.domain, text: (r.action as any).text, reason: r.reason, routine: (r.action as any).routine ?? null, pendingReview: r.status !== 'PUBLISHED' })),
      effects, coach: line, entry: todayEntry,
      alerts: flagRows.map((f) => ({ code: f.code, name: f.name, help: f.help })),
      faith: faithOn ? {
        setting: c.s.faithPause, ask: period && c.s.faithPause === 'ASK', paused: period && c.s.faithPause === 'ON',
        alternatives: period && c.s.faithPause === 'ON' && c.s.quietAlternatives ? [
          { route: '/dhikr', title: { en: 'Dhikr', bn: 'জিকির' } }, { route: '/dua-book', title: { en: 'A dua', bn: 'একটি দোয়া' } }, { route: '/quran/1', title: { en: 'Listen to the Quran', bn: 'কুরআন শুনুন' } },
        ] : [],
        qada: qada ? { owed: qada.owed, made: qada.made } : { owed: 0, made: 0 },
        ramadan: ramadan ? { from: dstr(ramadan.date), to: dstr(ramadan.endDate ?? ramadan.date), periodDays: periodDaysBetween(c.ps, dstr(ramadan.date), [dstr(ramadan.endDate ?? ramadan.date), today].sort()[0]) } : null,
      } : null,
    };
  }

  /** A month for the calendar: logged period days, predicted window (a range) and each day's chips. */
  @Feature('health.cycle') @Get('calendar') async calendar(@Uid() uid: string, @Query('month') month?: string) {
    const today = await this.today(uid);
    const m = month && /^\d{4}-\d{2}$/.test(month) ? month : today.slice(0, 7);
    const c = await this.cycle.load(uid, today);
    if (!c.on) return { enabled: false };
    const past = c.ps.filter((p) => p.start <= today);
    const pr = predict(past, c.prefs, today);
    const first = `${m}-01`;
    const out = [];
    for (let d = first; d.startsWith(m); d = addDays(d, 1)) {
      const e = c.entries.find((x) => x.date === d);
      out.push({ date: d, period: d <= today && isPeriodDay(past, d), predicted: !!pr && d >= pr.from && d <= pr.to, flow: e?.flow ?? null, symptoms: e?.symptoms ?? [], start: !!e?.start, end: !!e?.end, note: !!e?.note });
    }
    return { month: m, today, days: out, prediction: pr };
  }

  /** Turning off asks: keep the data (paused) or delete everything now. */
  @Feature('health.cycle') @Post('off') async off(@Uid() uid: string, @Body() b: { keep?: boolean }) {
    if (b.keep) { await this.db.cycleSettings.updateMany({ where: { userId: uid }, data: { enabled: false } }); return { ok: true, kept: true }; }
    return this.wipe(uid);
  }
  @Feature('health.cycle') @Delete() async wipe(@Uid() uid: string) {
    await this.db.$transaction([
      this.db.cycleLog.deleteMany({ where: { userId: uid } }),
      this.db.cycleSettings.deleteMany({ where: { userId: uid } }),
      this.db.qadaFast.deleteMany({ where: { userId: uid } }),
    ]);
    return { ok: true, deleted: true };
  }

  // ---- Missed fasts (qada): private count the person can edit; the app gives no rulings -------------------------------
  @Feature('health.cycle.faith') @Post('qada') async qada(@Uid() uid: string, @Body() b: { op: 'ADD' | 'MADE' | 'UNDO' | 'SET' | 'RAMADAN'; n?: number }) {
    const today = await this.today(uid);
    const cur = (await this.db.qadaFast.findUnique({ where: { userId: uid } })) ?? { owed: 0, made: 0, history: [] as any[] };
    let n = Number(b.n ?? 1), op = b.op;
    if (op === 'RAMADAN') {
      const r = await this.db.festival.findFirst({ where: { mode: 'RAMADAN', kind: 'SEASON', date: { lte: toDate(today) } }, orderBy: { date: 'desc' } });
      if (!r) throw new BadRequestException('No Ramadan dates found');
      const c = await this.cycle.load(uid, today);
      n = periodDaysBetween(c.ps.filter((p) => p.start <= today), dstr(r.date), [dstr(r.endDate ?? r.date), today].sort()[0]);
      op = 'ADD';
    }
    if (!['ADD', 'MADE', 'UNDO', 'SET'].includes(op)) throw new BadRequestException('Unknown change');
    const next = qadaApply(cur, op as any, n);
    const history = [...((cur.history as any[]) ?? []), { at: new Date().toISOString(), op: b.op, n }].slice(-100);
    await this.db.qadaFast.upsert({ where: { userId: uid }, create: { userId: uid, ...next, history }, update: { ...next, history } });
    return next;
  }
}

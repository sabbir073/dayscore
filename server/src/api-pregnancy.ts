/**
 * M50 (Master Part G): pregnancy mode, the trackers, the care schedule, the delivery plan, family roles and the switch
 * to after-birth care. Rules are in pregnancy.ts; everything personal is sealed; nothing here reaches circles, boards,
 * ads or AI prompts.
 */
import { BadRequestException, Body, Controller, Delete, ForbiddenException, Get, Injectable, NotFoundException, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { anchorsOf, place, timeOfDay } from './anchors';
import { DATE_RE, L, Uid, addDays, ageOf, dstr, l, toDate } from './common';
import { DayService } from './days';
import { Db } from './db';
import { Feature, Features } from './features';
import { Push } from './push';
import {
  Contraction, FAMILY_ALERT_GAP_H, FamilyEvent, KickSession, PregRules, SHARE_DEFAULT, Share, familyAlert, antenatalPlan, bmiBand, bpLevel, contractionView, deliveryTasks, dueFromLmp, familyView, kickView, lmpFromDue,
  mergeRules, moodWatch, nextVisit, postnatalPlan, stageOf, sugarLevel, tdPlan, weightView,
} from './pregnancy';
import { dec, enc } from './sealed';

const seal = (v: unknown) => enc(JSON.stringify(v))!;
const open = <T>(s?: string | null, d: T = {} as T): T => { try { const t = dec(s); return t ? (JSON.parse(t) as T) : d; } catch { return d; } };
const num = (v: unknown, lo: number, hi: number) => { const n = Number(v); return Number.isFinite(n) && n >= lo && n <= hi ? n : null; };
const text = (v: unknown, n = 120) => String(v ?? '').trim().slice(0, n);
const GO = l('Go to the hospital now. Call 999 if you cannot get there.', 'এখনই হাসপাতালে যান। যেতে না পারলে ৯৯৯-এ ফোন করুন।');
const TODAY_DOCTOR = l('Contact your doctor or the hospital today.', 'আজই ডাক্তার বা হাসপাতালে যোগাযোগ করুন।');
type Plan = { facility?: string; facilityPhone?: string; mapUrl?: string; budget?: number; transport?: string; transportPhone?: string; bloodGroup?: string; donor?: string; donorPhone?: string; documents?: string; notes?: string; calls?: { name: string; phone: string; role: string }[] };

@Injectable()
export class PregnancyService {
  constructor(private db: Db, private days: DayService, private features: Features, private push: Push) {}

  /**
   * Tells the people she invited (those who joined with the code) on their phone and in their inbox.
   * Only what she shares, never her logs; the same kind of message is not repeated inside its quiet gap.
   */
  async tellFamily(uid: string, event: FamilyEvent, x: { date?: string } = {}) {
    try {
      if (!(await this.features.isOn(uid, 'pregnancy.familyAlerts'))) return 0;
      const p = await this.db.pregnancyProfile.findUnique({ where: { userId: uid } });
      const members = await this.db.pregnancyMember.findMany({ where: { ownerId: uid, userId: { not: null } } });
      if (!p || !members.length) return 0;
      const her = await this.db.user.findUnique({ where: { id: uid }, select: { name: true, nickname: true } });
      const bn = x.date ? new Intl.DateTimeFormat('bn-BD', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${x.date}T00:00:00Z`)) : undefined;
      const en = x.date ? new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${x.date}T00:00:00Z`)) : undefined;
      const msg = familyAlert(event, p.share as Partial<Share>, { her: her?.nickname ?? her?.name ?? '', date: en, bn });
      if (!msg) return 0;
      const kind = `PREG_${event}`, since = new Date(Date.now() - FAMILY_ALERT_GAP_H[event] * 3600_000);
      let told = 0;
      for (const m of members) {
        const to = m.userId!;
        if (await this.db.notification.findFirst({ where: { userId: to, kind, createdAt: { gte: since }, ...(event === 'VISIT' ? { title: { equals: msg.title as any } } : {}) } })) continue;
        await this.db.notification.create({ data: { userId: to, kind, title: msg.title, body: msg.body } });
        told++;
        const u = await this.db.user.findUnique({ where: { id: to }, select: { locale: true } });
        const lang = u?.locale === 'en' ? 'en' : 'bn';
        if (await this.push.ready()) void this.push.toUser(to, { title: msg.title[lang], body: msg.body[lang], link: msg.link }).catch(() => undefined);
      }
      return told;
    } catch { return 0; } // a message to the family must never break her own screen
  }

  async rules(): Promise<PregRules> { return mergeRules((await this.db.appConfig.findUnique({ where: { key: 'pregnancy.rules' } }))?.value); }
  async profile(uid: string) {
    const p = await this.db.pregnancyProfile.findUnique({ where: { userId: uid } });
    if (!p || p.status === 'ENDED') throw new BadRequestException('Pregnancy mode is not on');
    return p;
  }
  logs<T>(uid: string, kind: string, from?: string) {
    return this.db.pregnancyLog.findMany({ where: { userId: uid, kind, ...(from ? { date: { gte: toDate(from) } } : {}) }, orderBy: { at: 'asc' } })
      .then((rows) => rows.map((r) => ({ id: r.id, date: dstr(r.date), at: r.at, ...open<T>(r.dataEnc) })));
  }
  /** The card that opens for every danger sign: go now, 999 and her saved facility. */
  redFlag(title: L, plan: Plan, body: L = GO) { return { title, body, call: '999', facility: plan.facility ? { name: plan.facility, phone: plan.facilityPhone ?? null, mapUrl: plan.mapUrl ?? null } : null }; }

  /** Pregnancy items inside the normal plan: rest, a safe walk, movement counting from week 28, and each check-up on its day. */
  async syncPlan(uid: string) {
    const p = await this.db.pregnancyProfile.findUnique({ where: { userId: uid } });
    const old = await this.db.userTask.findMany({ where: { userId: uid, source: 'preg' } });
    const want = new Map<string, Record<string, any>>();
    if (p && p.status !== 'ENDED') {
      const { today, profile } = await this.days.ctx(uid);
      const a = anchorsOf(profile), r = await this.rules();
      const item = (id: string, title: L, anchor: string, offsetMin: number, icon: string, rrule: string, link: string, start = today, weight = 6) => {
        const time = place(anchor as any, offsetMin, a);
        want.set(`preg:${id}`, { title, category: 'CUSTOM', anchor, offsetMin, time, timeOfDay: timeOfDay(time), weight, icon, rrule, link, active: true, remind: true, areaId: 'HEALTH', startDate: toDate(start) });
      };
      if (p.status === 'PREGNANT') {
        const lmp = dstr(p.lmp);
        item('rest', l('Rest on your left side for 30 minutes', 'বাম কাতে ৩০ মিনিট বিশ্রাম'), 'LUNCH', 45, 'bed', 'FREQ=DAILY', '/pregnancy');
        item('walk', l('Gentle 20-minute walk', '২০ মিনিট হালকা হাঁটা'), 'DINNER', -90, 'footprints', 'FREQ=DAILY', '/pregnancy/guide?kind=EXERCISE');
        if (stageOf(lmp, today).week >= r.kickFromWeek - 1) item('kicks', l("Count the baby's movements", 'বাচ্চার নড়াচড়া গুনুন'), 'DINNER', 45, 'baby', 'FREQ=DAILY', '/pregnancy/kicks', addDays(lmp, r.kickFromWeek * 7) > today ? addDays(lmp, r.kickFromWeek * 7) : today, 8);
      } else {
        item('rest', l('Sleep when the baby sleeps', 'বাচ্চা ঘুমালে আপনিও ঘুমান'), 'LUNCH', 45, 'bed', 'FREQ=DAILY', '/pregnancy');
        item('mood', l('How are you feeling today?', 'আজ মন কেমন?'), 'DINNER', 60, 'heart', 'FREQ=DAILY', '/pregnancy');
      }
      for (const v of await this.db.antenatalVisit.findMany({ where: { userId: uid, doneAt: null, date: { gte: toDate(today) } } })) {
        const d = dstr(v.date).replace(/-/g, '');
        const title = v.kind === 'TD' ? l(`Td vaccine, dose ${v.n}`, `টিডি টিকা, ডোজ ${v.n}`) : v.kind === 'PNC' ? l('Check-up after birth', 'প্রসবের পর চেকআপ') : l('Pregnancy check-up', 'গর্ভকালীন চেকআপ');
        item(`visit:${v.key}`, title, 'BREAKFAST', 60, 'stethoscope', `FREQ=DAILY;UNTIL=${d}`, '/pregnancy/visits', dstr(v.date), 10);
      }
    }
    for (const [catalogId, data] of want) {
      const row = old.find((t) => t.catalogId === catalogId);
      if (row) await this.db.userTask.update({ where: { id: row.id }, data: data as any });
      else await this.db.userTask.create({ data: { userId: uid, source: 'preg', catalogId, ...data } as any });
    }
    const gone = old.filter((t) => t.active && !want.has(t.catalogId ?? '')).map((t) => t.id);
    if (gone.length) await this.db.userTask.updateMany({ where: { id: { in: gone } }, data: { active: false } });
  }

  async content(kind: string | string[], opts: { trimester?: number; religion?: string | null } = {}) {
    const rows = await this.db.pregnancyContent.findMany({ where: { kind: { in: [kind].flat() }, status: 'PUBLISHED' }, orderBy: { order: 'asc' } });
    return rows.filter((c) => (c.trimester == null || opts.trimester == null || c.trimester === opts.trimester) && (!c.religionCode || c.religionCode === opts.religion))
      .map((c) => ({ id: c.id, kind: c.kind, title: c.title, body: c.body, tag: c.tag, sources: c.sources, reviewed: !!c.reviewedAt }));
  }

  /** Everything the pregnancy home shows. `forFamily` cuts it down to what she shares. */
  async state(uid: string) {
    const p = await this.db.pregnancyProfile.findUnique({ where: { userId: uid } });
    const { today, profile, user } = await this.days.ctx(uid);
    if (!p || p.status === 'ENDED') {
      const hp = await this.db.healthProfile.findUnique({ where: { userId: uid }, select: { sex: true } });
      const s = (profile.settings ?? {}) as { gender?: string; dob?: string };
      const age = s.dob ? ageOf(s.dob) : null;
      const female = (hp?.sex ?? s.gender) === 'FEMALE';
      return { active: false, canStart: female && (age == null || (age >= 15 && age <= 50)) };
    }
    const r = await this.rules(), plan = open<Plan>(p.planEnc), lmp = dstr(p.lmp);
    const visits = (await this.db.antenatalVisit.findMany({ where: { userId: uid }, orderBy: { date: 'asc' } })).map((v) => ({
      key: v.key, kind: v.kind, n: v.n, date: dstr(v.date), ownDate: v.ownDate, doneAt: v.doneAt, results: open<Record<string, unknown> | null>(v.resultsEnc, null),
      week: v.kind === 'ANC' ? Math.floor((v.date.getTime() - p.lmp.getTime()) / (7 * 86_400_000)) : null,
      ask: v.kind === 'ANC' ? r.visits[v.n - 1]?.ask ?? [] : [],
    }));
    const members = (await this.db.pregnancyMember.findMany({ where: { ownerId: uid }, orderBy: { createdAt: 'asc' } })).map((m) => ({ id: m.id, name: m.name, role: m.role, code: m.joinedAt ? null : m.code, joined: !!m.joinedAt, tasksDone: m.tasksDone }));
    const famDone = members.flatMap((m) => m.tasksDone);
    const base = { active: true, status: p.status, today, name: user.nickname ?? user.name, share: { ...SHARE_DEFAULT, ...((p.share ?? {}) as object) }, family: members, plan, emergency: '999' };

    if (p.status === 'POSTPARTUM') {
      const born = dstr(p.bornAt!), dayN = Math.max(0, Math.round((Date.parse(today) - Date.parse(born)) / 86_400_000));
      const moods = (await this.logs<{ mood: number }>(uid, 'MOOD', addDays(today, -14))).map((m) => ({ date: m.date, mood: m.mood }));
      const baby = p.babyId ? await this.db.childProfile.findUnique({ where: { id: p.babyId }, select: { id: true, name: true, sex: true, birthDate: true } }) : null;
      const pnc = visits.filter((v) => v.kind === 'PNC');
      return {
        ...base, born, days: dayN, weeks: Math.floor(dayN / 7), deliveryType: p.deliveryType, baby, babyToday: baby ? await this.babyDay(baby.id, today) : null,
        visits: pnc, next: nextVisit(pnc, today), mood: { today: moods.find((m) => m.date === today)?.mood ?? null, watch: moodWatch(moods, today, r) },
        safety: moodWatch(moods, today, r) ? this.redFlag(l('You have felt low for several days', 'কয়েক দিন ধরে আপনার মন খারাপ'), plan, l('This is common after birth and it can be treated. Please talk to a doctor today, and tell someone close to you. If you have thoughts of harming yourself or the baby, call 999 now.', 'প্রসবের পর এমন অনেকের হয়, এর চিকিৎসা আছে। আজই ডাক্তারের সাথে কথা বলুন, কাছের কাউকে জানান। নিজের বা বাচ্চার ক্ষতির চিন্তা এলে এখনই ৯৯৯-এ ফোন করুন।')) : null,
        care: await this.content('POSTPARTUM').then((c) => c.filter((x) => !x.tag || x.tag === (p.deliveryType ?? 'NORMAL'))),
        danger: await this.content(['MOTHER_DANGER', 'NEWBORN_DANGER']), spacing: p.spacingOptIn ? await this.content('SPACING') : null, spacingOptIn: p.spacingOptIn,
      };
    }

    const stage = stageOf(lmp, today);
    // The kick-count task joins the day list a week before it starts; nothing else writes that week, so check here.
    if (stage.week >= r.kickFromWeek - 1 && !(await this.db.userTask.count({ where: { userId: uid, catalogId: 'preg:kicks', active: true } }))) await this.syncPlan(uid);
    const wk = await this.db.pregnancyWeek.findFirst({ where: { week: { lte: Math.max(4, Math.min(42, stage.week)) }, status: 'PUBLISHED' }, orderBy: { week: 'desc' } });
    const since = addDays(today, -10);
    const [kicks, weights, bps, sugars, symptoms, moods, cons] = await Promise.all([
      this.logs<KickSession>(uid, 'KICK', since), this.logs<{ kg: number }>(uid, 'WEIGHT'), this.logs<{ sys: number; dia: number }>(uid, 'BP', addDays(today, -60)),
      this.logs<{ mmol: number; when: 'FASTING' | 'AFTER1H' | 'AFTER2H' }>(uid, 'SUGAR', addDays(today, -60)), this.logs<{ ids: string[] }>(uid, 'SYMPTOM', addDays(today, -7)),
      this.logs<{ mood: number }>(uid, 'MOOD', addDays(today, -14)), this.logs<{ list: Contraction[] }>(uid, 'CONTRACTION', addDays(today, -1)),
    ]);
    const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: profile.timezone ?? 'Asia/Dhaka', hour: '2-digit', hour12: false }).format(new Date())) % 24;
    const kv = kickView(kicks.map((k) => ({ date: k.date, startedAt: k.startedAt, endedAt: k.endedAt, count: k.count })), today, new Date(), r, hour);
    const running = kicks.find((k) => k.date === today && !k.endedAt) ?? null;
    const lastW = weights[weights.length - 1]?.kg ?? null, lastBp = bps[bps.length - 1] ?? null, lastSugar = sugars[sugars.length - 1] ?? null;
    const band = bmiBand(p.startBmi), w = weightView(p.startWeightKg, lastW, band, stage.week, r);
    const cv = contractionView(cons.flatMap((c) => c.list ?? []), new Date(), r);
    const anc = visits.filter((v) => v.kind !== 'PNC');
    const flags = [
      kv.redFlag ? this.redFlag(l('The baby is moving less than usual', 'বাচ্চা স্বাভাবিকের চেয়ে কম নড়ছে'), plan, TODAY_DOCTOR) : null,
      lastBp && lastBp.date >= addDays(today, -1) && bpLevel(lastBp.sys, lastBp.dia, r) !== 'OK' ? this.redFlag(l(`Blood pressure ${lastBp.sys}/${lastBp.dia} is high`, `ব্লাড প্রেসার ${lastBp.sys}/${lastBp.dia} বেশি`), plan, bpLevel(lastBp.sys, lastBp.dia, r) === 'SEVERE' ? GO : TODAY_DOCTOR) : null,
      lastSugar && lastSugar.date >= addDays(today, -1) && sugarLevel(lastSugar.mmol, lastSugar.when, r) !== 'OK' ? this.redFlag(l(`Blood sugar ${lastSugar.mmol} needs a doctor's look`, `ব্লাড সুগার ${lastSugar.mmol}, ডাক্তারকে দেখানো দরকার`), plan, sugarLevel(lastSugar.mmol, lastSugar.when, r) === 'SEVERE' ? GO : TODAY_DOCTOR) : null,
      cv.go ? this.redFlag(l('The contractions are regular and close', 'ব্যথা নিয়মিত ও ঘন ঘন আসছে'), plan, l('It is time to go to the hospital. Take your bag and your reports.', 'হাসপাতালে যাওয়ার সময় হয়েছে। ব্যাগ ও রিপোর্ট সাথে নিন।')) : null,
    ].filter(Boolean);
    return {
      ...base, stage, due: dstr(p.dueDate), dueSource: p.dueSource, lmp,
      weekInfo: wk ? { week: wk.week, size: wk.size, lengthCm: wk.lengthCm, weightG: wk.weightG, image: wk.imageKey ?? null, baby: wk.baby, mother: wk.mother, sources: wk.sources, reviewed: !!wk.reviewedAt } : null,
      visits: anc, next: nextVisit(anc, today), tasks: deliveryTasks(stage.week, [...p.planDone, ...famDone]).filter((t) => t.week <= stage.week + 4),
      kicks: stage.week >= r.kickFromWeek ? { ...kv, target: r.kickTarget, windowMin: r.kickWindowMin, running: running ? { startedAt: running.startedAt, count: running.count } : null, days: this.byDay(kicks, today) } : null,
      kicksFromWeek: r.kickFromWeek, labour: stage.week >= r.labourFromWeek, labourFromWeek: r.labourFromWeek, contractions: cv,
      weight: { ...w, start: p.startWeightKg, last: lastW, lastDate: weights[weights.length - 1]?.date ?? null, band, list: weights.slice(-20).map((x) => ({ date: x.date, kg: x.kg })) },
      watch: p.watch ?? {}, bp: lastBp ? { ...lastBp, level: bpLevel(lastBp.sys, lastBp.dia, r), list: bps.slice(-20) } : null,
      sugar: lastSugar ? { ...lastSugar, level: sugarLevel(lastSugar.mmol, lastSugar.when, r), list: sugars.slice(-20) } : null,
      symptoms: { chips: await this.content('SYMPTOM', { trimester: stage.trimester }), today: symptoms.filter((s) => s.date === today).flatMap((s) => s.ids ?? []) },
      mood: { today: moods.find((m) => m.date === today)?.mood ?? null },
      danger: await this.content('DANGER'), redFlags: flags, faith: await this.content('FAITH', { religion: profile.religionCode }), fasting: p.fasting ?? null,
      td: { had: p.tdHad },
    };
  }
  private byDay(kicks: { date: string; count: number }[], today: string) {
    return Array.from({ length: 7 }, (_, i) => { const d = addDays(today, i - 6); return { date: d, count: kicks.filter((k) => k.date === d).reduce((s, k) => s + k.count, 0) }; });
  }
  async babyDay(childId: string, today: string) {
    const rows = await this.db.babyLog.findMany({ where: { childId, at: { gte: new Date(`${today}T00:00:00+06:00`), lt: new Date(`${addDays(today, 1)}T00:00:00+06:00`) } }, orderBy: { at: 'desc' } });
    const feeds = rows.filter((x) => x.kind === 'FEED'), naps = rows.filter((x) => x.kind === 'SLEEP'), nappies = rows.filter((x) => x.kind === 'NAPPY');
    const sleepMin = naps.reduce((s, x) => s + (x.endAt ? Math.round((x.endAt.getTime() - x.at.getTime()) / 60_000) : 0), 0);
    return {
      feeds: feeds.length, lastFeed: feeds[0] ? { at: feeds[0].at, ...(feeds[0].data as object) } : null, sleepMin, sleeping: naps.find((x) => !x.endAt)?.at ?? null,
      wet: nappies.filter((x) => (x.data as any).wet).length, dirty: nappies.filter((x) => (x.data as any).dirty).length,
      // WHO: at least 8 feeds and 6 wet nappies in 24 hours once feeding is established.
      low: feeds.length > 0 && new Date().getUTCHours() + 6 >= 20 && (feeds.length < 8 || nappies.filter((x) => (x.data as any).wet).length < 6),
      list: rows.slice(0, 30).map((x) => ({ id: x.id, kind: x.kind, at: x.at, endAt: x.endAt, data: x.data })),
    };
  }
  async setStage(uid: string, stage: 'PREGNANT' | 'POSTPARTUM' | null) {
    await this.db.healthProfile.upsert({ where: { userId: uid }, create: { userId: uid, pregnancy: stage }, update: { pregnancy: stage } });
    this.features.forget(uid);
  }
}

@Controller('pregnancy')
export class PregnancyController {
  constructor(private db: Db, private days: DayService, private svc: PregnancyService) {}

  // Starting and the shared family view are open to accounts that are not (yet) in pregnancy mode.
  @Feature('health.profile') @Get() state(@Uid() uid: string) { return this.svc.state(uid); }

  /** Switch pregnancy mode on with the first day of the last period, or the due date the doctor gave. */
  @Feature('health.profile') @Post('start') async start(@Uid() uid: string, @Body() b: { lmp?: string; dueDate?: string; weightKg?: number; tdHad?: number }) {
    const st = await this.svc.state(uid);
    if (st.active) throw new BadRequestException('Pregnancy mode is already on');
    if (!(st as any).canStart) throw new ForbiddenException('Pregnancy mode is for women aged 15 to 50');
    const { today } = await this.days.ctx(uid);
    const lmp = DATE_RE.test(b?.lmp ?? '') ? b.lmp! : DATE_RE.test(b?.dueDate ?? '') ? lmpFromDue(b.dueDate!) : null;
    if (!lmp) throw new BadRequestException('Give the first day of your last period or your due date');
    const d = stageOf(lmp, today);
    if (lmp > today || d.daysPregnant > 44 * 7) throw new BadRequestException('That date does not fit a pregnancy now');
    const hp = await this.db.healthProfile.findUnique({ where: { userId: uid }, select: { heightCm: true, weightKg: true } });
    const kg = num(b?.weightKg, 30, 200) ?? hp?.weightKg ?? null;
    const bmi = kg && hp?.heightCm ? Math.round((kg / (hp.heightCm / 100) ** 2) * 10) / 10 : null;
    const data = { status: 'PREGNANT', lmp: toDate(lmp), dueDate: toDate(b?.dueDate && !b.lmp ? b.dueDate : dueFromLmp(lmp)), dueSource: b?.dueDate && !b.lmp ? 'DOCTOR' : 'LMP', startWeightKg: kg, startBmi: bmi, tdHad: Math.round(num(b?.tdHad, 0, 5) ?? 0), tdFirst: toDate(addDays(lmp, 16 * 7)), bornAt: null, deliveryType: null, babyId: null, planDone: [], bagDone: [] };
    await this.db.pregnancyProfile.upsert({ where: { userId: uid }, create: { userId: uid, ...data }, update: data });
    await this.resetVisits(uid, lmp, data.tdHad);
    await this.svc.setStage(uid, 'PREGNANT');
    await this.svc.syncPlan(uid);
    return this.svc.state(uid);
  }
  /** Suggested dates move with the due date; a date she typed herself and finished visits stay. */
  private async resetVisits(uid: string, lmp: string, tdHad: number) {
    const r = await this.svc.rules();
    const want = [...antenatalPlan(lmp, r), ...tdPlan(addDays(lmp, 16 * 7), tdHad, r).filter((v) => v.date <= addDays(lmp, 300))];
    const have = await this.db.antenatalVisit.findMany({ where: { userId: uid } });
    for (const v of want) {
      const row = have.find((x) => x.key === v.key);
      if (!row) await this.db.antenatalVisit.create({ data: { userId: uid, key: v.key, kind: v.kind, n: v.n, date: toDate(v.date) } });
      else if (!row.ownDate && !row.doneAt) await this.db.antenatalVisit.update({ where: { id: row.id }, data: { date: toDate(v.date) } });
    }
    const gone = have.filter((x) => x.kind !== 'PNC' && !x.key.startsWith('own-') && !x.doneAt && !x.ownDate && !want.some((v) => v.key === x.key)).map((x) => x.id);
    if (gone.length) await this.db.antenatalVisit.deleteMany({ where: { id: { in: gone } } });
  }

  @Feature('pregnancy') @Patch() async patch(@Uid() uid: string, @Body() b: Record<string, any>) {
    const p = await this.svc.profile(uid);
    const data: Record<string, any> = {};
    if (DATE_RE.test(b.dueDate ?? '')) { data.dueDate = toDate(b.dueDate); data.lmp = toDate(lmpFromDue(b.dueDate)); data.dueSource = 'DOCTOR'; }
    else if (DATE_RE.test(b.lmp ?? '')) { data.lmp = toDate(b.lmp); data.dueDate = toDate(dueFromLmp(b.lmp)); data.dueSource = 'LMP'; }
    if (b.startWeightKg !== undefined) { data.startWeightKg = num(b.startWeightKg, 30, 200); const hp = await this.db.healthProfile.findUnique({ where: { userId: uid }, select: { heightCm: true } }); data.startBmi = data.startWeightKg && hp?.heightCm ? Math.round((data.startWeightKg / (hp.heightCm / 100) ** 2) * 10) / 10 : p.startBmi; }
    if (b.watch && typeof b.watch === 'object') data.watch = { bp: !!b.watch.bp, sugar: !!b.watch.sugar };
    if (b.share && typeof b.share === 'object') data.share = { week: b.share.week !== false, visits: b.share.visits !== false, tasks: b.share.tasks !== false, logs: !!b.share.logs, alerts: b.share.alerts !== false };
    if (b.fasting && typeof b.fasting === 'object') data.fasting = { choice: ['FAST', 'NOT', 'ASK'].includes(b.fasting.choice) ? b.fasting.choice : 'ASK', missed: (Array.isArray(b.fasting.missed) ? b.fasting.missed : []).filter((d: unknown) => DATE_RE.test(String(d))).slice(0, 60) };
    if (typeof b.spacingOptIn === 'boolean') data.spacingOptIn = b.spacingOptIn;
    if (b.tdHad !== undefined) data.tdHad = Math.round(num(b.tdHad, 0, 5) ?? 0);
    if (DATE_RE.test(b.tdFirst ?? '')) data.tdFirst = toDate(b.tdFirst);
    await this.db.pregnancyProfile.update({ where: { userId: uid }, data });
    if ((data.lmp || data.tdHad !== undefined) && p.status === 'PREGNANT') await this.resetVisits(uid, dstr(data.lmp ?? p.lmp), data.tdHad ?? p.tdHad);
    await this.svc.syncPlan(uid);
    return this.svc.state(uid);
  }

  /** Weight, blood pressure, sugar, symptoms and mood. The answer carries the red-flag card when the value needs it. */
  @Feature('pregnancy') @Post('logs') async log(@Uid() uid: string, @Body() b: Record<string, any>) {
    const p = await this.svc.profile(uid), { today } = await this.days.ctx(uid), r = await this.svc.rules(), plan = open<Plan>(p.planEnc);
    const kind = String(b?.kind ?? '').toUpperCase();
    let data: Record<string, unknown>, flag: ReturnType<PregnancyService['redFlag']> | null = null, tips: unknown[] = [];
    if (kind === 'WEIGHT') { const kg = num(b.kg, 30, 200); if (kg == null) throw new BadRequestException('Enter the weight in kg'); data = { kg: Math.round(kg * 10) / 10 }; if (p.startWeightKg == null) await this.db.pregnancyProfile.update({ where: { userId: uid }, data: { startWeightKg: kg } }); }
    else if (kind === 'BP') {
      const sys = num(b.sys, 60, 260), dia = num(b.dia, 30, 160); if (sys == null || dia == null || dia >= sys) throw new BadRequestException('Enter both blood pressure numbers');
      data = { sys: Math.round(sys), dia: Math.round(dia) };
      const lv = bpLevel(sys, dia, r); if (lv !== 'OK') flag = this.svc.redFlag(l(`Blood pressure ${data.sys}/${data.dia} is high`, `ব্লাড প্রেসার ${data.sys}/${data.dia} বেশি`), plan, lv === 'SEVERE' ? GO : TODAY_DOCTOR);
    } else if (kind === 'SUGAR') {
      const mmol = num(b.mmol, 1, 35), when = ['FASTING', 'AFTER1H', 'AFTER2H'].includes(b.when) ? b.when : 'FASTING'; if (mmol == null) throw new BadRequestException('Enter the sugar value in mmol/L');
      data = { mmol: Math.round(mmol * 10) / 10, when };
      const lv = sugarLevel(mmol, when, r); if (lv !== 'OK') flag = this.svc.redFlag(l(`Blood sugar ${data.mmol} needs a doctor's look`, `ব্লাড সুগার ${data.mmol}, ডাক্তারকে দেখানো দরকার`), plan, lv === 'SEVERE' ? GO : TODAY_DOCTOR);
    } else if (kind === 'SYMPTOM') {
      const all = await this.db.pregnancyContent.findMany({ where: { kind: { in: ['SYMPTOM', 'DANGER', 'MOTHER_DANGER', 'NEWBORN_DANGER'] }, status: 'PUBLISHED' } });
      const picked = all.filter((c) => (Array.isArray(b.ids) ? b.ids : []).includes(c.id));
      if (!picked.length) throw new BadRequestException('Choose what you feel');
      data = { ids: picked.map((c) => c.id) };
      const danger = picked.find((c) => c.tag === 'DANGER');
      if (danger) flag = this.svc.redFlag(danger.title as L, plan, danger.body as L);
      tips = picked.filter((c) => c.tag !== 'DANGER').map((c) => ({ id: c.id, title: c.title, body: c.body }));
    } else if (kind === 'MOOD') { const mood = num(b.mood, 1, 5); if (mood == null) throw new BadRequestException('Choose how you feel'); data = { mood: Math.round(mood) }; }
    else throw new BadRequestException('Unknown tracker');
    // One weight, mood and symptom entry a day (the new one replaces it); BP and sugar keep every reading.
    if (['WEIGHT', 'MOOD', 'SYMPTOM'].includes(kind)) await this.db.pregnancyLog.deleteMany({ where: { userId: uid, kind, date: toDate(today) } });
    await this.db.pregnancyLog.create({ data: { userId: uid, kind, date: toDate(today), dataEnc: seal(data) } });
    const state = await this.svc.state(uid);
    return { redFlag: flag ?? (kind === 'MOOD' ? (state as any).safety ?? null : null), tips, state };
  }
  @Feature('pregnancy') @Get('logs') async trend(@Uid() uid: string, @Query('kind') kind: string, @Query('days') days?: string) {
    const k = String(kind ?? '').toUpperCase();
    if (!['WEIGHT', 'BP', 'SUGAR', 'SYMPTOM', 'MOOD', 'KICK'].includes(k)) throw new BadRequestException('Unknown tracker');
    const { today } = await this.days.ctx(uid);
    return this.svc.logs(uid, k, addDays(today, -Math.max(1, Math.min(300, Number(days) || 90))));
  }
  @Feature('pregnancy') @Delete('logs/:id') async unlog(@Uid() uid: string, @Param('id') id: string) { await this.db.pregnancyLog.deleteMany({ where: { id, userId: uid } }); return this.svc.state(uid); }

  /** Kick counter: start a session, tap once per movement, stop. */
  @Feature('pregnancy.kicks') @Post('kicks') async kicks(@Uid() uid: string, @Body() b: { action: string }) {
    await this.svc.profile(uid);
    const { today } = await this.days.ctx(uid);
    const rows = await this.db.pregnancyLog.findMany({ where: { userId: uid, kind: 'KICK', date: toDate(today) }, orderBy: { at: 'desc' } });
    const run = rows.map((r) => ({ id: r.id, ...open<KickSession>(r.dataEnc) })).find((s) => !s.endedAt);
    const action = String(b?.action ?? '').toUpperCase(), now = new Date().toISOString();
    if (action === 'START') { if (!run) await this.db.pregnancyLog.create({ data: { userId: uid, kind: 'KICK', date: toDate(today), dataEnc: seal({ startedAt: now, endedAt: null, count: 0 }) } }); }
    else if (action === 'TAP' || action === 'UNDO') {
      if (!run) await this.db.pregnancyLog.create({ data: { userId: uid, kind: 'KICK', date: toDate(today), dataEnc: seal({ startedAt: now, endedAt: null, count: action === 'TAP' ? 1 : 0 }) } });
      else await this.db.pregnancyLog.update({ where: { id: run.id }, data: { dataEnc: seal({ startedAt: run.startedAt, endedAt: null, count: Math.max(0, run.count + (action === 'TAP' ? 1 : -1)) }) } });
    } else if (action === 'STOP') { if (run) await this.db.pregnancyLog.update({ where: { id: run.id }, data: { dataEnc: seal({ startedAt: run.startedAt, endedAt: now, count: run.count }) } }); }
    else throw new BadRequestException('Unknown action');
    const s = (await this.svc.state(uid)) as any;
    return { kicks: s.kicks, redFlag: (s.redFlags ?? []).find((f: any) => /moving less/.test(f.title.en)) ?? null };
  }

  /** Contraction timer: START when one begins, STOP when it ends. Kept as one sealed list per day. */
  @Feature('pregnancy.contractions') @Post('contractions') async contractions(@Uid() uid: string, @Body() b: { action: string }) {
    const p = await this.svc.profile(uid), { today } = await this.days.ctx(uid), r = await this.svc.rules();
    const row = await this.db.pregnancyLog.findFirst({ where: { userId: uid, kind: 'CONTRACTION', date: toDate(today) } });
    let list = open<{ list: Contraction[] }>(row?.dataEnc, { list: [] }).list ?? [];
    const action = String(b?.action ?? '').toUpperCase(), now = new Date().toISOString(), cur = list.find((c) => !c.end);
    if (action === 'START') { if (!cur) list.push({ start: now, end: null }); }
    else if (action === 'STOP') { if (cur) cur.end = now; }
    else if (action === 'UNDO') list.pop();
    else if (action === 'CLEAR') list = [];
    else throw new BadRequestException('Unknown action');
    list = list.slice(-200);
    if (row) await this.db.pregnancyLog.update({ where: { id: row.id }, data: { dataEnc: seal({ list }) } });
    else await this.db.pregnancyLog.create({ data: { userId: uid, kind: 'CONTRACTION', date: toDate(today), dataEnc: seal({ list }) } });
    const y = await this.db.pregnancyLog.findFirst({ where: { userId: uid, kind: 'CONTRACTION', date: toDate(addDays(today, -1)) } });
    const view = contractionView([...(open<{ list: Contraction[] }>(y?.dataEnc, { list: [] }).list ?? []), ...list], new Date(), r);
    if (view.go && (action === 'START' || action === 'STOP')) await this.svc.tellFamily(uid, 'GO');
    return { view, running: list.find((c) => !c.end)?.start ?? null, list: list.slice(-12).reverse(), rule: r.contraction, redFlag: view.go ? this.svc.redFlag(l('The contractions are regular and close', 'ব্যথা নিয়মিত ও ঘন ঘন আসছে'), open<Plan>(p.planEnc), l('It is time to go to the hospital. Take your bag and your reports.', 'হাসপাতালে যাওয়ার সময় হয়েছে। ব্যাগ ও রিপোর্ট সাথে নিন।')) : null };
  }
  @Feature('pregnancy.contractions') @Get('contractions') async contractionState(@Uid() uid: string) {
    const p = await this.svc.profile(uid), { today } = await this.days.ctx(uid), r = await this.svc.rules();
    const rows = await this.db.pregnancyLog.findMany({ where: { userId: uid, kind: 'CONTRACTION', date: { gte: toDate(addDays(today, -1)) } }, orderBy: { date: 'asc' } });
    const list = rows.flatMap((x) => open<{ list: Contraction[] }>(x.dataEnc, { list: [] }).list ?? []);
    const view = contractionView(list, new Date(), r);
    return { view, running: list.find((c) => !c.end)?.start ?? null, list: list.slice(-12).reverse(), rule: r.contraction, redFlag: view.go ? this.svc.redFlag(l('The contractions are regular and close', 'ব্যথা নিয়মিত ও ঘন ঘন আসছে'), open<Plan>(p.planEnc), l('It is time to go to the hospital. Take your bag and your reports.', 'হাসপাতালে যাওয়ার সময় হয়েছে। ব্যাগ ও রিপোর্ট সাথে নিন।')) : null };
  }

  /** Her doctor's actual date, "done", and the results to show at the next visit. */
  @Feature('pregnancy.visits') @Patch('visits/:key') async visit(@Uid() uid: string, @Param('key') key: string, @Body() b: Record<string, any>) {
    await this.svc.profile(uid);
    const v = await this.db.antenatalVisit.findUnique({ where: { userId_key: { userId: uid, key } } });
    if (!v) throw new NotFoundException('Visit not found');
    const data: Record<string, any> = {};
    if (DATE_RE.test(b.date ?? '')) { data.date = toDate(b.date); data.ownDate = true; }
    if (typeof b.done === 'boolean') data.doneAt = b.done ? new Date() : null;
    if (b.results && typeof b.results === 'object') {
      const x = b.results;
      data.resultsEnc = seal({ weight: num(x.weight, 30, 200), sys: num(x.sys, 60, 260), dia: num(x.dia, 30, 160), hb: num(x.hb, 3, 20), urine: text(x.urine, 80), ultrasound: text(x.ultrasound, 400), notes: text(x.notes, 600) });
      if (b.done === undefined) data.doneAt = v.doneAt ?? new Date();
    }
    await this.db.antenatalVisit.update({ where: { id: v.id }, data });
    if (data.date && !data.doneAt && !v.doneAt && b.date >= (await this.days.ctx(uid)).today) await this.svc.tellFamily(uid, 'VISIT', { date: b.date });
    await this.svc.syncPlan(uid);
    return this.svc.state(uid);
  }
  @Feature('pregnancy.visits') @Post('visits') async addVisit(@Uid() uid: string, @Body() b: { date: string }) {
    const p = await this.svc.profile(uid);
    if (!DATE_RE.test(b?.date ?? '')) throw new BadRequestException('Pick the date');
    const n = await this.db.antenatalVisit.count({ where: { userId: uid } });
    await this.db.antenatalVisit.create({ data: { userId: uid, key: `own-${n + 1}-${Date.now() % 100000}`, kind: p.status === 'POSTPARTUM' ? 'PNC' : 'ANC', n: 0, date: toDate(b.date), ownDate: true } });
    if (b.date >= (await this.days.ctx(uid)).today) await this.svc.tellFamily(uid, 'VISIT', { date: b.date });
    await this.svc.syncPlan(uid);
    return this.svc.state(uid);
  }
  /** One page to show the doctor: the week, the trackers and the earlier results. */
  @Feature('pregnancy.visits') @Get('summary') async summary(@Uid() uid: string) {
    const s = (await this.svc.state(uid)) as any;
    if (!s.active) throw new BadRequestException('Pregnancy mode is not on');
    return { name: s.name, stage: s.stage ?? null, due: s.due ?? null, weight: s.weight ?? null, bp: s.bp?.list ?? [], sugar: s.sugar?.list ?? [], kicks: s.kicks?.days ?? [], visits: (s.visits ?? []).filter((v: any) => v.doneAt), symptoms: await this.svc.logs(uid, 'SYMPTOM', addDays(s.today, -30)) };
  }

  /** Delivery plan (sealed). A budget makes a savings goal in Money. */
  @Feature('pregnancy.plan') @Put('plan') async plan(@Uid() uid: string, @Body() b: Record<string, any>) {
    const p = await this.svc.profile(uid);
    const plan: Plan = {
      facility: text(b.facility), facilityPhone: text(b.facilityPhone, 20), mapUrl: /^https:\/\//.test(b.mapUrl ?? '') ? text(b.mapUrl, 300) : '', budget: num(b.budget, 0, 10_000_000) ?? undefined, transport: text(b.transport), transportPhone: text(b.transportPhone, 20),
      bloodGroup: ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].includes(b.bloodGroup) ? b.bloodGroup : '', donor: text(b.donor), donorPhone: text(b.donorPhone, 20), documents: text(b.documents, 300), notes: text(b.notes, 600),
      calls: (Array.isArray(b.calls) ? b.calls : []).slice(0, 6).map((c: any) => ({ name: text(c?.name, 40), phone: text(c?.phone, 20), role: text(c?.role, 20) })).filter((c: any) => c.name && c.phone),
    };
    await this.db.pregnancyProfile.update({ where: { userId: uid }, data: { planEnc: seal(plan) } });
    if (plan.budget) {
      const goal = await this.db.savingsGoal.findFirst({ where: { userId: uid, preset: 'delivery' } });
      if (goal) await this.db.savingsGoal.update({ where: { id: goal.id }, data: { target: String(plan.budget), deadline: p.dueDate } });
      else await this.db.savingsGoal.create({ data: { userId: uid, title: 'প্রসবের খরচ', target: String(plan.budget), deadline: p.dueDate, preset: 'delivery', icon: 'baby' } });
    }
    return this.svc.state(uid);
  }
  @Feature('pregnancy.plan') @Post('plan/tasks/:key') async planTask(@Uid() uid: string, @Param('key') key: string, @Body() b: { done?: boolean; bag?: boolean }) {
    const p = await this.svc.profile(uid), field = b?.bag ? 'bagDone' : 'planDone';
    const set = new Set(p[field]); if (b?.done === false) set.delete(key); else set.add(key);
    await this.db.pregnancyProfile.update({ where: { userId: uid }, data: { [field]: [...set].slice(0, 60) } });
    return b?.bag ? this.labour(uid) : this.svc.state(uid);
  }

  /** Labour mode (from week 37): timer, bag, plan, facility, transport, donor and one-tap calls. */
  @Feature('pregnancy.labour') @Get('labour') async labour(@Uid() uid: string) {
    const p = await this.svc.profile(uid), plan = open<Plan>(p.planEnc);
    const bag = (await this.svc.content('BAG')).map((x) => ({ id: x.id, title: x.title, done: p.bagDone.includes(x.id) }));
    const calls = [...(plan.calls ?? []), ...(plan.facilityPhone ? [{ name: plan.facility || 'Hospital', phone: plan.facilityPhone, role: 'FACILITY' }] : []), ...(plan.transportPhone ? [{ name: plan.transport || 'Transport', phone: plan.transportPhone, role: 'TRANSPORT' }] : []), ...(plan.donorPhone ? [{ name: plan.donor || 'Blood donor', phone: plan.donorPhone, role: 'DONOR' }] : []), { name: '999', phone: '999', role: 'EMERGENCY' }];
    return { plan, bag, calls, contractions: await this.contractionState(uid), danger: await this.svc.content('DANGER') };
  }

  /** Food check, exercise library, danger signs and the rest of the reviewed lists. */
  @Feature('pregnancy') @Get('guide') async guide(@Uid() uid: string, @Query('kind') kind: string, @Query('q') q?: string) {
    const p = await this.svc.profile(uid), { today, profile } = await this.days.ctx(uid);
    const k = String(kind ?? '').toUpperCase();
    if (!['FOOD', 'EXERCISE', 'DANGER', 'SYMPTOM', 'FAITH', 'BAG', 'POSTPARTUM', 'MOTHER_DANGER', 'NEWBORN_DANGER'].includes(k)) throw new BadRequestException('Unknown list');
    const tri = p.status === 'PREGNANT' ? stageOf(dstr(p.lmp), today).trimester : undefined;
    let rows = await this.svc.content(k, { trimester: k === 'EXERCISE' ? undefined : tri, religion: profile.religionCode });
    // Exercise: items marked for a later trimester only show once she is there (no lying flat after mid-pregnancy).
    if (k === 'EXERCISE' && tri) { const all = await this.db.pregnancyContent.findMany({ where: { kind: 'EXERCISE', status: 'PUBLISHED' }, select: { id: true, trimester: true } }); rows = rows.filter((x) => (all.find((a) => a.id === x.id)?.trimester ?? 1) <= tri); }
    const needle = text(q, 40).toLowerCase();
    if (needle) rows = rows.filter((x) => `${(x.title as any).en} ${(x.title as any).bn} ${(x.body as any).en} ${(x.body as any).bn}`.toLowerCase().includes(needle));
    return { kind: k, trimester: tri ?? null, rows, note: l('General guidance from WHO and national sources. Your own doctor knows your case: follow their advice first.', 'WHO ও জাতীয় নির্দেশিকার সাধারণ পরামর্শ। আপনার অবস্থা আপনার ডাক্তার জানেন: আগে তাঁর পরামর্শ মানুন।') };
  }

  // ---- Family: husband or mother, with their own tasks ------------------------------------------------------------------
  @Feature('pregnancy.family') @Post('family') async invite(@Uid() uid: string, @Body() b: { name: string; role?: string }) {
    await this.svc.profile(uid);
    if (!text(b?.name, 40)) throw new BadRequestException('Give a name');
    if ((await this.db.pregnancyMember.count({ where: { ownerId: uid } })) >= 4) throw new BadRequestException('You can invite up to 4 people');
    const code = randomBytes(4).toString('hex').toUpperCase();
    await this.db.pregnancyMember.create({ data: { ownerId: uid, name: text(b.name, 40), role: ['HUSBAND', 'MOTHER', 'OTHER'].includes(b.role ?? '') ? b.role! : 'HUSBAND', code } });
    return this.svc.state(uid);
  }
  @Feature('pregnancy.family') @Delete('family/:id') async uninvite(@Uid() uid: string, @Param('id') id: string) { await this.db.pregnancyMember.deleteMany({ where: { id, ownerId: uid } }); return this.svc.state(uid); }

  /** The invited person types the code; any account can (a husband's account never has pregnancy mode of its own). */
  @Feature('health.profile') @Post('join') async join(@Uid() uid: string, @Body() b: { code: string }) {
    const m = await this.db.pregnancyMember.findUnique({ where: { code: text(b?.code, 12).toUpperCase() } });
    if (!m || m.joinedAt || m.ownerId === uid) throw new BadRequestException('This code is not valid');
    await this.db.pregnancyMember.update({ where: { id: m.id }, data: { userId: uid, joinedAt: new Date() } });
    return this.shared(uid);
  }
  /** What she shares, and this person's own tasks. Symptoms and logs only if she turned that on. */
  @Feature('health.profile') @Get('shared') async shared(@Uid() uid: string) {
    const mine = await this.db.pregnancyMember.findMany({ where: { userId: uid } });
    const out = [];
    for (const m of mine) {
      const p = await this.db.pregnancyProfile.findUnique({ where: { userId: m.ownerId } });
      if (!p || p.status === 'ENDED') continue;
      const full = (await this.svc.state(m.ownerId)) as any;
      const view = familyView(full, p.share as any) as any;
      const week = full.stage?.week ?? 40;
      out.push({ memberId: m.id, role: m.role, her: full.name, status: p.status, ...view, visits: view.visits?.map((v: any) => ({ key: v.key, kind: v.kind, date: v.date, doneAt: v.doneAt, week: v.week })) ?? undefined, next: view.next ? { date: view.next.date, inDays: view.next.inDays, kind: view.next.kind } : undefined,
        myTasks: p.status === 'PREGNANT' ? deliveryTasks(week, m.tasksDone, 'FAMILY').filter((t) => t.week <= week + 4) : [], danger: full.danger?.map((d: any) => ({ id: d.id, title: d.title, body: d.body })) ?? [], emergency: '999' });
    }
    return { rows: out };
  }
  @Feature('health.profile') @Post('shared/:memberId/tasks/:key') async familyTask(@Uid() uid: string, @Param('memberId') memberId: string, @Param('key') key: string, @Body() b: { done?: boolean }) {
    const m = await this.db.pregnancyMember.findFirst({ where: { id: memberId, userId: uid } });
    if (!m) throw new NotFoundException('Not found');
    const set = new Set(m.tasksDone); if (b?.done === false) set.delete(key); else set.add(key);
    await this.db.pregnancyMember.update({ where: { id: m.id }, data: { tasksDone: [...set].slice(0, 30) } });
    return this.shared(uid);
  }

  // ---- Birth and after --------------------------------------------------------------------------------------------------
  /** "বাচ্চা হয়ে গেছে": after-birth mode starts and the baby gets a profile (growth charts and vaccines live there). */
  @Feature('pregnancy') @Post('born') async born(@Uid() uid: string, @Body() b: { name?: string; birthDate?: string; weightKg?: number; sex?: string; deliveryType?: string }) {
    const p = await this.svc.profile(uid), { today } = await this.days.ctx(uid);
    if (p.status !== 'PREGNANT') throw new BadRequestException('Already recorded');
    const birth = DATE_RE.test(b?.birthDate ?? '') && b.birthDate! <= today ? b.birthDate! : today;
    const kg = num(b?.weightKg, 0.4, 7), weeks = stageOf(dstr(p.lmp), birth).week;
    const baby = await this.db.childProfile.create({ data: { parentUserId: uid, name: text(b?.name, 40) || 'বাবু', birthYear: +birth.slice(0, 4), birthDate: toDate(birth), sex: b?.sex === 'FEMALE' ? 'FEMALE' : b?.sex === 'MALE' ? 'MALE' : null, gestationWeeks: weeks < 37 ? weeks : null, weights: kg ? [{ date: birth, kg }] : [] } });
    await this.db.pregnancyProfile.update({ where: { userId: uid }, data: { status: 'POSTPARTUM', bornAt: toDate(birth), deliveryType: b?.deliveryType === 'CAESAREAN' ? 'CAESAREAN' : 'NORMAL', babyId: baby.id } });
    await this.db.antenatalVisit.deleteMany({ where: { userId: uid, kind: { in: ['ANC'] }, doneAt: null } });
    for (const v of postnatalPlan(birth, await this.svc.rules())) await this.db.antenatalVisit.upsert({ where: { userId_key: { userId: uid, key: v.key } }, create: { userId: uid, key: v.key, kind: 'PNC', n: v.n, date: toDate(v.date) }, update: { date: toDate(v.date), doneAt: null } });
    await this.svc.setStage(uid, 'POSTPARTUM');
    await this.svc.tellFamily(uid, 'BORN');
    await this.svc.syncPlan(uid);
    return this.svc.state(uid);
  }
  /** Leaves pregnancy mode quietly (also after a loss): the plan items go, the records stay sealed until she deletes them. */
  @Feature('pregnancy') @Post('end') async end(@Uid() uid: string, @Body() b: { erase?: boolean }) {
    await this.svc.profile(uid);
    await this.db.pregnancyProfile.update({ where: { userId: uid }, data: { status: 'ENDED' } });
    if (b?.erase) { await this.db.pregnancyLog.deleteMany({ where: { userId: uid } }); await this.db.antenatalVisit.deleteMany({ where: { userId: uid } }); await this.db.pregnancyMember.deleteMany({ where: { ownerId: uid } }); await this.db.pregnancyProfile.delete({ where: { userId: uid } }); }
    await this.svc.setStage(uid, null);
    await this.svc.syncPlan(uid);
    return this.svc.state(uid);
  }

  /** Baby: feeds (left, right, bottle), sleep and nappies. */
  @Feature('pregnancy.baby') @Post('baby/logs') async babyLog(@Uid() uid: string, @Body() b: Record<string, any>) {
    const p = await this.svc.profile(uid), { today } = await this.days.ctx(uid);
    if (!p.babyId) throw new BadRequestException('No baby profile yet');
    const kind = String(b?.kind ?? '').toUpperCase();
    if (kind === 'FEED') {
      const side = ['LEFT', 'RIGHT', 'BOTH', 'BOTTLE'].includes(b.side) ? b.side : 'LEFT';
      await this.db.babyLog.create({ data: { childId: p.babyId, userId: uid, kind, data: { side, minutes: num(b.minutes, 1, 120), ml: side === 'BOTTLE' ? num(b.ml, 5, 400) : null } } });
    } else if (kind === 'NAPPY') await this.db.babyLog.create({ data: { childId: p.babyId, userId: uid, kind, data: { wet: b.wet !== false, dirty: !!b.dirty } } });
    else if (kind === 'SLEEP') {
      const run = await this.db.babyLog.findFirst({ where: { childId: p.babyId, kind: 'SLEEP', endAt: null }, orderBy: { at: 'desc' } });
      if (run) await this.db.babyLog.update({ where: { id: run.id }, data: { endAt: new Date() } }); else await this.db.babyLog.create({ data: { childId: p.babyId, userId: uid, kind } });
    } else throw new BadRequestException('Unknown log');
    return this.svc.babyDay(p.babyId, today);
  }
  @Feature('pregnancy.baby') @Delete('baby/logs/:id') async babyUnlog(@Uid() uid: string, @Param('id') id: string) {
    const p = await this.svc.profile(uid), { today } = await this.days.ctx(uid);
    await this.db.babyLog.deleteMany({ where: { id, userId: uid } });
    return this.svc.babyDay(p.babyId!, today);
  }
}

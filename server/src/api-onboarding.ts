/**
 * M46 Part B: onboarding questions come from admin (OnboardingQuestion rows), answers save after every screen, and
 * the life analysis turns them into rule outputs, an AI explanation that may only restate those rules, and a
 * routine the person approves.
 */
import { BadRequestException, Body, Controller, Delete, Get, NotFoundException, Param, Post, Put } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { Ai } from './ai';
import { ADMIN_ROLES, L, Roles, Uid, ageOf } from './common';
import { Db } from './db';
import { DayService } from './days';
import { Feature, FeatureExempt, Features } from './features';
import { LifeInput, RuleOut, analyse, bmiOf, keepBacked, topThree, BMI_CUTS } from './lifeplan';
import { evalRule, ruleError } from './onboarding-expr';
import { PlanController } from './plan-catalog';
import { enc } from './sealed';
import { logConsent } from './api-privacy';

const BAND = (age: number | null) => (age == null ? null : age < 18 ? '13-17' : age < 30 ? '18-29' : age < 45 ? '30-44' : age < 65 ? '45-64' : '65+');
const PROFILE_TIMES = ['wakeTime', 'sleepTime', 'breakfastTime', 'lunchTime', 'dinnerTime', 'workStart', 'workEnd'];
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

type Q = { key: string; chapter: string; order: number; type: string; text: unknown; line: unknown; help: unknown; options: unknown; showIf: string | null; required: boolean };

@Controller('onboarding')
export class OnboardingController {
  constructor(private db: Db, private days: DayService, private features: Features, private ai: Ai) {}

  /** Answers plus computed values (age, sex, religion) that showIf rules can use. */
  private async vars(uid: string) {
    const [answers, prof, hp] = await Promise.all([
      this.db.onboardingAnswer.findMany({ where: { userId: uid } }),
      this.db.profile.findUnique({ where: { userId: uid } }),
      this.db.healthProfile.findUnique({ where: { userId: uid } }),
    ]);
    const a: Record<string, any> = {};
    for (const x of answers) a[x.key] = x.skipped ? null : x.value;
    const s = (prof?.settings ?? {}) as Record<string, any>;
    const dob = a.dob ?? s.dob ?? null;
    a.age = typeof dob === 'string' ? ageOf(dob) : null;
    a.sex = hp?.sex ?? s.gender ?? null;
    a.religion = prof?.religionCode ?? null;
    a.profession = prof?.professionCode ?? null;
    return { a, answers, prof, hp };
  }

  private visible(qs: Q[], a: Record<string, any>) {
    return qs.filter((q) => { try { return evalRule(q.showIf, a); } catch { return false; } });
  }

  /** Every active question in order, with the person's answers and which ones apply now. */
  @Feature('core.onboarding') @Get('questions') async questions(@Uid() uid: string) {
    const qs = (await this.db.onboardingQuestion.findMany({ where: { active: true }, orderBy: [{ order: 'asc' }] })) as Q[];
    const { a, answers } = await this.vars(uid);
    const shown = new Set(this.visible(qs, a).map((q) => q.key));
    const byKey = new Map(answers.map((x) => [x.key, x]));
    return qs.map((q) => ({ ...q, show: shown.has(q.key), answer: byKey.get(q.key)?.value ?? null, skipped: byKey.get(q.key)?.skipped ?? false }));
  }

  /** Saves one answer (or a skip, "পরে বলব") and writes it where the rest of the app reads it. */
  @Feature('core.onboarding') @Put('answers/:key') async answer(@Uid() uid: string, @Param('key') key: string, @Body() b: { value?: unknown; skipped?: boolean }) {
    const q = await this.db.onboardingQuestion.findUnique({ where: { key } });
    if (!q) throw new NotFoundException('Unknown question');
    const skipped = !!b?.skipped;
    if (skipped && q.required) throw new BadRequestException('This answer is needed');
    if (!skipped && (b?.value === undefined || b.value === null || b.value === '')) throw new BadRequestException('Please answer or skip');
    const before = await this.db.onboardingAnswer.findUnique({ where: { userId_key: { userId: uid, key } } });
    const value = skipped ? null : await this.apply(uid, q.type, key, b.value, before?.value);
    await this.db.onboardingAnswer.upsert({ where: { userId_key: { userId: uid, key } }, create: { userId: uid, key, value: (value ?? null) as any, skipped }, update: { value: (value ?? null) as any, skipped } });
    this.features.forget(uid);
    return this.questions(uid);
  }

  /** Writes an answer into Profile, HealthProfile, ChildProfile and medicines; returns what is stored as the answer. */
  private async apply(uid: string, type: string, key: string, v: any, before: any): Promise<unknown> {
    const prof = await this.db.profile.findUnique({ where: { userId: uid } });
    const settings = { ...((prof?.settings ?? {}) as Record<string, any>) };
    const hp = (data: Record<string, unknown>) => this.db.healthProfile.upsert({ where: { userId: uid }, create: { userId: uid, ...data }, update: data });
    const setS = async (patch: Record<string, unknown>) => { Object.assign(settings, patch); await this.db.profile.update({ where: { userId: uid }, data: { settings } }); };
    if (type === 'TIMES') {
      // Times that are Profile columns (wake, sleep, meals, work) move the day's anchors; others stay in settings.
      if (!v || typeof v !== 'object') throw new BadRequestException('Times are HH:MM');
      const data: Record<string, string> = {};
      for (const [k, t] of Object.entries(v)) if (TIME_RE.test(String(t))) data[k] = String(t);
      const cols = Object.fromEntries(Object.entries(data).filter(([k]) => PROFILE_TIMES.includes(k)));
      if (Object.keys(cols).length) await this.db.profile.update({ where: { userId: uid }, data: cols });
      const rest = Object.fromEntries(Object.entries(data).filter(([k]) => !PROFILE_TIMES.includes(k)));
      if (Object.keys(rest).length) await setS(rest);
      return data;
    }
    switch (key) {
      case 'dob': {
        if (typeof v !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(v)) throw new BadRequestException('Date of birth is YYYY-MM-DD');
        const age = ageOf(v);
        if (age == null) throw new BadRequestException('Date of birth is not valid');
        if (age < 13) throw new BadRequestException('DayScore accounts are for 13 and over. A parent can add a child in Family.');
        await setS({ dob: v, teen: age < 18 });
        await hp({ ageBand: BAND(age) });
        return v;
      }
      case 'consentHealth':
        await logConsent(this.db, uid, 'HEALTH', v === true || v === 'YES', 'onboarding');
        await hp({ consentAt: v === true || v === 'YES' ? new Date() : null });
        return v === true || v === 'YES';
      case 'children': {
        if (!Array.isArray(v)) throw new BadRequestException('Children is a list');
        const old: string[] = Array.isArray(before) ? before.map((c: any) => c?.id).filter(Boolean) : [];
        const keep: any[] = [];
        for (const c of v.slice(0, 12)) {
          const name = String(c?.name ?? '').trim().slice(0, 40) || (c?.sex === 'FEMALE' ? 'মেয়ে' : 'ছেলে');
          const birthDate = typeof c?.birthDate === 'string' && /^\d{4}-\d\d-\d\d$/.test(c.birthDate) ? c.birthDate : null;
          const birthYear = birthDate ? Number(birthDate.slice(0, 4)) : new Date().getFullYear() - Math.max(0, Math.min(30, Number(c?.age ?? 0)));
          const data = { name, birthYear, birthDate: birthDate ? new Date(birthDate) : null, sex: c?.sex === 'FEMALE' ? 'FEMALE' : 'MALE' };
          const id = old.includes(c?.id) ? c.id : null;
          const row = id ? await this.db.childProfile.update({ where: { id }, data }) : await this.db.childProfile.create({ data: { parentUserId: uid, ...data } });
          keep.push({ id: row.id, name, sex: data.sex, birthDate, age: c?.age ?? null, school: !!c?.school, device: !!c?.device });
        }
        const gone = old.filter((id) => !keep.some((k) => k.id === id));
        if (gone.length) await this.db.childProfile.deleteMany({ where: { id: { in: gone }, parentUserId: uid } });
        await setS({ hasChildren: keep.length > 0, childrenDevices: keep.filter((k) => k.device).length });
        return keep;
      }
      case 'parentsWhere':
        await setS({ parentsWhere: v, parentsAway: ['OTHER_CITY', 'ABROAD'].includes(String(v)) });
        return v;
      case 'body': {
        const n = (x: unknown, lo: number, hi: number) => { const y = Number(x); return Number.isFinite(y) && y >= lo && y <= hi ? y : null; };
        const data = { heightCm: n(v?.heightCm, 50, 250) != null ? Math.round(n(v?.heightCm, 50, 250)!) : null, weightKg: n(v?.weightKg, 20, 300), waistCm: n(v?.waistCm, 40, 200), ...(v?.activity ? { activity: String(v.activity) } : {}) };
        await hp(data);
        return { ...data, activity: v?.activity ?? null };
      }
      case 'eyes':
        await hp({ eyes: v ?? null });
        if (v?.glasses) await setS({ glasses: true });
        return v;
      case 'conditions': {
        const list = (Array.isArray(v) ? v : []).slice(0, 30).map((c: any) => (typeof c === 'string' ? { code: c } : c)).filter((c: any) => c?.code);
        await hp({ conditions: list.map((c: any) => String(c.code).toUpperCase()) });
        return list;
      }
      case 'pregnancy':
        await hp({ pregnancy: v === 'NONE' ? null : String(v) });
        return v;
      case 'medicines': {
        const old: { id: string; reminderId?: string }[] = Array.isArray(before) ? before.filter((m: any) => m?.id) : [];
        const out: any[] = [];
        for (const m of (Array.isArray(v) ? v : []).slice(0, 20)) {
          const name = String(m?.name ?? '').trim().slice(0, 80);
          if (!name) continue;
          const times = [...new Set((Array.isArray(m?.times) ? m.times : []).map(String).filter((t: string) => TIME_RE.test(t)))].sort().slice(0, 6) as string[];
          const prev = old.find((o) => o.id === m?.id);
          const stock = prev
            ? await this.db.medicineStock.update({ where: { id: prev.id }, data: { nameEnc: enc(name)!, perDay: times.length || 1 } })
            : await this.db.medicineStock.create({ data: { userId: uid, nameEnc: enc(name)!, perDay: times.length || 1, warnDays: 0 } }); // pills not counted yet: no refill warning
          let reminderId = stock.reminderId;
          if (times.length) {
            if (reminderId) await this.db.reminder.update({ where: { id: reminderId }, data: { times, title: name, active: true } });
            else reminderId = (await this.db.reminder.create({ data: { userId: uid, area: 'HEALTH', kind: 'MEDICINE', title: name, times, refId: stock.id } })).id;
            if (reminderId !== stock.reminderId) await this.db.medicineStock.update({ where: { id: stock.id }, data: { reminderId } });
          }
          out.push({ id: stock.id, name, dose: String(m?.dose ?? '').slice(0, 40), times, food: m?.food ?? null, days: m?.days ?? null });
        }
        for (const o of old.filter((o) => !out.some((x) => x.id === o.id))) await this.db.medicineStock.updateMany({ where: { id: o.id, userId: uid }, data: { active: false } });
        return out;
      }
      case 'habits':
        await hp({ smoking: Array.isArray(v) && v.includes('SMOKING') });
        return v;
      default:
        // Everything else (family status, household, work details, meals, phone, day story) is kept as an answer and
        // copied into Profile.settings under its key so screens and rules can read it.
        await setS({ [key]: v });
        return v;
    }
  }

  /** B.2 screen 18: the AI pulls times out of "your day in your words"; the person confirms them. */
  @Feature('core.onboarding') @Post('story') async story(@Uid() uid: string, @Body() b: { text?: string }) {
    const text = String(b?.text ?? '').trim().slice(0, 2000);
    if (!text) throw new BadRequestException('Write a few lines about your day');
    await this.db.onboardingAnswer.upsert({ where: { userId_key: { userId: uid, key: 'dayStory' } }, create: { userId: uid, key: 'dayStory', value: text }, update: { value: text, skipped: false } });
    const keys = ['wakeTime', 'breakfastTime', 'workStart', 'lunchTime', 'workEnd', 'dinnerTime', 'sleepTime'];
    const out = await this.ai.ask<Record<string, string | null>>({
      system: 'You read a short description of a person\'s day (Bangla or English) and return the clock times it states, in 24-hour HH:MM. Use null for anything not stated. Never guess.',
      text, maxTokens: 300,
      schema: { type: 'object', properties: Object.fromEntries(keys.map((k) => [k, { type: ['string', 'null'] }])), required: keys, additionalProperties: false },
    });
    const times = Object.fromEntries(keys.map((k) => [k, out && TIME_RE.test(String(out[k] ?? '')) ? out[k] : null]));
    return { ai: !!out, times };
  }

  private async input(uid: string): Promise<LifeInput> {
    const { a, prof, hp } = await this.vars(uid);
    const s = (prof?.settings ?? {}) as Record<string, any>;
    const meds = Array.isArray(a.medicines) ? a.medicines : [];
    return {
      age: a.age, sex: a.sex, heightCm: hp?.heightCm ?? null, weightKg: hp?.weightKg ?? null, waistCm: hp?.waistCm ?? null,
      conditions: hp?.conditions ?? [], pregnancy: hp?.pregnancy ?? null, profession: prof?.professionCode ?? null, religion: prof?.religionCode ?? null,
      goals: Array.isArray(prof?.goals) ? (prof!.goals as string[]) : [], glasses: !!(hp?.eyes as any)?.glasses || !!s.glasses,
      screenWork: ['OFFICE', 'FREELANCER', 'STUDENT', 'TEACHER'].includes(prof?.professionCode ?? '') || Number(a.screenHours ?? 0) >= 6,
      smoking: !!hp?.smoking, wakeTime: prof?.wakeTime ?? null, sleepTime: prof?.sleepTime ?? null,
      children: Array.isArray(a.children) ? a.children.length : s.hasChildren ? 1 : 0, parentsAway: !!s.parentsAway,
      medicines: meds.map((m: any) => ({ name: String(m.name ?? ''), times: Array.isArray(m.times) ? m.times : [] })), edFlag: !!hp?.edFlag,
    };
  }

  /** B.3: rules, the plan they ask for, and the AI explanation that may only restate them. */
  @Feature('core.onboarding') @Post('analysis') async analysis(@Uid() uid: string) {
    const x = await this.input(uid);
    const cfg = await this.db.appConfig.findUnique({ where: { key: 'lifeplan.bmi' } });
    const rules = analyse(x, { ...BMI_CUTS, ...((cfg?.value as object) ?? {}) });
    const hash = createHash('sha256').update(JSON.stringify(x)).digest('hex').slice(0, 24);
    const last = await this.db.lifeAnalysis.findFirst({ where: { userId: uid }, orderBy: { createdAt: 'desc' } });
    const summary = last?.inputsHash === hash ? (last.summary as any) : await this.explain(uid, x, rules);
    const plan = await this.planFor(uid, rules);
    const row = last?.inputsHash === hash
      ? await this.db.lifeAnalysis.update({ where: { id: last.id }, data: { rules: rules as any, plan: plan as any } })
      : await this.db.lifeAnalysis.create({ data: { userId: uid, inputsHash: hash, rules: rules as any, summary, plan: plan as any, version: (last?.version ?? 0) + 1 } });
    return this.view(row, x);
  }

  private view(row: { id: string; rules: unknown; summary: unknown; plan: unknown; version: number; approvedAt: Date | null }, x: LifeInput) {
    const rules = row.rules as RuleOut[];
    const teen = x.age != null && x.age < 18;
    return {
      id: row.id, version: row.version, approved: !!row.approvedAt,
      bmi: teen || x.edFlag ? null : bmiOf(x.heightCm, x.weightKg),
      focus: topThree(rules), rules, summary: row.summary, plan: row.plan,
      doctor: rules.some((r) => r.doctor),
    };
  }

  /** The companion's words. Only lines that cite a rule id survive (B.5); without AI the rule texts are used. */
  private async explain(uid: string, x: LifeInput, rules: RuleOut[]) {
    const user = await this.db.user.findUnique({ where: { id: uid }, select: { name: true, locale: true } });
    const lang = user?.locale === 'en' ? 'en' : 'bn';
    const facts = rules.map((r) => ({ id: r.id, kind: r.kind, text: r.text[lang], doctor: !!r.doctor }));
    const out = await this.ai.ask<{ lines: { rule: string; text: string }[] }>({
      system: `You are DayScore's warm companion. Write 3 to 6 short lines in ${lang === 'bn' ? 'simple Bangla' : 'simple English'} that explain the person's new routine. Every line must restate exactly one of the given facts and give its id in "rule". Do not add any medical claim, number or advice that is not in the facts. Where a fact has doctor=true, say gently to talk to a doctor. No diagnosis.`,
      text: JSON.stringify({ name: user?.name ?? '', facts }), maxTokens: 900,
      schema: { type: 'object', properties: { lines: { type: 'array', items: { type: 'object', properties: { rule: { type: 'string' }, text: { type: 'string' } }, required: ['rule', 'text'], additionalProperties: false } } }, required: ['lines'], additionalProperties: false },
    });
    const kept = out ? keepBacked(out.lines, rules) : [];
    const lines = kept.length ? kept : topThree(rules).map((r) => ({ rule: r.id, text: r.text[lang] }));
    return { ai: kept.length > 0, lang, lines };
  }

  /** The routine the rules ask for, as catalog items with their times (prayers at real times), before anything is added. */
  private async planFor(uid: string, rules: RuleOut[]) {
    const pc = new PlanController(this.db, this.days, this.features);
    const cat = await pc.catalog(uid);
    const items = cat.areas.flatMap((g) => g.items) as any[];
    const why = new Map<string, string>();
    for (const r of rules) for (const id of r.plan) if (!why.has(id)) why.set(id, r.id);
    // The person's own medicine times (B.5: "her medicine times") and each school child's school run.
    if (rules.some((r) => r.id.startsWith('med.'))) for (const i of items) if (i.id.startsWith('med:')) why.set(i.id, 'med.0');
    const kids = ((await this.db.onboardingAnswer.findUnique({ where: { userId_key: { userId: uid, key: 'children' } } }))?.value ?? []) as any[];
    if (Array.isArray(kids)) for (const k of kids) if (k?.school && k?.id) why.set(`kid-school:${k.id}`, 'family.kids');
    const rows = [...why.keys()].map((id) => items.find((i) => i.id === id)).filter(Boolean).map((i) => ({
      id: i.id, title: i.title as L, icon: i.icon, area: i.area, time: i.time ?? null, link: i.link ?? null, why: why.get(i.id) ?? null,
    }));
    return rows.sort((p, q) => String(p.time ?? '99').localeCompare(String(q.time ?? '99')));
  }

  /** B.2 screen 21: the person approves (optionally without some blocks); tasks are created and onboarding ends. */
  @Feature('core.onboarding') @Post('approve') async approve(@Uid() uid: string, @Body() b: { id?: string; skip?: string[] }) {
    const row = b?.id ? await this.db.lifeAnalysis.findFirst({ where: { id: b.id, userId: uid } }) : await this.db.lifeAnalysis.findFirst({ where: { userId: uid }, orderBy: { createdAt: 'desc' } });
    if (!row) throw new NotFoundException('Run the analysis first');
    const skip = new Set(Array.isArray(b?.skip) ? b.skip : []);
    const pc = new PlanController(this.db, this.days, this.features);
    let added = 0;
    for (const p of (row.plan as { id: string }[]) ?? []) {
      if (skip.has(p.id)) continue;
      try { const r = await pc.add(uid, { id: p.id }); if (!(r as any).already) added++; } catch { /* item no longer available */ }
    }
    await this.db.lifeAnalysis.update({ where: { id: row.id }, data: { approvedAt: new Date() } });
    await this.db.profile.update({ where: { userId: uid }, data: { onboardingDone: true } });
    return { ok: true, added };
  }

  /** The latest analysis (Profile can show it; re-analysis runs from POST analysis). */
  @Feature('core.onboarding') @Get('analysis') async latest(@Uid() uid: string) {
    const row = await this.db.lifeAnalysis.findFirst({ where: { userId: uid }, orderBy: { createdAt: 'desc' } });
    return row ? this.view(row, await this.input(uid)) : null;
  }
}

/** Part B.1: every question, option and branch is editable in admin and shows in the app without a release. */
@FeatureExempt('admin')
@Roles(...ADMIN_ROLES)
@Controller('admin/onboarding')
export class OnboardingAdminController {
  constructor(private db: Db) {}
  @Get('questions') list() {
    return this.db.onboardingQuestion.findMany({ orderBy: [{ order: 'asc' }] });
  }
  @Put('questions/:key') async save(@Param('key') key: string, @Body() b: Partial<Q> & { active?: boolean }) {
    if (!/^[a-zA-Z][\w]{1,40}$/.test(key)) throw new BadRequestException('Key: letters, numbers and _');
    const err = ruleError(b?.showIf ?? null);
    if (err) throw new BadRequestException(`Show-if rule: ${err}`);
    const data: Record<string, unknown> = {};
    for (const k of ['chapter', 'order', 'type', 'text', 'line', 'help', 'options', 'showIf', 'required', 'active'] as const) if ((b as any)?.[k] !== undefined) data[k] = (b as any)[k];
    const have = await this.db.onboardingQuestion.findUnique({ where: { key } });
    if (!have && (!data.chapter || data.order === undefined || !data.type || !data.text)) throw new BadRequestException('New question needs chapter, order, type and text');
    return have ? this.db.onboardingQuestion.update({ where: { key }, data }) : this.db.onboardingQuestion.create({ data: { key, ...(data as any) } });
  }
  @Delete('questions/:key') async remove(@Param('key') key: string) {
    await this.db.onboardingQuestion.update({ where: { key }, data: { active: false } });
    return { ok: true };
  }
}

/**
 * M52 (Master Part I, milestone 52): a simulated month for five personas, run from the QA center. Each run rebuilds
 * five test accounts, fills 30 days of history and checks that every persona gets the modules, rules and content
 * meant for them, and none of the others'. Test accounts only (…@test.dayscore.app).
 */
import { Controller, Get, Post } from '@nestjs/common';
import * as argon2 from 'argon2';
import { ADMIN_ROLES, AuthUser, Me, Roles, addDays, toDate } from './common';
import { timeOfDay } from './anchors';
import { DayService } from './days';
import { enc } from './sealed';
import { Db } from './db';
import { avoidList, expandConditions } from './diet-chart';
import { whoOf } from './eligibility';
import { FeatureExempt, Features } from './features';
import { quietRoutes } from './needs';
import { PregnancyService } from './api-pregnancy';
import { antenatalPlan, dueFromLmp } from './pregnancy';
import { situationOf, storyOfDay, wisdomOfDay } from './stories';

type Persona = {
  slug: string; name: string; label: string; sex: 'MALE' | 'FEMALE'; dob: string; religion: string; conditions: string[]; children: boolean; pattern: number;
  tasks: [string, string, string, string][]; // en, bn, category, time
  pregnantWeeks?: number; medicines?: string[];
};
const BASE: [string, string, string, string][] = [['Drink water', 'পানি পান', 'FOOD', '08:00'], ['Sleep on time', 'সময়মতো ঘুম', 'SLEEP', '23:00']];
export const PERSONAS: Persona[] = [
  { slug: 'office', name: 'Kamal Test', label: 'Office worker with high blood pressure', sex: 'MALE', dob: '1988-03-10', religion: 'ISLAM', conditions: ['HYPERTENSION'], children: false, pattern: 0.7, medicines: ['Amlodipine 5 mg'],
    tasks: [...BASE, ['Walk 30 minutes', '৩০ মিনিট হাঁটা', 'FITNESS', '18:30'], ['Check blood pressure', 'প্রেসার মাপা', 'CUSTOM', '07:30'], ['Plan tomorrow\'s work', 'কালকের কাজ ঠিক করা', 'WORK', '17:00']] },
  { slug: 'homemaker', name: 'Shirin Test', label: 'Homemaker with two children', sex: 'FEMALE', dob: '1992-07-21', religion: 'ISLAM', conditions: [], children: true, pattern: 0.8,
    tasks: [...BASE, ['School run', 'বাচ্চাকে স্কুলে দেওয়া', 'FAMILY', '07:15'], ['Plan the meals', 'রান্নার পরিকল্পনা', 'FAMILY', '10:00'], ['20 minutes for yourself', 'নিজের জন্য ২০ মিনিট', 'CUSTOM', '15:00']] },
  { slug: 'pregnant', name: 'Mitu Test', label: 'Pregnant woman', sex: 'FEMALE', dob: '1999-01-15', religion: 'HINDUISM', conditions: [], children: false, pattern: 0.75, pregnantWeeks: 24,
    tasks: [...BASE, ['Iron and folic acid tablet', 'আয়রন-ফলিক এসিড ট্যাবলেট', 'CUSTOM', '21:00']] },
  { slug: 'student', name: 'Rifat Test', label: 'Student', sex: 'MALE', dob: '2006-11-02', religion: 'ISLAM', conditions: [], children: false, pattern: 0.6,
    tasks: [...BASE, ['Study 45 minutes', '৪৫ মিনিট পড়া', 'STUDY', '19:00'], ['Revise notes', 'নোট রিভিশন', 'STUDY', '21:00'], ['Play or exercise', 'খেলা বা ব্যায়াম', 'FITNESS', '17:00']] },
  { slug: 'retired', name: 'Rahim Test', label: 'Retired person with diabetes', sex: 'MALE', dob: '1958-05-30', religion: 'ISLAM', conditions: ['DIABETES_T2'], children: false, pattern: 0.85, medicines: ['Metformin 500 mg'],
    tasks: [...BASE, ['Morning walk', 'সকালের হাঁটা', 'FITNESS', '06:30'], ['Check blood sugar', 'সুগার মাপা', 'CUSTOM', '07:00'], ['Call a friend or family', 'বন্ধু বা পরিবারকে ফোন', 'FAMILY', '16:00']] },
];
const DOMAIN = '@test.dayscore.app';
type Check = { name: string; ok: boolean; got?: unknown };

@FeatureExempt('admin or system')
@Roles(...ADMIN_ROLES, 'QA_TESTER')
@Controller('admin/qa/personas')
export class PersonasController {
  constructor(private db: Db, private days: DayService, private features: Features, private preg: PregnancyService) {}

  @Get() async last() {
    return { personas: PERSONAS.map((p) => ({ slug: p.slug, name: p.name, label: p.label, email: `persona-${p.slug}${DOMAIN}` })), last: await this.db.qaRun.findFirst({ where: { kind: 'PERSONAS' }, orderBy: { at: 'desc' } }) };
  }

  private async setup(p: Persona, pass: string) {
    const email = `persona-${p.slug}${DOMAIN}`;
    const u = await this.db.user.upsert({ where: { email }, create: { email, name: p.name, passwordHash: pass, role: 'QA_TESTER', locale: 'bn', emailVerifiedAt: new Date() } as any, update: { qaDayOffset: 0, emailVerifiedAt: new Date(), passwordHash: pass, recoveryUntil: null } });
    const settings = { gender: p.sex, dob: p.dob, hasChildren: p.children };
    await this.db.profile.upsert({ where: { userId: u.id }, create: { userId: u.id, religionCode: p.religion, onboardingDone: true, settings }, update: { religionCode: p.religion, onboardingDone: true, settings } });
    const hp = { sex: p.sex, conditions: p.conditions, pregnancy: p.pregnantWeeks ? 'PREGNANT' : 'NO', heightCm: p.sex === 'MALE' ? 168 : 156, weightKg: p.sex === 'MALE' ? 72 : 58, sick: false };
    await this.db.healthProfile.upsert({ where: { userId: u.id }, create: { userId: u.id, ...hp }, update: hp });
    // Fresh month: this account's own plan, logs and pregnancy rows are rebuilt.
    for (const m of ['taskLog', 'daySummary', 'userTask', 'pregnancyLog', 'antenatalVisit', 'storyRead', 'medicineStock'] as const) await (this.db as any)[m].deleteMany({ where: { userId: u.id } }).catch(() => undefined);
    await this.db.pregnancyProfile.deleteMany({ where: { userId: u.id } });
    const { today } = await this.days.ctx(u.id);
    const start = toDate(addDays(today, -35));
    for (const [en, bn, category, time] of p.tasks) await this.db.userTask.create({ data: { userId: u.id, title: { en, bn }, category: category as any, time, timeOfDay: timeOfDay(time), weight: 6, icon: 'check', startDate: start } as any });
    for (const name of p.medicines ?? []) await this.db.medicineStock.create({ data: { userId: u.id, nameEnc: enc(name)!, active: true } as any });
    if (p.pregnantWeeks) {
      const lmp = addDays(today, -p.pregnantWeeks * 7);
      await this.db.pregnancyProfile.create({ data: { userId: u.id, status: 'PREGNANT', lmp: toDate(lmp), dueDate: toDate(dueFromLmp(lmp)), dueSource: 'LMP', startWeightKg: 55, tdHad: 0, tdFirst: toDate(addDays(lmp, 112)) } as any });
      for (const v of antenatalPlan(lmp)) await this.db.antenatalVisit.create({ data: { userId: u.id, key: v.key, kind: v.kind, n: v.n, date: toDate(v.date) } });
      await this.preg.syncPlan(u.id);
    }
    this.features.forget(u.id);
    return { uid: u.id, today, email };
  }

  /** Fills 30 days: each pending item is ticked with the persona's own steadiness; the same run always gives the same month. */
  private async month(uid: string, today: string, steadiness: number, seed: number) {
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    let days = 0, withPlan = 0, sum = 0;
    for (let i = 30; i >= 1; i--) {
      const date = addDays(today, -i);
      const tasks = await this.days.tasks(uid, date);
      for (const t of tasks) if (t.status === 'PENDING' && rnd() < steadiness) await this.days.log(uid, t.id, date, 'DONE');
      const s = await this.days.recompute(uid, date);
      days++; if (s.total > 0) withPlan++; sum += s.score;
    }
    return { days, withPlan, avgScore: Math.round(sum / days) };
  }

  @Post('run') async run(@Me() me: AuthUser) {
    const pass = await argon2.hash(process.env.QA_PASSWORD ?? 'QaTest12345');
    const stories = await this.db.faithStory.findMany({ where: { status: 'PUBLISHED' } }), cards = await this.db.wisdomCard.findMany({ where: { status: 'PUBLISHED' } });
    const out: { slug: string; label: string; email: string; month: { days: number; withPlan: number; avgScore: number }; checks: Check[]; ok: boolean }[] = [];
    for (const [i, p] of PERSONAS.entries()) {
      const { uid, today, email } = await this.setup(p, pass);
      const month = await this.month(uid, today, p.pattern, 7919 * (i + 3));
      const [map, who, meds, state] = await Promise.all([this.features.resolve(uid), whoOf(this.db, uid), this.db.medicineStock.count({ where: { userId: uid, active: true } }), this.preg.state(uid) as Promise<any>]);
      const on = (k: string) => (map[k] ?? 'ON') === 'ON';
      const quiet = quietRoutes({ medicines: meds, trips: 0, children: !!who.hasChildren, hasFaith: true, female: p.sex === 'FEMALE', age: new Date().getUTCFullYear() - Number(p.dob.slice(0, 4)), pregnancyOn: !!p.pregnantWeeks, pregnancyMember: false, family: false });
      const person = { sex: p.sex, age: null, heightCm: null, weightKg: null, activity: 'LIGHT', goal: 'WELLNESS', conditions: expandConditions(p.conditions), pregnant: !!p.pregnantWeeks, allergies: [], religion: p.religion, edFlag: false };
      const avoid = avoidList(person as any).map((s: any) => s.code);
      const todayTasks = await this.days.tasks(uid, today);
      const checks: Check[] = [
        { name: 'A plan on all 30 days', ok: month.withPlan === 30, got: month.withPlan },
        { name: 'Average score fits the steadiness', ok: month.avgScore >= p.pattern * 100 - 25 && month.avgScore <= 100, got: month.avgScore },
        { name: 'Pregnancy module only for the pregnant woman', ok: on('pregnancy') === !!p.pregnantWeeks, got: map['pregnancy'] },
        { name: 'Cycle tracking only for women', ok: on('health.cycle') === (p.sex === 'FEMALE'), got: map['health.cycle'] },
        { name: 'Children\'s module only for parents', ok: on('kids.growth') === p.children, got: map['kids.growth'] },
        { name: 'Medicines in the menu only with medicines', ok: quiet.includes('/health/medicines') === !(p.medicines?.length), got: quiet },
        { name: 'Trips stay under More until a trip exists', ok: quiet.includes('/trips') },
        { name: 'A story for today from the right set', ok: !!storyOfDay(stories, p.religion, [], today) && stories.every((s) => s.religionCode === 'ALL' || s.religionCode === p.religion || storyOfDay(stories, p.religion, [], today)!.id !== s.id) },
        { name: 'A wisdom card for the situation', ok: !!wisdomOfDay(cards, p.religion, situationOf({ pregnant: !!p.pregnantWeeks }), today), got: situationOf({ pregnant: !!p.pregnantWeeks }) },
      ];
      if (p.conditions.includes('HYPERTENSION')) checks.push({ name: 'High blood pressure: the salt rule applies', ok: avoid.includes('SALT'), got: avoid });
      if (p.conditions.includes('DIABETES_T2')) checks.push({ name: 'Diabetes: the sugar rule applies', ok: avoid.includes('DIABETES_T2'), got: avoid });
      if (!p.conditions.length) checks.push({ name: 'No condition: no condition rule is applied', ok: !avoid.includes('SALT') && !avoid.includes('DIABETES_T2'), got: avoid });
      if (p.pregnantWeeks) checks.push(
        { name: `Pregnancy week is ${p.pregnantWeeks}`, ok: state.stage?.week === p.pregnantWeeks, got: state.stage?.week },
        { name: 'Check-up dates are set', ok: (state.visits ?? []).length >= 8, got: (state.visits ?? []).length },
        { name: 'Exercise for pregnancy is in the day list', ok: todayTasks.some((t: any) => String(t.catalogId ?? '').startsWith('preg:') || /walk|হাঁটা/i.test(JSON.stringify(t.title))) },
        { name: 'Danger signs are ready with 999', ok: (state.danger ?? []).length >= 8 && state.emergency === '999', got: (state.danger ?? []).length },
      );
      else checks.push({ name: 'No pregnancy items in the day list', ok: !todayTasks.some((t: any) => String(t.catalogId ?? '').startsWith('preg:')) });
      out.push({ slug: p.slug, label: p.label, email, month, checks, ok: checks.every((c) => c.ok) });
    }
    const ok = out.every((o) => o.ok);
    const run = await this.db.qaRun.create({ data: { kind: 'PERSONAS', byId: me.id, input: { days: 30 }, timeline: out as any, ok, reqIds: ['M52'] } });
    return { runId: run.id, ok, password: process.env.QA_PASSWORD ? '(QA_PASSWORD)' : 'QaTest12345', personas: out };
  }
}

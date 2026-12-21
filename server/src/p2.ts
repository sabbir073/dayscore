/** Shared Phase 2 helpers: safety checks, coach copy, badges and the user's day context. */
import { Injectable } from '@nestjs/common';
import { L, addDays, ageOf, toDate } from './common';
import { Person, ageFromBand, expandConditions } from './diet-chart';
import { DayService } from './days';
import { Db } from './db';

export const fill = (t: L | undefined, vars: Record<string, string | number>): L => {
  const f = (s: string) => s.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ''));
  return t ? { en: f(t.en), bn: f(t.bn) } : { en: '', bn: '' };
};
/** Conditions that also cover related contraindication codes. */
const EXPAND: Record<string, string[]> = { HEART_FAILURE: ['HEART_DISEASE'], DIABETES_T1: ['DIABETES_T2'], PREDIABETES: [] };
export type Safety = { level: 'GREEN' | 'AMBER' | 'RED'; reasons: string[] };

@Injectable()
export class P2 {
  constructor(private db: Db, private days: DayService) {}

  /** The user's health conditions, including pregnancy and the sick flag, as a set of codes. */
  async conditions(uid: string) {
    const hp = await this.db.healthProfile.findUnique({ where: { userId: uid } });
    // M48: onboarding codes (DIABETES, HEART, KIDNEY...) also count as their Part F.1 rule-set codes.
    const set = expandConditions(hp?.conditions ?? []);
    if (hp?.pregnancy && !['NO', 'NONE', 'TRYING', 'POSTPARTUM', 'BREASTFEEDING'].includes(hp.pregnancy)) set.add('PREGNANCY');
    for (const c of [...set]) for (const x of EXPAND[c] ?? []) set.add(x);
    return { hp, set };
  }

  /** M48: everything the diet chart and the food check need to know about the person, never asked twice. */
  async person(uid: string): Promise<Person> {
    const [{ hp, set }, prof] = await Promise.all([this.conditions(uid), this.db.profile.findUnique({ where: { userId: uid }, select: { religionCode: true, settings: true } })]);
    const dob = (prof?.settings as Record<string, unknown> | null)?.dob;
    const sex = hp?.sex ?? (prof?.settings as Record<string, unknown> | null)?.gender;
    const age = (typeof dob === 'string' ? ageOf(dob) : null) ?? ageFromBand(hp?.ageBand);
    const bmi = hp?.weightKg && hp?.heightCm ? hp.weightKg / (hp.heightCm / 100) ** 2 : null;
    if (bmi != null && bmi >= 27.5) set.add('OBESITY');
    if (bmi != null && bmi < 18.5) set.add('UNDERWEIGHT');
    const preg = hp?.pregnancy ?? null;
    return {
      sex: sex === 'FEMALE' || sex === 'MALE' ? sex : null, age, heightCm: hp?.heightCm ?? null, weightKg: hp?.weightKg ?? null,
      activity: hp?.activity ?? 'LIGHT', goal: hp?.goal ?? 'WELLNESS', conditions: set, pregnant: !!preg && !['NO', 'NONE', 'TRYING', 'BREASTFEEDING', 'RECENT', 'POSTPARTUM'].includes(preg),
      breastfeeding: ['BREASTFEEDING', 'RECENT', 'POSTPARTUM'].includes(preg ?? ''), allergies: hp?.allergies ?? [], religion: prof?.religionCode ?? null, edFlag: !!hp?.edFlag, doctorAllows: hp?.doctorAllows ?? [],
    };
  }

  /** RED blocks a routine (show the safe swap); AMBER shows a caution. Contraindications come from the routine and every item in it. */
  async routineSafety(uid: string, routine: { contraindications: string[]; steps?: { itemSlug: string }[]; type?: string }): Promise<Safety> {
    const { hp, set } = await this.conditions(uid);
    const items = routine.steps?.length ? await this.db.activityItem.findMany({ where: { slug: { in: routine.steps.map((s) => s.itemSlug) } }, select: { contraindications: true } }) : [];
    const all = new Set([...routine.contraindications, ...items.flatMap((i) => i.contraindications)]);
    const hits = [...all].filter((c) => set.has(c));
    if (hp?.sick && routine.type === 'EXERCISE') hits.push('SICK');
    if (hits.length) return { level: hits.some((h) => ['HEART_DISEASE', 'PREGNANCY', 'STROKE_HISTORY', 'POST_SURGERY', 'SICK'].includes(h)) ? 'RED' : 'AMBER', reasons: hits };
    return { level: 'GREEN', reasons: [] };
  }

  async coach(uid: string, moment: string, vars: Record<string, string | number> = {}) {
    const u = await this.db.user.findUnique({ where: { id: uid }, select: { coachStyle: true, name: true } });
    const tone = (await this.days.softToday(uid)) ? 'GENTLE' : u?.coachStyle ?? 'GENTLE';
    const rows = await this.db.messageTemplate.findMany({ where: { moment, tone, isActive: true } });
    const row = rows[Math.floor(Math.random() * rows.length)];
    return row ? fill(row.body as L, { name: u?.name?.split(' ')[0] ?? '', ...vars }) : null;
  }

  async award(uid: string, codes: string[]) {
    if (!codes.length) return [];
    const have = new Set((await this.db.userAchievement.findMany({ where: { userId: uid, code: { in: codes } } })).map((a) => a.code));
    const fresh = codes.filter((c) => !have.has(c));
    if (fresh.length) await this.db.userAchievement.createMany({ data: fresh.map((code) => ({ userId: uid, code })), skipDuplicates: true });
    return fresh;
  }

  async today(uid: string) { return (await this.days.ctx(uid)).today; }

  /** Daily score of a set of users over a window, from day summaries. */
  async scores(userIds: string[], from: string, to: string) {
    const rows = await this.db.daySummary.findMany({ where: { userId: { in: userIds }, date: { gte: toDate(from), lte: toDate(to) } } });
    return rows;
  }

  async friendIds(uid: string) {
    const rows = await this.db.friendship.findMany({ where: { userId: uid, status: 'ACCEPTED' }, select: { friendId: true } });
    return rows.map((r) => r.friendId);
  }

  windowFrom(today: string, window: string) { return window === 'MONTH' ? addDays(today, -29) : addDays(today, -6); }
}

import { BadRequestException, Body, Controller, Delete, Get, NotFoundException, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { L, Public, Uid, addDays, dstr, need, pick, toDate } from './common';
import { Feature } from './features';
import { Db } from './db';
import { P2 } from './p2';

/** Medicines and diet restrictions are encrypted at rest (AES-256-GCM). */
const KEY = createHash('sha256').update(process.env.HEALTH_KEY ?? process.env.JWT_SECRET ?? 'dev-only-health-key').digest();
const enc = (s?: string | null) => {
  if (!s) return null;
  const iv = randomBytes(12); const c = createCipheriv('aes-256-gcm', KEY, iv);
  const out = Buffer.concat([c.update(s, 'utf8'), c.final()]);
  return [iv, c.getAuthTag(), out].map((b) => b.toString('base64')).join('.');
};
const dec = (s?: string | null) => {
  if (!s) return '';
  try { const [iv, tag, body] = s.split('.').map((x) => Buffer.from(x, 'base64')); const d = createDecipheriv('aes-256-gcm', KEY, iv); d.setAuthTag(tag); return Buffer.concat([d.update(body), d.final()]).toString('utf8'); } catch { return ''; }
};
const AGE: Record<string, number> = { UNDER_18: 15, '18_29': 24, '30_44': 37, '45_59': 52, '60_PLUS': 67 };
const ACT: Record<string, number> = { SEDENTARY: 1.2, LIGHT: 1.375, MODERATE: 1.55, ACTIVE: 1.725 };
const LEVEL = ['GREEN', 'AMBER', 'RED'];
type Tag = { condition: string; verdict: 'GOOD' | 'LIMIT' | 'AVOID'; reason: L };

@Controller()
export class HealthController2 {
  constructor(private db: Db, private p2: P2) {}

  // ---- Health profile (Part 18.1-18.2) -------------------------------------------------------------------------------------
  @Feature('health.profile') @Get('health/profile') async profile(@Uid() uid: string) {
    const hp = await this.db.healthProfile.findUnique({ where: { userId: uid } });
    const cfg = await this.db.appConfig.findUnique({ where: { key: 'conditions' } });
    const { medicinesEnc, restrictionsEnc, ...rest } = hp ?? ({} as any);
    return { profile: hp ? { ...rest, medicines: dec(medicinesEnc), restrictions: dec(restrictionsEnc) } : null, conditions: cfg?.value ?? [] };
  }

  @Feature('health.profile') @Put('health/profile') async save(@Uid() uid: string, @Body() b: Record<string, any>) {
    if (!b.consent && !(await this.db.healthProfile.findUnique({ where: { userId: uid } }))?.consentAt) throw new BadRequestException('Please agree to store health details first');
    const d: any = pick(b, ['ageBand', 'sex', 'heightCm', 'weightKg', 'pregnancy', 'conditions', 'allergies', 'smoking', 'canFast', 'activity', 'goal', 'edFlag']);
    if (b.medicines !== undefined) d.medicinesEnc = enc(String(b.medicines).slice(0, 1000));
    if (b.restrictions !== undefined) d.restrictionsEnc = enc(String(b.restrictions).slice(0, 1000));
    if (b.consent) d.consentAt = new Date();
    if (d.weightKg && (d.weightKg < 20 || d.weightKg > 300)) throw new BadRequestException('Check the weight');
    await this.db.healthProfile.upsert({ where: { userId: uid }, create: { userId: uid, ...d }, update: d });
    if (d.weightKg) await this.db.vitalLog.create({ data: { userId: uid, date: toDate(await this.p2.today(uid)), kind: 'WEIGHT', value: Number(d.weightKg) } });
    return this.profile(uid);
  }

  @Feature('health.profile') @Delete('health/profile') async wipe(@Uid() uid: string) {
    await this.db.healthProfile.deleteMany({ where: { userId: uid } });
    await this.db.vitalLog.deleteMany({ where: { userId: uid } });
    await this.db.planDecision.deleteMany({ where: { userId: uid } });
    return { ok: true };
  }

  /** Feeling unwell: the day turns gentle (no exercise prompts) until it is switched off. */
  @Feature('health.sickMode') @Post('health/sick') async sick(@Uid() uid: string, @Body() b: { sick: boolean }) {
    const data = { sick: !!b.sick, sickSince: b.sick ? new Date() : null };
    await this.db.healthProfile.upsert({ where: { userId: uid }, create: { userId: uid, ...data }, update: data });
    return { ok: true, ...data };
  }

  /** Today's safe-personalisation summary from the condition rules. Rules not yet reviewed say so. */
  @Feature('health.conditionRules') @Get('health/plan') async plan(@Uid() uid: string) {
    const today = await this.p2.today(uid);
    const { hp, set } = await this.p2.conditions(uid);
    const rules = await this.db.conditionRule.findMany({ where: { condition: { in: [...set] } } });
    let level = rules.reduce((m, r) => Math.max(m, LEVEL.indexOf(r.safetyLevel)), 0);
    if (hp?.sick) level = Math.max(level, 1);
    const glasses = rules.some((r) => (r.hydration as any).glasses === 0) ? null : Math.max(8, ...rules.map((r) => (r.hydration as any).glasses ?? 8));
    const summary = {
      level: LEVEL[level], sick: !!hp?.sick, reviewed: rules.every((r) => r.status === 'PUBLISHED'),
      water: { glasses, note: rules.map((r) => (r.hydration as any).note).find((n) => n && glasses === null) ?? null },
      food: { prefer: [...new Set(rules.flatMap((r) => (r.food as any).prefer))], limit: [...new Set(rules.flatMap((r) => (r.food as any).limit))], avoid: [...new Set(rules.flatMap((r) => (r.food as any).avoid))] },
      exercise: { maxIntensity: hp?.sick ? 'REST' : rules.map((r) => (r.exercise as any).maxIntensity).sort((a, b) => ['LIGHT', 'MODERATE', 'HIGH'].indexOf(a) - ['LIGHT', 'MODERATE', 'HIGH'].indexOf(b))[0] ?? 'MODERATE', notes: rules.map((r) => (r.exercise as any).note) },
      fasting: rules.map((r) => ({ condition: r.condition, ...(r.fasting as any) })),
      redFlags: rules.flatMap((r) => r.redFlags as any[]), doctorWhen: rules.map((r) => r.doctorWhen).filter(Boolean), tone: rules.map((r) => r.tone),
      rules: rules.map((r) => ({ condition: r.condition, title: r.title, level: r.safetyLevel, reviewed: r.status === 'PUBLISHED', sources: r.sources })),
    };
    await this.db.planDecision.upsert({ where: { userId_date: { userId: uid, date: toDate(today) } }, create: { userId: uid, date: toDate(today), safetyLevel: summary.level, summary }, update: { safetyLevel: summary.level, summary } });
    return summary;
  }

  @Public() @Feature('core.safety') @Get('safety') async safety() { return (await this.db.appConfig.findUnique({ where: { key: 'safety' } }))?.value ?? {}; }

  @Feature('kids.profiles') @Get('health/children') children(@Uid() uid: string) { return this.db.childProfile.findMany({ where: { parentUserId: uid }, orderBy: { createdAt: 'asc' } }); }
  @Feature('kids.profiles') @Post('health/children') addChild(@Uid() uid: string, @Body() b: Record<string, any>) {
    need(b, 'name', 'birthYear');
    return this.db.childProfile.create({ data: { parentUserId: uid, name: String(b.name).slice(0, 40), birthYear: Number(b.birthYear), conditions: b.conditions ?? [] } });
  }
  @Feature('kids.profiles') @Patch('health/children/:id') async editChild(@Uid() uid: string, @Param('id') id: string, @Body() b: Record<string, any>) {
    const c = await this.db.childProfile.findFirst({ where: { id, parentUserId: uid } });
    if (!c) throw new NotFoundException('Not found');
    const d: any = pick(b, ['name', 'birthYear', 'conditions']);
    if (b.heightCm) d.heights = [...(c.heights as any[]), { date: new Date().toISOString().slice(0, 10), cm: Number(b.heightCm) }];
    if (b.weightKg) d.weights = [...(c.weights as any[]), { date: new Date().toISOString().slice(0, 10), kg: Number(b.weightKg) }];
    return this.db.childProfile.update({ where: { id }, data: d });
  }
  @Feature('kids.profiles') @Delete('health/children/:id') async delChild(@Uid() uid: string, @Param('id') id: string) { await this.db.childProfile.deleteMany({ where: { id, parentUserId: uid } }); return { ok: true }; }

  // ---- Nutrition (Part 9, 10) ------------------------------------------------------------------------------------------------
  /** Daily energy target. Hidden for under-18s, pregnancy and anyone who flagged an eating-disorder history. */
  @Feature('food.energyTarget') @Get('nutrition/target') async target(@Uid() uid: string) {
    const hp = await this.db.healthProfile.findUnique({ where: { userId: uid } });
    if (!hp || !hp.weightKg || !hp.heightCm || !hp.ageBand || !hp.sex) return { hidden: true, reason: 'MISSING' };
    if (hp.edFlag) return { hidden: true, reason: 'ED' };
    if (hp.ageBand === 'UNDER_18') return { hidden: true, reason: 'AGE' };
    if (hp.pregnancy && hp.pregnancy !== 'NO') return { hidden: true, reason: 'PREGNANCY' };
    const cfg = ((await this.db.appConfig.findUnique({ where: { key: 'nutrition' } }))?.value ?? {}) as any;
    const a = AGE[hp.ageBand] ?? 30;
    const bmr = 10 * hp.weightKg + 6.25 * hp.heightCm - 5 * a + (hp.sex === 'FEMALE' ? -161 : 5);
    const tdee = bmr * (ACT[hp.activity] ?? 1.375);
    const floor = hp.sex === 'FEMALE' ? cfg.kcalFloorWomen ?? 1200 : cfg.kcalFloorMen ?? 1500;
    let kcal = tdee;
    if (hp.goal === 'LOSS') kcal = Math.max(floor, tdee - Math.min(cfg.maxDeficit ?? 500, tdee * 0.2));
    if (hp.goal === 'GAIN') kcal = tdee + 300;
    const k = Math.round(kcal / 10) * 10;
    return { hidden: false, kcal: k, tdee: Math.round(tdee), protein: Math.round(hp.weightKg * 0.8), bmi: Math.round((hp.weightKg / (hp.heightCm / 100) ** 2) * 10) / 10, goal: hp.goal, floor };
  }

  @Feature('food.library') @Get('foods') foods(@Query('q') q?: string, @Query('group') group?: string) {
    return this.db.foodItem.findMany({
      where: { status: 'PUBLISHED', ...(group ? { group } : {}), ...(q ? { OR: [{ id: { contains: q.toLowerCase() } }, { synonyms: { has: q.toLowerCase() } }, { name: { path: ['en'], string_contains: q } }, { name: { path: ['bn'], string_contains: q } }] } : {}) },
      orderBy: { id: 'asc' }, take: q || group ? 300 : 120,
    });
  }
  @Feature('food.library') @Get('dishes') dishes() { return this.db.dish.findMany({ where: { status: 'PUBLISHED' }, orderBy: { id: 'asc' } }); }

  /** A food with plain reasons why it suits (or does not suit) this person's conditions. */
  @Feature('food.library') @Get('foods/:id') async food(@Uid() uid: string, @Param('id') id: string) {
    const f = await this.db.foodItem.findUnique({ where: { id } });
    if (!f) throw new NotFoundException('Food not found');
    const { set } = await this.p2.conditions(uid);
    const mine = (f.conditionTags as Tag[]).filter((t) => set.has(t.condition));
    const verdict = mine.some((t) => t.verdict === 'AVOID') ? 'AVOID' : mine.some((t) => t.verdict === 'LIMIT') ? 'LIMIT' : mine.some((t) => t.verdict === 'GOOD') ? 'GOOD' : 'OK';
    const month = new Date().getUTCMonth() + 1;
    return { ...f, forYou: { verdict, reasons: mine }, inSeason: f.season.includes(month) };
  }

  private async dayKcal(uid: string, date: string) {
    const logs = await this.db.foodLog.findMany({ where: { userId: uid, date: toDate(date) }, orderBy: { createdAt: 'asc' } });
    return { logs: logs.map((x) => ({ ...x, date: dstr(x.date) })), kcal: logs.reduce((s, x) => s + x.kcal, 0) };
  }
  @Feature('food.log') @Get('food-log') async foodLog(@Uid() uid: string, @Query('date') date?: string) {
    const d = date ?? (await this.p2.today(uid));
    return { date: d, ...(await this.dayKcal(uid, d)), target: await this.target(uid) };
  }
  @Feature('food.log') @Post('food-log') async logFood(@Uid() uid: string, @Body() b: { foodItemId?: string; dishId?: string; title?: string; grams: number; slot?: string; date?: string }) {
    const grams = Math.max(1, Math.min(3000, Math.round(Number(b.grams))));
    let per = 0; let title = b.title ?? '';
    if (b.foodItemId) { const f = await this.db.foodItem.findUnique({ where: { id: b.foodItemId } }); if (!f) throw new NotFoundException('Food not found'); per = (f.per100g as any).kcal ?? 0; title ||= (f.name as L).en; }
    else if (b.dishId) { const d = await this.db.dish.findUnique({ where: { id: b.dishId } }); if (!d) throw new NotFoundException('Dish not found'); per = (d.per100g as any).kcal ?? 0; title ||= (d.name as L).en; }
    else if (!title) throw new BadRequestException('Choose a food');
    const date = b.date ?? (await this.p2.today(uid));
    const row = await this.db.foodLog.create({ data: { userId: uid, date: toDate(date), slot: b.slot ?? 'SNACK', foodItemId: b.foodItemId ?? null, dishId: b.dishId ?? null, title, grams, kcal: Math.round((per * grams) / 100) } });
    const days = await this.db.foodLog.findMany({ where: { userId: uid, date: { gte: toDate(addDays(date, -6)) } }, distinct: ['date'], select: { date: true } });
    const earned = days.length >= 7 ? await this.p2.award(uid, ['FOOD_LOG_7']) : [];
    return { ...row, date, earned };
  }
  @Feature('food.log') @Delete('food-log/:id') async unlog(@Uid() uid: string, @Param('id') id: string) { await this.db.foodLog.deleteMany({ where: { id, userId: uid } }); return { ok: true }; }

  /** Builds a simple day of Bangladeshi meals near the energy target, avoiding foods that do not suit the person. */
  @Feature('food.planGenerate') @Post('nutrition/plan') async makePlan(@Uid() uid: string, @Body() b: { date?: string }) {
    const date = b.date ?? addDays(await this.p2.today(uid), 1);
    const t = await this.target(uid);
    const kcal = t.hidden ? 1900 : (t as any).kcal;
    const split: [string, number][] = [['BREAKFAST', 0.25], ['LUNCH', 0.35], ['SNACK', 0.1], ['DINNER', 0.3]];
    const picks = await this.candidates(uid);
    await this.db.meal.deleteMany({ where: { userId: uid, date: toDate(date), planned: true } });
    const out = [];
    for (const [i, [slot, share]] of split.entries()) {
      const pool = picks[slot];
      const c = pool[(Number(date.replace(/-/g, '')) + i) % pool.length];
      const grams = Math.round(((kcal * share) / Math.max(1, c.kcal100)) * 100 / 10) * 10;
      out.push(await this.db.meal.create({ data: { userId: uid, date: toDate(date), slot, title: `${c.name.en} · ${grams} g`, planned: true, kcal: Math.round((c.kcal100 * grams) / 100) } }));
    }
    return { date, kcal, meals: out.map((m) => ({ ...m, date: dstr(m.date) })), note: t.hidden ? { en: 'Portions are general. Ask your doctor for your own amounts.', bn: 'পরিমাণগুলো সাধারণ। নিজের পরিমাণ ডাক্তারকে জিজ্ঞেস করুন।' } : null };
  }
  @Feature('food.planGenerate') @Post('nutrition/swap') async swap(@Uid() uid: string, @Body() b: { mealId: string }) {
    const m = await this.db.meal.findFirst({ where: { id: b.mealId, userId: uid } });
    if (!m) throw new NotFoundException('Meal not found');
    const pool = (await this.candidates(uid))[m.slot] ?? [];
    const now = m.title.split(' · ')[0];
    const others = pool.filter((c) => c.name.en !== now);
    const c = others[Math.floor(Math.random() * others.length)];
    if (!c) return m;
    const grams = Math.round((((m.kcal ?? 400) / Math.max(1, c.kcal100)) * 100) / 10) * 10;
    const row = await this.db.meal.update({ where: { id: m.id }, data: { title: `${c.name.en} · ${grams} g`, kcal: Math.round((c.kcal100 * grams) / 100) } });
    return { ...row, date: dstr(row.date) };
  }
  private async candidates(uid: string) {
    const { set } = await this.p2.conditions(uid);
    const bad = (tags: Tag[]) => tags.some((x) => set.has(x.condition) && x.verdict === 'AVOID');
    const dishes = await this.db.dish.findMany({ where: { status: 'PUBLISHED' } });
    const foods = await this.db.foodItem.findMany({ where: { status: 'PUBLISHED', group: { in: ['GRAIN', 'FRUIT', 'EGG_DAIRY', 'NUT', 'SNACK'] } } });
    const asC = (x: { name: any; per100g: any; id: string }) => ({ id: x.id, name: x.name as L, kcal100: (x.per100g as any).kcal ?? 100 });
    const foodOk = foods.filter((f) => !bad(f.conditionTags as Tag[]));
    const main = dishes.map(asC);
    return {
      BREAKFAST: [...main.filter((d) => /khichuri|ruti|paratha|chira|oats|dim/.test(d.id)), ...foodOk.filter((f) => f.group === 'GRAIN' && /roti|ruti|oats|chira|bread/.test(f.id)).map(asC)].slice(0, 12),
      LUNCH: main.filter((d) => /bhat|biriyani|tehari|khichuri/.test(d.id)),
      DINNER: main.filter((d) => /bhat|ruti|sobji|dal|jhol|soup/.test(d.id)),
      SNACK: foodOk.filter((f) => ['FRUIT', 'NUT', 'EGG_DAIRY'].includes(f.group)).map(asC).slice(0, 20),
    } as Record<string, ReturnType<typeof asC>[]>;
  }
}

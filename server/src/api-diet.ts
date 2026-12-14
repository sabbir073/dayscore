import { BadRequestException, Body, Controller, Get, NotFoundException, Param, Post, Put, Query } from '@nestjs/common';
import { L, Uid, addDays, dstr, toDate } from './common';
import { Feature } from './features';
import { Db } from './db';
import { P2 } from './p2';

/**
 * Figma 36-38 weekly meal plan: preferences (goal, likes, avoid, daily budget), a 7-day plan of Bangladeshi dishes with
 * calories and an approximate cost, and a picker to swap one meal. Prices are rough Dhaka home-cooking costs per serving.
 */
type Tag = 'RICE' | 'RUTI' | 'FISH' | 'CHICKEN' | 'BEEF' | 'MUTTON' | 'EGG' | 'VEG' | 'DAL' | 'SHRIMP' | 'DAIRY' | 'OILY' | 'LIGHT';
const B = 'BREAKFAST', LU = 'LUNCH', S = 'SNACK', D = 'DINNER';
const META: Record<string, { slots: string[]; tags: Tag[]; price: number }> = {
  'alu-bhorta': { slots: [LU, D], tags: ['VEG'], price: 20 }, 'beef-bhuna': { slots: [LU, D], tags: ['BEEF', 'OILY'], price: 160 },
  'beef-khichuri': { slots: [LU], tags: ['RICE', 'BEEF', 'OILY'], price: 150 }, 'begun-bhorta': { slots: [LU, D], tags: ['VEG'], price: 20 },
  'bhuna-khichuri-egg': { slots: [B, LU], tags: ['RICE', 'EGG', 'DAL'], price: 70 }, biriyani: { slots: [LU], tags: ['RICE', 'MUTTON', 'OILY'], price: 220 },
  'breakfast-ruti-dim-dal': { slots: [B], tags: ['RUTI', 'EGG', 'DAL'], price: 40 }, 'chicken-biryani': { slots: [LU], tags: ['RICE', 'CHICKEN', 'OILY'], price: 160 },
  'chicken-rezala': { slots: [LU, D], tags: ['CHICKEN', 'DAIRY'], price: 110 }, 'chicken-soup': { slots: [D, S], tags: ['CHICKEN', 'VEG', 'LIGHT'], price: 70 },
  'chinese-veg': { slots: [D], tags: ['VEG', 'LIGHT'], price: 60 }, 'chingri-bhorta': { slots: [LU], tags: ['SHRIMP'], price: 60 },
  'chira-doi': { slots: [B, S], tags: ['DAIRY', 'LIGHT'], price: 45 }, 'chotpoti-plate': { slots: [S], tags: ['DAL'], price: 40 },
  'dal-bhat': { slots: [LU, D], tags: ['RICE', 'DAL'], price: 40 }, 'dal-bhorta': { slots: [LU], tags: ['DAL'], price: 20 },
  'dal-light': { slots: [LU, D], tags: ['DAL', 'LIGHT'], price: 20 }, 'diabetic-plate': { slots: [LU, D], tags: ['RICE', 'VEG', 'FISH', 'LIGHT'], price: 90 },
  'dim-bhaji': { slots: [B], tags: ['EGG'], price: 20 }, 'dim-bhuna': { slots: [LU, D], tags: ['EGG'], price: 40 },
  'egg-paratha-roll': { slots: [S, B], tags: ['RUTI', 'EGG', 'OILY'], price: 50 }, 'fish-light-jhol': { slots: [LU, D], tags: ['FISH', 'LIGHT'], price: 70 },
  'fried-rice-chicken': { slots: [D], tags: ['RICE', 'CHICKEN', 'OILY'], price: 120 }, 'fruit-bowl': { slots: [S, B], tags: ['LIGHT'], price: 50 },
  halim: { slots: [S, D], tags: ['DAL', 'BEEF'], price: 80 }, 'ilish-bhaja': { slots: [LU], tags: ['RICE', 'FISH', 'OILY'], price: 180 },
  'ilish-paturi': { slots: [LU], tags: ['FISH'], price: 170 }, 'kala-bhuna': { slots: [LU, D], tags: ['BEEF', 'OILY'], price: 170 },
  khichuri: { slots: [B, LU, D], tags: ['RICE', 'DAL'], price: 45 }, labra: { slots: [LU, D], tags: ['VEG'], price: 35 },
  'lau-chingri': { slots: [LU, D], tags: ['SHRIMP', 'VEG'], price: 80 }, 'machh-bhat': { slots: [LU, D], tags: ['RICE', 'FISH', 'DAL'], price: 110 },
  'mixed-sobji': { slots: [LU, D], tags: ['VEG', 'LIGHT'], price: 35 }, 'mola-chorchori': { slots: [LU], tags: ['FISH'], price: 60 },
  'morog-polao': { slots: [LU], tags: ['RICE', 'CHICKEN', 'OILY'], price: 170 }, 'murgi-bhat': { slots: [LU, D], tags: ['RICE', 'CHICKEN'], price: 110 },
  'muri-chanachur': { slots: [S], tags: ['OILY'], price: 20 }, 'muri-ghonto': { slots: [LU], tags: ['FISH', 'RICE'], price: 90 },
  'mutton-kosha': { slots: [LU, D], tags: ['MUTTON', 'OILY'], price: 220 }, 'nihari-plate': { slots: [B], tags: ['RUTI', 'BEEF', 'OILY'], price: 130 },
  'oats-khichuri': { slots: [B, D], tags: ['VEG', 'DAL', 'LIGHT'], price: 45 }, 'oats-milk': { slots: [B], tags: ['DAIRY', 'LIGHT'], price: 40 },
  'panta-ilish': { slots: [B, LU], tags: ['RICE', 'FISH'], price: 150 }, 'paratha-dim': { slots: [B], tags: ['RUTI', 'EGG', 'OILY'], price: 45 },
  'payesh-bowl': { slots: [S], tags: ['DAIRY', 'RICE'], price: 40 }, 'pitha-plate': { slots: [S, B], tags: ['RICE'], price: 40 },
  'polao-roast': { slots: [LU], tags: ['RICE', 'CHICKEN', 'OILY'], price: 180 }, 'rui-kalia': { slots: [LU, D], tags: ['FISH'], price: 90 },
  'ruti-sobji': { slots: [B, D], tags: ['RUTI', 'VEG'], price: 30 }, salad: { slots: [S, LU, D], tags: ['VEG', 'LIGHT'], price: 20 },
  'shak-bhaji': { slots: [LU, D], tags: ['VEG', 'LIGHT'], price: 20 }, 'shorshe-ilish': { slots: [LU], tags: ['FISH', 'OILY'], price: 180 },
  shukto: { slots: [LU], tags: ['VEG'], price: 35 }, 'shutki-bhorta': { slots: [LU], tags: ['FISH'], price: 40 },
  'suji-halua': { slots: [S], tags: ['DAIRY'], price: 25 }, tehari: { slots: [LU], tags: ['RICE', 'BEEF', 'OILY'], price: 140 }, 'thai-soup': { slots: [D, S], tags: ['CHICKEN', 'LIGHT'], price: 90 },
};
/** Likes on Figma 36 and the tags each one matches. */
const LIKES: Record<string, Tag[]> = { RICE_FISH: ['FISH'], RUTI: ['RUTI'], DAL: ['DAL'], VEG: ['VEG'], CHICKEN: ['CHICKEN'], EGG: ['EGG'], VEGETARIAN: [] };
const AVOID: Record<string, Tag[]> = { BEEF: ['BEEF'], SHRIMP: ['SHRIMP'], DAIRY: ['DAIRY'], OILY: ['OILY'] };
const SLOTS = [B, LU, S, D];
const SHARE: Record<string, number> = { [B]: 0.25, [LU]: 0.35, [S]: 0.1, [D]: 0.3 };
export type DietPrefs = { goal: 'LOSS' | 'KEEP' | 'GAIN'; likes: string[]; avoid: string[]; budget: number };
const DEFAULT: DietPrefs = { goal: 'KEEP', likes: ['RICE_FISH', 'DAL', 'VEG', 'EGG'], avoid: [], budget: 250 };

/** Pure: picks one dish per slot for a day, rotating by day so the week has variety, within the budget when it can. */
export function planDay(dishes: { id: string; kcal: number }[], prefs: DietPrefs, dayIndex: number, bad: Set<string>) {
  const avoid = new Set(prefs.avoid.flatMap((a) => AVOID[a] ?? []));
  const veg = prefs.likes.includes('VEGETARIAN');
  const liked = new Set(prefs.likes.flatMap((x) => LIKES[x] ?? []));
  const ok = (id: string) => {
    const m = META[id];
    if (!m || bad.has(id) || m.tags.some((t) => avoid.has(t))) return false;
    if (veg && m.tags.some((t) => ['FISH', 'CHICKEN', 'BEEF', 'MUTTON', 'SHRIMP'].includes(t))) return false;
    if (prefs.goal === 'LOSS' && m.tags.includes('OILY')) return false;
    return true;
  };
  const out: { slot: string; dishId: string; kcal: number; cost: number }[] = [];
  let left = prefs.budget;
  for (const [k, slot] of SLOTS.entries()) {
    const pool = dishes.filter((d) => ok(d.id) && META[d.id].slots.includes(slot))
      .sort((a, b) => Number(META[b.id].tags.some((t) => liked.has(t))) - Number(META[a.id].tags.some((t) => liked.has(t))) || a.id.localeCompare(b.id));
    const fair = Math.max(15, left * (SHARE[slot] / SLOTS.slice(k).reduce((s, x) => s + SHARE[x], 0)));
    const cheap = pool.filter((d) => META[d.id].price <= fair * 1.15);
    const use = cheap.length ? cheap : pool;
    if (!use.length) continue;
    const likedFirst = use.filter((d) => META[d.id].tags.some((t) => liked.has(t)));
    const from = likedFirst.length >= 2 ? likedFirst : use;
    const d = from[(dayIndex * 3 + k) % from.length];
    out.push({ slot, dishId: d.id, kcal: d.kcal, cost: META[d.id].price });
    left -= META[d.id].price;
  }
  return out;
}

@Controller('nutrition')
export class DietController {
  constructor(private db: Db, private p2: P2) {}

  private async prefs(uid: string): Promise<DietPrefs> {
    const row = await this.db.userBadgeContext.findUnique({ where: { userId_code: { userId: uid, code: 'DIET_PREFS' } } });
    return { ...DEFAULT, ...((row?.context as object) ?? {}) } as DietPrefs;
  }
  private async dishes() {
    const rows = await this.db.dish.findMany({ where: { status: 'PUBLISHED' } });
    return rows.map((d) => ({ id: d.id, name: d.name as L, kcal: Math.round((((d.per100g as any)?.kcal ?? 120) * d.servingG) / 100), price: META[d.id]?.price ?? null, tags: META[d.id]?.tags ?? [], slots: META[d.id]?.slots ?? [] }));
  }
  private async bad(uid: string) {
    const { set } = await this.p2.conditions(uid);
    if (!set.size) return new Set<string>();
    // A dish is avoided when any of its foods is tagged AVOID for one of the person's conditions.
    const dishes = await this.db.dish.findMany({ where: { status: 'PUBLISHED' }, select: { id: true, components: true } });
    const ids = [...new Set(dishes.flatMap((d) => ((d.components as any[]) ?? []).map((c) => c?.foodItemId ?? c?.foodId ?? c?.id).filter(Boolean)))] as string[];
    const foods = await this.db.foodItem.findMany({ where: { id: { in: ids } }, select: { id: true, conditionTags: true } });
    const badFood = new Set(foods.filter((f) => ((f.conditionTags as any[]) ?? []).some((t) => set.has(t.condition) && t.verdict === 'AVOID')).map((f) => f.id));
    return new Set(dishes.filter((d) => ((d.components as any[]) ?? []).some((c) => badFood.has(c?.foodItemId ?? c?.foodId ?? c?.id))).map((d) => d.id));
  }

  @Feature('food.planGenerate') @Get('prefs') async getPrefs(@Uid() uid: string) {
    const row = await this.db.userBadgeContext.findUnique({ where: { userId_code: { userId: uid, code: 'DIET_PREFS' } } });
    return { ...(await this.prefs(uid)), saved: !!row };
  }
  /** Figma 37 refresh: a new set of dishes for one day (today when no date). */
  @Feature('food.planGenerate') @Post('refresh') async refresh(@Uid() uid: string, @Body() b: { date?: string }) {
    const today = await this.p2.today(uid);
    const date = b?.date && b.date >= today ? b.date : today;
    await this.build(uid, date, 1, await this.prefs(uid), 1 + Math.floor(Math.random() * 50));
    return { ok: true, date };
  }
  /** Saves the Figma 36 answers and builds this week's plan from today. */
  @Feature('food.planGenerate') @Put('prefs') async setPrefs(@Uid() uid: string, @Body() b: Partial<DietPrefs>) {
    const cur = await this.prefs(uid);
    const next: DietPrefs = {
      goal: ['LOSS', 'KEEP', 'GAIN'].includes(b.goal as string) ? (b.goal as DietPrefs['goal']) : cur.goal,
      likes: Array.isArray(b.likes) ? b.likes.filter((x) => x in LIKES) : cur.likes,
      avoid: Array.isArray(b.avoid) ? b.avoid.filter((x) => x in AVOID) : cur.avoid,
      budget: Number.isFinite(Number(b.budget)) ? Math.max(80, Math.min(2000, Math.round(Number(b.budget)))) : cur.budget,
    };
    const key = { userId_code: { userId: uid, code: 'DIET_PREFS' } };
    await this.db.userBadgeContext.upsert({ where: key, create: { userId: uid, code: 'DIET_PREFS', context: next }, update: { context: next } });
    const today = await this.p2.today(uid);
    await this.build(uid, today, 7, next);
    return { prefs: next, from: today };
  }

  private async build(uid: string, from: string, days: number, prefs: DietPrefs, shift = 0) {
    const [dishes, bad] = await Promise.all([this.dishes(), this.bad(uid)]);
    const base = Math.round(toDate(from).getTime() / 86_400_000);
    for (let i = 0; i < days; i++) {
      const date = addDays(from, i);
      await this.db.meal.deleteMany({ where: { userId: uid, date: toDate(date), planned: true } });
      const picks = planDay(dishes, prefs, base + i + shift, bad);
      await this.db.meal.createMany({ data: picks.map((p) => ({ userId: uid, date: toDate(date), slot: p.slot, title: (dishes.find((d) => d.id === p.dishId)!.name as L).en, planned: true, kcal: p.kcal, dishId: p.dishId, cost: p.cost })) });
    }
  }

  /** Figma 37: seven days from `from` (default: Saturday of this week), each with its meals and totals. Missing days are planned on the fly. */
  @Feature('food.planGenerate') @Get('week') async week(@Uid() uid: string, @Query('from') fromQ?: string) {
    const today = await this.p2.today(uid);
    const t = toDate(today);
    const from = fromQ ?? addDays(today, -((t.getUTCDay() + 1) % 7));
    const prefs = await this.prefs(uid);
    let rows = await this.db.meal.findMany({ where: { userId: uid, planned: true, date: { gte: toDate(from), lte: toDate(addDays(from, 6)) } } });
    const have = new Set(rows.map((r) => dstr(r.date)));
    const missing = Array.from({ length: 7 }, (_, i) => addDays(from, i)).filter((d) => d >= today && !have.has(d));
    for (const d of missing) await this.build(uid, d, 1, prefs);
    if (missing.length) rows = await this.db.meal.findMany({ where: { userId: uid, planned: true, date: { gte: toDate(from), lte: toDate(addDays(from, 6)) } } });
    const names = new Map((await this.dishes()).map((d) => [d.id, d.name]));
    const order = (s: string) => SLOTS.indexOf(s);
    return {
      from, today, prefs,
      days: Array.from({ length: 7 }, (_, i) => {
        const date = addDays(from, i);
        const meals = rows.filter((r) => dstr(r.date) === date).sort((a, b) => order(a.slot) - order(b.slot))
          .map((r) => ({ id: r.id, slot: r.slot, dishId: r.dishId, name: (r.dishId && names.get(r.dishId)) || { en: r.title, bn: r.title }, kcal: r.kcal ?? 0, cost: r.cost ?? 0 }));
        const kcal = meals.reduce((s, m) => s + m.kcal, 0), cost = meals.reduce((s, m) => s + m.cost, 0);
        return { date, meals, kcal, cost, inBudget: cost <= prefs.budget };
      }),
    };
  }

  /** Figma 38: dishes that fit a slot, with calories and cost; filter by a tag or text. */
  @Feature('food.planGenerate') @Get('options') async options(@Uid() uid: string, @Query('slot') slot = LU, @Query('tag') tag?: string, @Query('q') q?: string) {
    const prefs = await this.prefs(uid);
    const avoid = new Set(prefs.avoid.flatMap((a) => AVOID[a] ?? []));
    const bad = await this.bad(uid);
    const qq = (q ?? '').trim().toLowerCase();
    return (await this.dishes()).filter((d) => d.slots.includes(slot) && !bad.has(d.id) && !d.tags.some((t) => avoid.has(t as Tag)))
      .filter((d) => !tag || tag === 'ALL' || (tag === 'VEGETARIAN' ? !d.tags.some((t) => ['FISH', 'CHICKEN', 'BEEF', 'MUTTON', 'SHRIMP'].includes(t)) : tag === 'MEAT' ? d.tags.some((t) => ['CHICKEN', 'BEEF', 'MUTTON'].includes(t)) : d.tags.includes(tag as Tag)))
      .filter((d) => !qq || d.id.includes(qq) || d.name.en.toLowerCase().includes(qq) || d.name.bn.includes(q!.trim()))
      .sort((a, b) => (a.price ?? 999) - (b.price ?? 999));
  }

  @Feature('food.planGenerate') @Post('meals/:id/choose') async choose(@Uid() uid: string, @Param('id') id: string, @Body() b: { dishId: string }) {
    const m = await this.db.meal.findFirst({ where: { id, userId: uid } });
    if (!m) throw new NotFoundException('Meal not found');
    const d = (await this.dishes()).find((x) => x.id === b?.dishId);
    if (!d) throw new BadRequestException('Choose a dish');
    return this.db.meal.update({ where: { id }, data: { dishId: d.id, title: d.name.en, kcal: d.kcal, cost: d.price ?? 0 } });
  }
}

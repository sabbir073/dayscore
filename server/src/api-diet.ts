import { BadRequestException, Body, Controller, Get, NotFoundException, Param, Post, Put, Query } from '@nestjs/common';
import { L, Uid, addDays, dstr, toDate } from './common';
import { Feature } from './features';
import { Db } from './db';
import { P2 } from './p2';
import { Ai } from './ai';
import { anchorsOf } from './anchors';
import { DayService } from './days';
import { dec, enc } from './sealed';
import { DishIn, Food, Nut, Person, Targets, avoidList, benefitTags, dishVerdict, fitDay, foodVerdict, nutrientsOf, portionLabel, scale, sum, targets, weekBars, whyLine } from './diet-chart';

/**
 * Figma 36-38 weekly meal plan: preferences (goal, likes, avoid, daily budget), a 7-day plan of Bangladeshi dishes with
 * calories and an approximate cost, and a picker to swap one meal. Prices are rough Dhaka home-cooking costs per serving.
 */
type Tag = 'RICE' | 'RUTI' | 'FISH' | 'CHICKEN' | 'BEEF' | 'MUTTON' | 'EGG' | 'VEG' | 'DAL' | 'SHRIMP' | 'DAIRY' | 'OILY' | 'LIGHT';
const B = 'BREAKFAST', LU = 'LUNCH', S = 'SNACK', D = 'DINNER', MID = 'MIDMORNING';
const ORDER = [B, MID, LU, S, D];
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
  'ruti-sobji': { slots: [B, D], tags: ['RUTI', 'VEG'], price: 30 }, salad: { slots: [S], tags: ['VEG', 'LIGHT'], price: 20 },
  'shak-bhaji': { slots: [LU, D], tags: ['VEG', 'LIGHT'], price: 20 }, 'shorshe-ilish': { slots: [LU], tags: ['FISH', 'OILY'], price: 180 },
  shukto: { slots: [LU], tags: ['VEG'], price: 35 }, 'shutki-bhorta': { slots: [LU], tags: ['FISH'], price: 40 },
  'suji-halua': { slots: [S], tags: ['DAIRY'], price: 25 }, tehari: { slots: [LU], tags: ['RICE', 'BEEF', 'OILY'], price: 140 }, 'thai-soup': { slots: [D, S], tags: ['CHICKEN', 'LIGHT'], price: 90 },
};
/** Likes on Figma 36 and the tags each one matches. */
const LIKES: Record<string, Tag[]> = { RICE_FISH: ['FISH'], RUTI: ['RUTI'], DAL: ['DAL'], VEG: ['VEG'], CHICKEN: ['CHICKEN'], EGG: ['EGG'], VEGETARIAN: [] };
const AVOID: Record<string, Tag[]> = { BEEF: ['BEEF'], SHRIMP: ['SHRIMP'], DAIRY: ['DAIRY'], OILY: ['OILY'] };
const SLOTS = [B, LU, S, D];
const SHARE: Record<string, number> = { [B]: 0.25, [LU]: 0.35, [S]: 0.1, [D]: 0.3 };
/** `more` / `less` are food kinds asked for in chat ("less fish, more egg"); `noDish` are dishes the person swapped away. */
export type DietPrefs = { goal: 'LOSS' | 'KEEP' | 'GAIN'; likes: string[]; avoid: string[]; budget: number; more?: string[]; less?: string[]; noDish?: string[] };
const DEFAULT: DietPrefs = { goal: 'KEEP', likes: ['RICE_FISH', 'DAL', 'VEG', 'EGG'], avoid: [], budget: 250, more: [], less: [], noDish: [] };
const TAGS: Tag[] = ['RICE', 'RUTI', 'FISH', 'CHICKEN', 'BEEF', 'MUTTON', 'EGG', 'VEG', 'DAL', 'SHRIMP', 'DAIRY', 'OILY', 'LIGHT'];
const hhmm = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const NOTE: L = { en: 'General nutrition guidance. Your doctor\'s advice comes first.', bn: 'এটি সাধারণ পুষ্টি নির্দেশনা। ডাক্তারের পরামর্শ সবার আগে।' };

/** What completes a light main dish into a meal: one cup of rice at lunch, two rotis at dinner, dal when the dish has no protein food. */
const SIDE = { RICE: { foodId: 'rice-white-cooked', grams: 160, kcal: 208 }, RUTI: { foodId: 'atta-roti', grams: 80, kcal: 211 }, DAL: { foodId: 'masoor-dal', grams: 100, kcal: 116 } };
export function sidesFor(slot: string, dishId: string, kcal: number): { foodId: string; grams: number; kcal: number }[] {
  const m = META[dishId];
  if (!m || (slot !== LU && slot !== D) || kcal >= 350 || m.tags.includes('RICE') || m.tags.includes('RUTI')) return [];
  const out = [slot === LU ? SIDE.RICE : SIDE.RUTI];
  if (!m.tags.some((t) => ['FISH', 'CHICKEN', 'BEEF', 'MUTTON', 'EGG', 'DAL', 'SHRIMP'].includes(t))) out.push(SIDE.DAL);
  return out;
}

/** Pure: picks one dish per slot for a day, rotating by day so the week has variety, within the budget when it can. */
export function planDay(dishes: { id: string; kcal: number }[], prefs: DietPrefs, dayIndex: number, bad: Set<string>) {
  const avoid = new Set(prefs.avoid.flatMap((a) => AVOID[a] ?? []));
  const veg = prefs.likes.includes('VEGETARIAN');
  const liked = new Set<Tag>([...prefs.likes.flatMap((x) => LIKES[x] ?? []), ...((prefs.more ?? []) as Tag[])]);
  const less = new Set((prefs.less ?? []) as Tag[]);
  for (const t of less) liked.delete(t);
  const no = new Set(prefs.noDish ?? []);
  const ok = (id: string) => {
    const m = META[id];
    if (!m || bad.has(id) || no.has(id) || m.tags.some((t) => avoid.has(t))) return false;
    // "Less of X" keeps X to about one day in four.
    if (m.tags.some((t) => less.has(t)) && dayIndex % 4 !== 0) return false;
    if (veg && m.tags.some((t) => ['FISH', 'CHICKEN', 'BEEF', 'MUTTON', 'SHRIMP'].includes(t))) return false;
    if (prefs.goal === 'LOSS' && m.tags.includes('OILY')) return false;
    return true;
  };
  const out: { slot: string; dishId: string; kcal: number; cost: number; sides: { foodId: string; grams: number }[] }[] = [];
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
    const sides = sidesFor(slot, d.id, d.kcal);
    out.push({ slot, dishId: d.id, kcal: d.kcal + sides.reduce((s, x) => s + x.kcal, 0), cost: META[d.id].price + sides.length * 10, sides: sides.map(({ foodId, grams }) => ({ foodId, grams })) });
    left -= META[d.id].price;
  }
  return out;
}

/** A meal whose rice or other grain is on the person's limit list (rice with diabetes) never grows past one serving. */
const grainLimited = (parts: { foodId: string; grams: number }[], foods: Map<string, Food>, person: Person) => parts.some((c) => { const f = foods.get(c.foodId); return !!f && f.group === 'GRAIN' && c.grams >= 60 && foodVerdict(f, person, c.grams).verdict === 'LIMIT'; });

/**
 * Pure: one safe, fitted day for one person. Unsafe dishes never enter, a side that is on the person's avoid list is
 * dropped, a meal with a limited food (rice with diabetes) never grows past one serving, and portions are fitted last.
 */
export function composeDay(dishes: (DishIn & { kcal: number })[], foods: Map<string, Food>, person: Person, prefs: DietPrefs, dayIndex: number, t: Targets, bad?: Set<string>) {
  const unsafe = bad ?? new Set(dishes.filter((d) => dishVerdict(d, foods, person).verdict === 'AVOID').map((d) => d.id));
  const picks = planDay(dishes, prefs, dayIndex, unsafe).map((p) => {
    const sides = p.sides.filter((x) => { const f = foods.get(x.foodId); return !!f && foodVerdict(f, person).verdict !== 'AVOID'; });
    const dropped = p.sides.filter((x) => !sides.includes(x));
    const kcal = p.kcal - dropped.reduce((s, x) => s + Math.round(((foods.get(x.foodId)?.per100g.kcal ?? 0) * x.grams) / 100), 0);
    const d = dishes.find((x) => x.id === p.dishId)!;
    return { ...p, sides, kcal, max: grainLimited([...d.components, ...sides], foods, person) ? 1 : 1.5 };
  });
  let fit = fitDay(picks, t.kcal, t.floor);
  // Still short of the target with every portion at its limit: a mid-morning snack (মধ্য সকাল) is added, safest and lightest first.
  if (fit.kcal < t.kcal * 0.9) {
    const used = new Set(picks.map((p) => p.dishId));
    const pool = dishes.filter((d) => META[d.id]?.slots.includes(S) && !unsafe.has(d.id) && !used.has(d.id) && !(prefs.noDish ?? []).includes(d.id) && !(prefs.goal === 'LOSS' && META[d.id].tags.includes('OILY')))
      .sort((a, b) => Number(META[a.id].tags.includes('OILY')) - Number(META[b.id].tags.includes('OILY')) || a.id.localeCompare(b.id));
    const extra = pool.length ? pool[dayIndex % pool.length] : null;
    if (extra) {
      picks.splice(1, 0, { slot: MID, dishId: extra.id, kcal: extra.kcal, cost: META[extra.id].price, sides: [], max: grainLimited(extra.components, foods, person) ? 1 : 1.5 });
      fit = fitDay(picks, t.kcal, t.floor);
    }
  }
  return { picks, fit, unsafe };
}

@Controller('nutrition')
export class DietController {
  constructor(private db: Db, private p2: P2, private ai: Ai, private days: DayService) {}

  private async prefs(uid: string): Promise<DietPrefs> {
    const row = await this.db.userBadgeContext.findUnique({ where: { userId_code: { userId: uid, code: 'DIET_PREFS' } } });
    return { ...DEFAULT, ...((row?.context as object) ?? {}) } as DietPrefs;
  }
  private async dishes() {
    const rows = await this.db.dish.findMany({ where: { status: 'PUBLISHED' } });
    return rows.map((d) => ({ id: d.id, name: d.name as L, kcal: Math.round((((d.per100g as any)?.kcal ?? 120) * d.servingG) / 100), price: META[d.id]?.price ?? null, tags: META[d.id]?.tags ?? [], slots: META[d.id]?.slots ?? [], image: d.imageKey ?? null }));
  }
  /** Dishes with their ingredients as the pure rules need them. */
  private async kitchen() {
    const rows = await this.db.dish.findMany({ where: { status: 'PUBLISHED' } });
    const list: (DishIn & { name: L; image?: string | null })[] = rows.map((d) => ({ id: d.id, name: d.name as L, image: d.imageKey, servingG: d.servingG, components: ((d.components as any[]) ?? []).map((c) => ({ foodId: String(c?.foodItemId ?? c?.foodId ?? c?.id ?? ''), grams: Number(c?.grams ?? 0) })).filter((c) => c.foodId) }));
    const ids = [...new Set([...list.flatMap((d) => d.components.map((c) => c.foodId)), SIDE.RICE.foodId, SIDE.RUTI.foodId, SIDE.DAL.foodId])];
    const foods = new Map<string, Food>((await this.db.foodItem.findMany({ where: { id: { in: ids } }, select: { id: true, group: true, per100g: true, gi: true, conditionTags: true, name: true } })).map((f) => [f.id, f as unknown as Food]));
    return { list, foods };
  }
  /** F.2 step 4, blocking: every dish with an avoid-list item for this person (conditions, pregnancy, allergies, religion). */
  private async safety(uid: string) {
    const [person, k] = await Promise.all([this.p2.person(uid), this.kitchen()]);
    const bad = new Set(k.list.filter((d) => dishVerdict(d, k.foods, person).verdict === 'AVOID').map((d) => d.id));
    return { person, bad, ...k };
  }
  private async bad(uid: string) { return (await this.safety(uid)).bad; }
  private async target(person: Person, uid: string): Promise<Targets> {
    const cfg = ((await this.db.appConfig.findUnique({ where: { key: 'nutrition' } }))?.value ?? {}) as Record<string, number>;
    const t = targets(person, cfg);
    // F.2.6: three or more "still hungry" taps in the last week add a little food, never past maintenance.
    const hungry = await this.db.meal.count({ where: { userId: uid, hungry: true, date: { gte: new Date(Date.now() - 7 * 86_400_000) } } });
    if (hungry >= 3 && t.deficit > 0) t.kcal = Math.round((t.kcal + Math.min(150, t.deficit)) / 10) * 10;
    return t;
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
      more: cur.more ?? [], less: cur.less ?? [], noDish: cur.noDish ?? [],
    };
    const key = { userId_code: { userId: uid, code: 'DIET_PREFS' } };
    await this.db.userBadgeContext.upsert({ where: key, create: { userId: uid, code: 'DIET_PREFS', context: next }, update: { context: next } });
    const today = await this.p2.today(uid);
    await this.build(uid, today, 7, next);
    return { prefs: next, from: today };
  }

  private async build(uid: string, from: string, days: number, prefs: DietPrefs, shift = 0) {
    const [dishes, safe] = await Promise.all([this.dishes(), this.safety(uid)]);
    const t = await this.target(safe.person, uid);
    const base = Math.round(toDate(from).getTime() / 86_400_000);
    const kitchen = safe.list.map((d) => ({ ...d, kcal: dishes.find((x) => x.id === d.id)?.kcal ?? 0 }));
    for (let i = 0; i < days; i++) {
      const date = addDays(from, i);
      await this.db.meal.deleteMany({ where: { userId: uid, date: toDate(date), planned: true } });
      const { picks, fit } = composeDay(kitchen, safe.foods, safe.person, prefs, base + i + shift, t, safe.bad);
      await this.db.meal.createMany({ data: picks.map((p, k) => ({ userId: uid, date: toDate(date), slot: p.slot, title: (dishes.find((d) => d.id === p.dishId)!.name as L).en, planned: true, kcal: Math.round(p.kcal * fit.factors[k]), dishId: p.dishId, cost: Math.round(p.cost * fit.factors[k]), portion: fit.factors[k], sides: p.sides })) });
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
    const order = (s: string) => ORDER.indexOf(s);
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
    if ((await this.bad(uid)).has(d.id)) throw new BadRequestException('This dish is on your avoid list');
    const sides = sidesFor(m.slot, d.id, d.kcal);
    return this.db.meal.update({ where: { id }, data: { dishId: d.id, title: d.name.en, kcal: Math.round((d.kcal + sides.reduce((s, x) => s + x.kcal, 0)) * m.portion), cost: Math.round((d.price ?? 0) * m.portion), sides: sides.map(({ foodId, grams }) => ({ foodId, grams })) } });
  }

  // ---- M48 (Part F.2): the diet chart ---------------------------------------------------------------------------------

  private async savePrefs(uid: string, next: DietPrefs) {
    const key = { userId_code: { userId: uid, code: 'DIET_PREFS' } };
    await this.db.userBadgeContext.upsert({ where: key, create: { userId: uid, code: 'DIET_PREFS', context: next }, update: { context: next } });
  }
  private mealView(m: { id: string; slot: string; dishId: string | null; title: string; kcal: number | null; cost: number | null; portion: number; hungry: boolean | null; sides?: unknown }, k: { list: (DishIn & { name: L; image?: string | null })[]; foods: Map<string, Food> }, person: Person, hide: boolean, time: string | null, cfg: Record<string, number>) {
    const base = k.list.find((x) => x.id === m.dishId);
    const sides = (Array.isArray(m.sides) ? m.sides : []) as { foodId: string; grams: number }[];
    const d = base ? { ...base, components: [...base.components, ...sides], name: sides.length ? { en: `${base.name.en} with ${sides.map((x) => k.foods.get(x.foodId)?.name?.en ?? '').join(', ').toLowerCase()}`, bn: `${base.name.bn}, ${sides.map((x) => k.foods.get(x.foodId)?.name?.bn ?? '').join(', ')}` } : base.name } : undefined;
    const n: Nut = d ? scale(nutrientsOf(d.components.map((c) => ({ per100g: k.foods.get(c.foodId)?.per100g ?? {}, grams: c.grams }))), m.portion) : { kcal: m.kcal ?? 0 };
    const main = d ? d.components.slice().sort((a, b) => b.grams - a.grams)[0] : null;
    const group = main ? k.foods.get(main.foodId)?.group ?? 'DISH' : 'DISH';
    const live = !!d?.components.some((c) => /doi|yogurt|curd/.test(c.foodId));
    const highGi = !!d?.components.some((c) => c.grams >= 60 && k.foods.get(c.foodId)?.gi === 'HIGH');
    const benefits = d ? benefitTags(n, { gi: highGi ? 'HIGH' : null, group, live }, cfg) : [];
    const v = d ? dishVerdict(d, k.foods, person) : { verdict: 'OK' as const, reasons: [] };
    return {
      id: m.id, slot: m.slot, time, dishId: m.dishId, name: d?.name ?? { en: m.title, bn: m.title }, portion: d ? portionLabel(d, m.portion, k.foods) : null, factor: m.portion,
      kcal: hide ? null : Math.round(n.kcal ?? m.kcal ?? 0), cost: m.cost ?? 0, group, image: base?.image ?? null, hungry: m.hungry,
      nutrients: hide ? null : n, benefits: benefits.slice(0, 3).map((b) => ({ key: b.key, label: b.label, icon: b.icon })),
      note: v.verdict === 'LIMIT' ? v.reasons[0]?.text ?? null : null,
      ingredients: d ? d.components.map((c) => ({ id: c.foodId, name: k.foods.get(c.foodId)?.name ?? { en: c.foodId, bn: c.foodId }, grams: Math.round(c.grams * m.portion) })) : [],
      _n: n,
    };
  }
  private async benefitCfg() { return (((await this.db.appConfig.findUnique({ where: { key: 'nutrition' } }))?.value ?? {}) as any).benefits ?? {}; }

  /** Today's plate: targets as rings, each meal with its portion, time and benefit chips, water, and why it fits this person. */
  @Feature('food.chart') @Get('chart') async chart(@Uid() uid: string, @Query('date') dateQ?: string) {
    const today = await this.p2.today(uid);
    const date = dateQ ?? today;
    const prefs = await this.prefs(uid);
    const hp = await this.db.healthProfile.findUnique({ where: { userId: uid }, select: { doctorDietEnc: true } });
    const doctorDiet = dec(hp?.doctorDietEnc) || null;
    let rows = await this.db.meal.findMany({ where: { userId: uid, planned: true, date: toDate(date) } });
    if (!rows.length && date >= today) { await this.build(uid, date, 1, prefs); rows = await this.db.meal.findMany({ where: { userId: uid, planned: true, date: toDate(date) } }); }
    const safe = await this.safety(uid);
    // The safety check runs again on what is stored: a condition added after the plan was made replaces unsafe meals at once.
    if (rows.some((r) => r.dishId && safe.bad.has(r.dishId)) && date >= today) { await this.build(uid, date, 1, prefs); rows = await this.db.meal.findMany({ where: { userId: uid, planned: true, date: toDate(date) } }); }
    const [t, prof, water, tasks, cfg, why] = await Promise.all([
      this.target(safe.person, uid), this.db.profile.findUnique({ where: { userId: uid } }), this.db.waterLog.findUnique({ where: { userId_date: { userId: uid, date: toDate(date) } } }),
      this.days.tasks(uid, date), this.benefitCfg(), this.db.userBadgeContext.findUnique({ where: { userId_code: { userId: uid, code: 'DIET_WHY' } } }),
    ]);
    const a = anchorsOf((prof ?? {}) as any);
    const times: Record<string, string> = { [MID]: hhmm(Math.round((a.BREAKFAST + ((a.LUNCH - a.BREAKFAST + 1440) % 1440) / 2) / 5) * 5 % 1440), [B]: hhmm(a.BREAKFAST), [LU]: hhmm(a.LUNCH), [S]: hhmm(Math.round((a.LUNCH + ((a.DINNER - a.LUNCH + 1440) % 1440) / 2) / 5) * 5 % 1440), [D]: hhmm(a.DINNER) };
    const hide = t.hideNumbers;
    const meals = rows.sort((x, y) => ORDER.indexOf(x.slot) - ORDER.indexOf(y.slot)).map((m) => this.mealView(m, safe, safe.person, hide, times[m.slot] ?? null, cfg));
    const total = sum(meals.map((m) => m._n));
    const doneSlots = new Set(tasks.filter((x: any) => String(x.source ?? '').startsWith('meal:') && ['DONE', 'DONE_LATE'].includes(x.status)).map((x: any) => String(x.source).slice(5)));
    const eaten = sum(meals.filter((m) => doneSlots.has(m.slot)).map((m) => m._n));
    const lunch = meals.find((m) => m.slot === LU) ?? meals[0];
    const plate = lunch ? this.plate(lunch.ingredients, safe.foods) : null;
    const ctx = (why?.context ?? {}) as { week?: string; text?: L; sig?: string };
    const sig = [...safe.person.conditions].sort().join(',') + '|' + t.kcal;
    const week = addDays(date, -((toDate(date).getUTCDay() + 1) % 7));
    if ((ctx.week !== week || ctx.sig !== sig) && !doctorDiet) void this.explain(uid, safe.person, t, meals.map((m) => m.name.bn), week, sig).catch(() => undefined);
    return {
      date, today, hideNumbers: hide, known: t.known, doctorDiet,
      targets: hide ? null : { kcal: t.kcal, protein: t.protein, carb: t.carb, fat: t.fat, fibre: t.fibre },
      planned: hide ? null : { kcal: Math.round(total.kcal ?? 0), protein: Math.round(total.protein ?? 0), carb: Math.round(total.carb ?? 0), fat: Math.round(total.fat ?? 0) },
      eaten: hide ? null : { kcal: Math.round(eaten.kcal ?? 0), protein: Math.round(eaten.protein ?? 0), carb: Math.round(eaten.carb ?? 0), fat: Math.round(eaten.fat ?? 0) },
      within: Math.abs((total.kcal ?? 0) - t.kcal) <= t.kcal * 0.1,
      water: { glasses: water?.glasses ?? 0, goal: water?.goal ?? t.water },
      summary: ctx.week === week && ctx.sig === sig && ctx.text ? ctx.text : whyLine(safe.person, t), fromAi: ctx.week === week && ctx.sig === sig && !!ctx.text,
      meals: meals.map(({ _n, ...m }) => ({ ...m, done: doneSlots.has(m.slot) })), plate, avoid: avoidList(safe.person), note: NOTE, prefs,
    };
  }
  /** "My plate": the share of lunch by weight that is vegetables, protein food and rice or roti. */
  private plate(ings: { id: string; grams: number }[], foods: Map<string, Food>) {
    let veg = 0, pro = 0, carb = 0;
    for (const i of ings) {
      const g = foods.get(i.id)?.group ?? '';
      if (['VEGETABLE', 'LEAFY', 'FRUIT'].includes(g)) veg += i.grams;
      else if (['FISH', 'MEAT', 'EGG_DAIRY', 'PULSE', 'NUT'].includes(g)) pro += i.grams;
      else if (g === 'GRAIN') carb += i.grams;
    }
    const all = veg + pro + carb || 1;
    return { veg: Math.round((veg / all) * 100), protein: Math.round((pro / all) * 100), carb: Math.round((carb / all) * 100), ideal: { veg: 50, protein: 25, carb: 25 } };
  }
  /** F.2 step 5: the AI writes the warm two-line reason from facts the rules already decided. It cannot change the chart. */
  private async explain(uid: string, p: Person, t: Targets, meals: string[], week: string, sig: string) {
    if (!(await this.ai.ready())) return;
    const facts = `Conditions: ${[...p.conditions].join(', ') || 'none'}. Pregnant: ${p.pregnant}. Goal: ${p.goal}. Daily target ${t.kcal} kcal, protein ${t.protein} g. Today's meals: ${meals.join('; ')}.`;
    const out = await this.ai.ask<{ en: string; bn: string }>({
      system: 'You are a caring Bangladeshi nutrition coach inside the DayScore app. Write why this diet chart suits the person, in at most two short warm sentences, in English and in Bangla. Use only the facts given. Never promise a cure or a result, never name a medicine or dose, never use the words cure or guaranteed.',
      text: facts, maxTokens: 400, schema: { type: 'object', properties: { en: { type: 'string' }, bn: { type: 'string' } }, required: ['en', 'bn'], additionalProperties: false },
    });
    if (!out?.en || !out?.bn || /cure|guarantee|নিরাময়|গ্যারান্টি/i.test(out.en + out.bn)) return;
    const key = { userId_code: { userId: uid, code: 'DIET_WHY' } };
    await this.db.userBadgeContext.upsert({ where: key, create: { userId: uid, code: 'DIET_WHY', context: { week, sig, text: out } }, update: { context: { week, sig, text: out } } });
  }

  /** "What your body gets this week": nutrient bars against targets, foods that help each goal, and better swaps. */
  /** The week on one page for the fridge: seven days, each meal with its portion. No calories when numbers are hidden. */
  @Feature('food.chart') @Get('chart/print') async chartPrint(@Uid() uid: string) {
    const w = await this.week(uid);
    const safe = await this.safety(uid);
    const [t, cfg, user] = await Promise.all([this.target(safe.person, uid), this.benefitCfg(), this.db.user.findUnique({ where: { id: uid }, select: { name: true, nickname: true } })]);
    const rows = await this.db.meal.findMany({ where: { userId: uid, planned: true, date: { gte: toDate(w.from), lte: toDate(addDays(w.from, 6)) } } });
    const days = Array.from({ length: 7 }, (_, i) => addDays(w.from, i)).map((date) => ({
      date,
      meals: rows.filter((r) => dstr(r.date) === date).sort((x, y) => ORDER.indexOf(x.slot) - ORDER.indexOf(y.slot)).map((r) => {
        const v = this.mealView(r, safe, safe.person, t.hideNumbers, null, cfg);
        return { slot: v.slot, name: v.name, portion: v.portion, kcal: v.kcal };
      }),
    }));
    return { from: w.from, to: addDays(w.from, 6), name: user?.nickname || user?.name || '', hideNumbers: t.hideNumbers, kcal: t.hideNumbers ? null : t.kcal, slots: ORDER.filter((sl) => rows.some((r) => r.slot === sl)), days };
  }

  @Feature('food.chart') @Get('chart/week') async chartWeek(@Uid() uid: string) {
    const w = await this.week(uid);
    const safe = await this.safety(uid);
    const [t, cfg] = await Promise.all([this.target(safe.person, uid), this.benefitCfg()]);
    const rows = await this.db.meal.findMany({ where: { userId: uid, planned: true, date: { gte: toDate(w.from), lte: toDate(addDays(w.from, 6)) } } });
    const byDay = new Map<string, Nut[]>();
    const goals = new Map<string, { label: L; icon: string; foods: Map<string, L> }>();
    for (const r of rows) {
      const v = this.mealView(r, safe, safe.person, false, null, cfg);
      byDay.set(dstr(r.date), [...(byDay.get(dstr(r.date)) ?? []), v._n]);
      const d = safe.list.find((x) => x.id === r.dishId);
      for (const c of d?.components ?? []) {
        const f = safe.foods.get(c.foodId);
        if (!f || c.grams < 30) continue;
        for (const b of benefitTags(scale(f.per100g, (c.grams * r.portion) / 100), { gi: f.gi, group: f.group, live: /doi|yogurt|curd/.test(f.id) }, cfg)) {
          const g = goals.get(b.key) ?? { label: b.label, icon: b.icon, foods: new Map<string, L>() };
          if (f.name) g.foods.set(f.id, f.name);
          goals.set(b.key, g);
        }
      }
    }
    const order = ['eyes', 'full', 'energy', 'sugar', 'iron', 'bones', 'heart', 'digestion', 'immunity', 'skin'];
    return {
      from: w.from, hideNumbers: t.hideNumbers, bars: weekBars([...byDay.values()].map((d) => sum(d)), t),
      goals: order.filter((k) => goals.has(k)).map((k) => ({ key: k, label: goals.get(k)!.label, icon: goals.get(k)!.icon, foods: [...goals.get(k)!.foods.values()].slice(0, 4) })),
      swaps: avoidList(safe.person), days: w.days.map((d) => ({ date: d.date, kcal: t.hideNumbers ? null : d.kcal, meals: d.meals.map((m) => ({ id: m.id, slot: m.slot, name: m.name, dishId: m.dishId })) })), note: NOTE,
    };
  }

  /** One-screen explainer behind a benefit chip: the nutrient amount in this meal, what it does, and the source. */
  @Feature('food.chart') @Get('chart/meals/:id') async mealDetail(@Uid() uid: string, @Param('id') id: string) {
    const m = await this.db.meal.findFirst({ where: { id, userId: uid } });
    if (!m) throw new NotFoundException('Meal not found');
    const safe = await this.safety(uid);
    const [t, cfg] = await Promise.all([this.target(safe.person, uid), this.benefitCfg()]);
    const v = this.mealView(m, safe, safe.person, t.hideNumbers, null, cfg);
    const d = safe.list.find((x) => x.id === m.dishId);
    const main = d ? d.components.slice().sort((a, b) => b.grams - a.grams)[0] : null;
    const benefits = benefitTags(v._n, { group: main ? safe.foods.get(main.foodId)?.group : 'DISH', live: !!d?.components.some((c) => /doi|yogurt|curd/.test(c.foodId)) }, cfg);
    const { _n, ...view } = v;
    return { ...view, benefits, why: whyLine(safe.person, t), note: NOTE };
  }

  /** One tap after a meal: "were you still hungry?" feeds next week's chart. */
  @Feature('food.chart') @Post('chart/meals/:id/hungry') async hungry(@Uid() uid: string, @Param('id') id: string, @Body() b: { hungry: boolean }) {
    const r = await this.db.meal.updateMany({ where: { id, userId: uid }, data: { hungry: !!b?.hungry } });
    if (!r.count) throw new NotFoundException('Meal not found');
    return { ok: true };
  }

  /**
   * F.2.6: "less fish, more egg" in the person's own words. The AI only turns the sentence into food kinds from a fixed
   * list; the chart is then rebuilt by the rules and passes the same safety check. Without an AI key, plain words work.
   */
  @Feature('food.chart') @Post('chart/ask') async ask(@Uid() uid: string, @Body() b: { text: string }) {
    const text = String(b?.text ?? '').trim().slice(0, 300);
    if (!text) throw new BadRequestException('Tell me what to change');
    const cur = await this.prefs(uid);
    let change = wordsToChange(text);
    if (!change.more.length && !change.less.length && !change.none.length && (await this.ai.ready())) {
      const out = await this.ai.ask<{ more: string[]; less: string[]; none: string[] }>({
        system: `Turn the user's request about their diet chart into food kinds. Allowed kinds: ${TAGS.join(', ')}. "more" = wants more of it, "less" = wants less, "none" = wants none at all. Use only the allowed kinds; leave a list empty when nothing fits. Ignore anything that is not about food kinds.`,
        text, maxTokens: 200, schema: { type: 'object', properties: { more: { type: 'array', items: { type: 'string' } }, less: { type: 'array', items: { type: 'string' } }, none: { type: 'array', items: { type: 'string' } } }, required: ['more', 'less', 'none'], additionalProperties: false },
      });
      if (out) change = { more: out.more ?? [], less: out.less ?? [], none: out.none ?? [] };
    }
    const okTag = (x: string) => (TAGS as string[]).includes(x);
    const more = change.more.filter(okTag), less = change.less.filter(okTag), none = change.none.filter(okTag);
    if (!more.length && !less.length && !none.length) return { changed: false, message: { en: 'I could not tell which food to change. Try "less fish, more egg".', bn: 'কোন খাবার বদলাব বুঝতে পারিনি। লিখুন: "মাছ কম, ডিম বেশি"।' } };
    const AV: Record<string, string> = { BEEF: 'BEEF', SHRIMP: 'SHRIMP', DAIRY: 'DAIRY', OILY: 'OILY' };
    const next: DietPrefs = {
      ...cur,
      more: [...new Set([...(cur.more ?? []).filter((x) => !less.includes(x) && !none.includes(x)), ...more])],
      less: [...new Set([...(cur.less ?? []).filter((x) => !more.includes(x)), ...less, ...none.filter((x) => !AV[x])])],
      avoid: [...new Set([...cur.avoid.filter((x) => !more.includes(x)), ...none.filter((x) => AV[x]).map((x) => AV[x])])],
    };
    await this.savePrefs(uid, next);
    const today = await this.p2.today(uid);
    await this.build(uid, today, 7, next);
    return { changed: true, more, less, none, message: { en: 'Done. Your chart is rebuilt and checked again.', bn: 'হয়ে গেছে। চার্ট নতুন করে সাজিয়ে আবার যাচাই করা হয়েছে।' } };
  }

  /** F.2.7: a diet from the person's own doctor or dietitian replaces the AI chart. Empty text brings the chart back. */
  @Feature('food.chart') @Put('doctor-diet') async doctorDiet(@Uid() uid: string, @Body() b: { text?: string; allows?: string[] }) {
    const data: Record<string, unknown> = {};
    if (typeof b?.text === 'string') data.doctorDietEnc = b.text.trim() ? enc(b.text.trim().slice(0, 4000)) : null;
    if (Array.isArray(b?.allows)) data.doctorAllows = b.allows.map(String).slice(0, 50);
    await this.db.healthProfile.upsert({ where: { userId: uid }, create: { userId: uid, ...data }, update: data });
    return { ok: true };
  }

  /** F.2b "Can I eat this?": allowed, small portion or avoid for this person, with the reason, benefit tags and a better swap. */
  @Feature('food.check') @Get('check') async check(@Uid() uid: string, @Query('q') q = '') {
    const term = q.trim();
    if (term.length < 2) return [];
    const [person, cfg] = await Promise.all([this.p2.person(uid), this.benefitCfg()]);
    const low = term.toLowerCase();
    const rows = await this.db.foodItem.findMany({
      where: { status: 'PUBLISHED', OR: [{ id: { contains: low.replace(/\s+/g, '-') } }, { synonyms: { has: low } }, { name: { path: ['en'], string_contains: term } }, { name: { path: ['bn'], string_contains: term } }] },
      take: 25, orderBy: { id: 'asc' },
    });
    const swaps = avoidList(person);
    return rows.map((f) => {
      const food = f as unknown as Food;
      const v = foodVerdict(food, person);
      const portion = ((f.portions as any[]) ?? [])[0] ?? { grams: 100, label: { en: '100 g', bn: '১০০ গ্রাম' } };
      const swap = v.verdict === 'AVOID' || v.verdict === 'LIMIT' ? swaps.find((s) => v.reasons.some((r) => r.code === s.code)) ?? swaps[0] ?? null : null;
      return {
        id: f.id, name: f.name, group: f.group, verdict: v.verdict === 'GOOD' ? 'OK' : v.verdict, good: v.verdict === 'GOOD', reasons: v.reasons.map((r) => r.text).slice(0, 3),
        portion: v.verdict === 'LIMIT' ? portion.label : null,
        benefits: v.verdict === 'AVOID' ? [] : benefitTags(scale(food.per100g, portion.grams / 100), { gi: f.gi, group: f.group, live: /doi|yogurt|curd/.test(f.id) }, cfg).slice(0, 3).map((b) => ({ key: b.key, label: b.label, icon: b.icon })),
        swap: swap ? swap.swap : null,
      };
    });
  }

  /** The written rule set for each of the person's conditions: eat more, limit, avoid, cooking, monitoring, red flags, sources. */
  @Feature('food.chart') @Get('rules') async rules(@Uid() uid: string) {
    const { set } = await this.p2.conditions(uid);
    const rows = await this.db.conditionRule.findMany({ where: { condition: { in: [...set] }, status: 'PUBLISHED' } });
    return rows.filter((r) => (r.food as any)?.detail).map((r) => ({ condition: r.condition, title: r.title, ...((r.food as any).detail as object), redFlags: r.redFlags, doctorWhen: r.doctorWhen, sources: r.sources }));
  }
}

/** Plain-word reading of "less fish, more egg" in English and Bangla, used before (and without) the AI. */
export function wordsToChange(text: string): { more: string[]; less: string[]; none: string[] } {
  const KIND: [RegExp, Tag][] = [[/fish|মাছ/i, 'FISH'], [/egg|ডিম/i, 'EGG'], [/chicken|মুরগি/i, 'CHICKEN'], [/beef|গরু/i, 'BEEF'], [/mutton|খাসি/i, 'MUTTON'], [/rice|ভাত/i, 'RICE'], [/roti|ruti|রুটি/i, 'RUTI'], [/dal|ডাল/i, 'DAL'], [/veg|সবজি|শাক/i, 'VEG'], [/shrimp|prawn|চিংড়ি/i, 'SHRIMP'], [/milk|dairy|দুধ|দই/i, 'DAIRY'], [/oil|fried|তেল|ভাজা/i, 'OILY']];
  const out = { more: [] as string[], less: [] as string[], none: [] as string[] };
  for (const part of text.split(/[,;।.]| and | আর | এবং /i)) {
    const kind = KIND.find(([re]) => re.test(part))?.[1];
    if (!kind) continue;
    if (/\b(no|without|stop|remove)\b|বাদ|না(?![ম-য])|ছাড়া/i.test(part)) out.none.push(kind);
    else if (/less|fewer|reduce|কম/i.test(part)) out.less.push(kind);
    else if (/more|extra|add|বেশি|বাড়া/i.test(part)) out.more.push(kind);
  }
  return out;
}

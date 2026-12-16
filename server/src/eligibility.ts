/**
 * Master Prompt Part K.4: each person sees only what fits them. One check, used by the feature map (so the app hides
 * whole modules), by content lists and search on the server, and by the plan builder. The default rules below are the
 * Part K.4 table; admins can override any key in AppConfig `eligibility.rules` ({ [featureKey]: Audience }).
 */

export type Sex = 'FEMALE' | 'MALE' | null;
export type Who = {
  sex: Sex; ageBand?: string | null; age?: number | null; pregnant?: boolean; postpartum?: boolean; hasChildren?: boolean;
  religion?: string | null; conditions?: string[]; eatingDisorder?: boolean;
};
export type Audience = {
  /** Only this sex. A person who chose "prefer not to say" only gets it by turning it on (optIn). */
  sex?: 'FEMALE' | 'MALE';
  /** Needs one of these life stages (PREGNANT, POSTPARTUM). */
  lifeStage?: string[];
  children?: boolean;
  religions?: string[];
  conditions?: string[];
  adultsOnly?: boolean;
  /** Turned on by the person themselves (settings.optIn[key]) even when the sex is unknown. */
  optIn?: boolean;
};

/** Part K.4 default table, by feature key prefix (longest prefix wins). */
export const DEFAULT_RULES: Record<string, Audience> = {
  'health.cycle': { sex: 'FEMALE', optIn: true },
  pregnancy: { sex: 'FEMALE', lifeStage: ['PREGNANT', 'POSTPARTUM'] },
  postpartum: { sex: 'FEMALE', lifeStage: ['POSTPARTUM'] },
  'fitness.women': { sex: 'FEMALE', optIn: true },
  'health.men': { sex: 'MALE', optIn: true },
  kids: { children: true },
  'kids.profiles': {},
  'fitness.kids': { children: true },
  'health.calories': { adultsOnly: true },
  // Faith mapping: Islamic tools show only to a person whose faith is Islam (or who has not chosen a faith yet).
  'faith.quran': { religions: ['ISLAM'] },
  'faith.quran.plans': {},
  'faith.qibla': { religions: ['ISLAM'] },
  'faith.prayerTimes': { religions: ['ISLAM'] },
  'faith.hajjUmrah': { religions: ['ISLAM'] },
  'faith.pilgrimage': { religions: ['ISLAM'] },
  'faith.qadaPrayer': { religions: ['ISLAM'] },
  'faith.hadith': { religions: ['ISLAM'] },
  'faith.adhkar': { religions: ['ISLAM'] },
  'money.zakat': { religions: ['ISLAM'] },
};

export function ruleFor(key: string, rules: Record<string, Audience> = DEFAULT_RULES): Audience | null {
  let best: string | null = null;
  for (const k of Object.keys(rules)) if ((key === k || key.startsWith(`${k}.`)) && (!best || k.length > best.length)) best = k;
  return best ? rules[best] : null;
}

const UNDER_18 = new Set(['13-17', '<18', 'TEEN', 'UNDER_18']);
const minor = (w: Who) => (w.age != null ? w.age < 18 : UNDER_18.has(String(w.ageBand ?? '')));

/** True when the audience fits the person. */
export function fits(w: Who, a: Audience | null | undefined, optedIn = false): boolean {
  if (!a) return true;
  if (a.sex && w.sex !== a.sex) {
    if (!(a.optIn && w.sex == null && optedIn)) return false;
  }
  if (a.lifeStage?.length && !a.lifeStage.some((s) => (s === 'PREGNANT' && w.pregnant) || (s === 'POSTPARTUM' && w.postpartum))) return false;
  if (a.children && !w.hasChildren) return false;
  // No faith chosen yet (null) keeps everything; a chosen faith only sees its own tools.
  if (a.religions?.length && w.religion != null && !a.religions.includes(w.religion)) return false;
  if (a.conditions?.length && !a.conditions.some((c) => w.conditions?.includes(c))) return false;
  if (a.adultsOnly && (minor(w) || w.eatingDisorder)) return false;
  return true;
}

/** Feature-key check used by the feature map. */
export function eligible(key: string, w: Who | null | undefined, rules?: Record<string, Audience>, optIn: Record<string, boolean> = {}) {
  if (!w) return true;
  return fits(w, ruleFor(key, rules), !!optIn[key] || Object.keys(optIn).some((k) => optIn[k] && key.startsWith(`${k}.`)));
}

/** Content rows without their own audience get one from their words (women's, men's and pregnancy items). */
const FEMALE_WORDS = /\bwomen|women'?s|নারীদের|pelvic|prenatal|postnatal|pregnan|period|menstru|\bcycle\b|pcos|breastfeed|গর্ভ|মাসিক|পিরিয়ড|প্রসব|স্তন্যদান/i;
const MALE_WORDS = /prostate|men'?s health|পুরুষের স্বাস্থ্য/i;
export function audienceOfText(text: string): Audience | null {
  if (FEMALE_WORDS.test(text)) return { sex: 'FEMALE', optIn: true };
  if (MALE_WORDS.test(text)) return { sex: 'MALE', optIn: true };
  return null;
}

/** Keeps the rows that fit; [text] gives the words to read when a row carries no audience. */
export function keepFitting<T>(w: Who | null, rows: T[], text: (r: T) => string, audience?: (r: T) => Audience | null | undefined): T[] {
  if (!w) return rows;
  return rows.filter((r) => fits(w, audience?.(r) ?? audienceOfText(text(r))));
}

/** Loads the person's eligibility facts. */
export async function whoOf(db: any, userId: string): Promise<Who> {
  const [hp, profile, kids] = await Promise.all([
    db.healthProfile.findUnique({ where: { userId }, select: { sex: true, ageBand: true, pregnancy: true, conditions: true, edFlag: true } }).catch(() => null),
    db.profile.findUnique({ where: { userId }, select: { religionCode: true, settings: true } }).catch(() => null),
    db.childProfile.count({ where: { parentUserId: userId } }).catch(() => 0),
  ]);
  const s = (profile?.settings ?? {}) as { gender?: string; hasChildren?: boolean; eatingDisorder?: boolean };
  const sex: Sex = hp?.sex === 'FEMALE' || hp?.sex === 'MALE' ? hp.sex : s.gender === 'FEMALE' || s.gender === 'MALE' ? (s.gender as Sex) : null;
  const preg = String(hp?.pregnancy ?? 'NO').toUpperCase();
  return {
    sex, ageBand: hp?.ageBand ?? null, pregnant: sex === 'FEMALE' && preg === 'PREGNANT',
    postpartum: sex === 'FEMALE' && ['POSTPARTUM', 'BREASTFEEDING'].includes(preg), hasChildren: kids > 0 || !!s.hasChildren,
    religion: profile?.religionCode ?? null, conditions: hp?.conditions ?? [], eatingDisorder: !!s.eatingDisorder || !!hp?.edFlag,
  };
}

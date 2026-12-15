/**
 * Festival accents (Master Part H.3: "festivals change the plan and the theme accents for those days"). Pure code.
 * A festival day gives Home a greeting line and one accent colour for that day. Days of mourning or remembrance are
 * marked SOLEMN: the app shows a quiet line and no festive colour. All values are the admin setting `festival.accents`.
 */
export type L2 = { en: string; bn: string };
export type Accent = { accent?: string; icon?: string; tone?: 'JOY' | 'SOLEMN'; greeting: L2 };
export type FestRow = { id: string; religionCode: string | null; title: unknown; date: Date; endDate: Date | null; kind: string };
export type FestivalToday = { id: string; slug: string; title: L2; greeting: L2; accent: string | null; icon: string; solemn: boolean; day: number; days: number };

const g = (en: string, bn: string): L2 => ({ en, bn });
/** Keyed by the festival id without its year (eid-fitr-2027 → eid-fitr). */
export const FESTIVAL_ACCENTS: Record<string, Accent> = {
  'ramadan': { accent: '#C8962E', icon: 'moon-star', greeting: g('Ramadan Mubarak', 'রমজান মোবারক') },
  'eid-fitr': { accent: '#D4A017', icon: 'moon-star', greeting: g('Eid Mubarak', 'ঈদ মোবারক') },
  'eid-adha': { accent: '#D4A017', icon: 'moon-star', greeting: g('Eid Mubarak', 'ঈদ মোবারক') },
  'mawlid': { accent: '#2E9E6B', icon: 'sparkles', greeting: g('Blessings of Eid-e-Miladunnabi', 'ঈদে মিলাদুন্নবীর শুভেচ্ছা') },
  'shab-e-barat': { accent: '#5B6FD6', icon: 'moon', greeting: g('A blessed Shab-e-Barat', 'পবিত্র শবে বরাত') },
  'shab-e-meraj': { accent: '#5B6FD6', icon: 'moon', greeting: g('A blessed Shab-e-Meraj', 'পবিত্র শবে মেরাজ') },
  'qadr': { accent: '#5B6FD6', icon: 'moon-star', greeting: g('A blessed Laylatul Qadr', 'পবিত্র শবে কদর') },
  'ashura': { tone: 'SOLEMN', icon: 'moon', greeting: g('The day of Ashura', 'পবিত্র আশুরা') },
  'durga-puja': { accent: '#D93B2B', icon: 'flower-2', greeting: g('Happy Durga Puja', 'শারদীয় দুর্গাপূজার শুভেচ্ছা') },
  'janmashtami': { accent: '#2F6FD8', icon: 'flower-2', greeting: g('Happy Janmashtami', 'শুভ জন্মাষ্টমী') },
  'buddha-purnima': { accent: '#E08A1E', icon: 'sun', greeting: g('Happy Buddha Purnima', 'শুভ বুদ্ধ পূর্ণিমা') },
  'christmas': { accent: '#C62828', icon: 'star', greeting: g('Merry Christmas', 'শুভ বড়দিন') },
  'easter': { accent: '#8E5BD6', icon: 'sunrise', greeting: g('Happy Easter', 'শুভ ইস্টার সানডে') },
  'boishakh': { accent: '#D93B2B', icon: 'sun', greeting: g('Shubho Noboborsho', 'শুভ নববর্ষ') },
  'victory': { accent: '#D93B2B', icon: 'flag', greeting: g('Victory Day greetings', 'মহান বিজয় দিবসের শুভেচ্ছা') },
  'independence': { accent: '#D93B2B', icon: 'flag', greeting: g('Independence Day greetings', 'মহান স্বাধীনতা দিবসের শুভেচ্ছা') },
  'language': { tone: 'SOLEMN', icon: 'flower', greeting: g('In memory of the language martyrs', 'ভাষা শহীদদের প্রতি শ্রদ্ধা') },
};

export const slugOf = (id: string) => id.replace(/-\d{4}$/, '');
const HEX = /^#[0-9a-fA-F]{6}$/;
const names = (v: unknown): L2 => { const o = (v ?? {}) as Record<string, string>; const en = o.en ?? o.bn ?? ''; return { en, bn: o.bn ?? en }; };
const dayNo = (d: Date) => Math.round(d.getTime() / 86_400_000);
const RANK: Record<string, number> = { FESTIVAL: 0, NIGHT: 1, DAY: 1, NATIONAL: 2, SEASON: 3 };

/**
 * The festival that colours today for this person: their own faith's festival first, then a national day, and a long
 * season (Ramadan) only when nothing else falls on the day. A festival of another faith is never used.
 */
export function festivalToday(rows: FestRow[], religion: string | null | undefined, today: string, cfg: Record<string, Accent> = FESTIVAL_ACCENTS): FestivalToday | null {
  const t = dayNo(new Date(today + 'T00:00:00Z'));
  const on = rows.filter((f) => (!f.religionCode || f.religionCode === religion) && dayNo(f.date) <= t && t <= dayNo(f.endDate ?? f.date) && cfg[slugOf(f.id)]?.greeting)
    .sort((a, b) => (RANK[a.kind] ?? 9) - (RANK[b.kind] ?? 9) || a.id.localeCompare(b.id));
  const f = on[0];
  if (!f) return null;
  const a = cfg[slugOf(f.id)];
  const solemn = a.tone === 'SOLEMN';
  return {
    id: f.id, slug: slugOf(f.id), title: names(f.title), greeting: names(a.greeting), accent: !solemn && HEX.test(a.accent ?? '') ? a.accent!.toUpperCase() : null,
    icon: /^[a-z0-9-]{1,30}$/.test(a.icon ?? '') ? a.icon! : 'sparkles', solemn, day: t - dayNo(f.date) + 1, days: dayNo(f.endDate ?? f.date) - dayNo(f.date) + 1,
  };
}

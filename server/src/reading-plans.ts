/**
 * Reading plans for the Gita, the Dhammapada and the Gospels (Master Part H.3, Part J 14.3). Only references are kept
 * here (chapter numbers and their traditional names): the person reads from their own book, so no scripture text or
 * translation is shipped. Pure code, no database.
 */
export type L2 = { en: string; bn: string };
export type PlanUnits = { kind?: string; perDay?: number; total?: number; list?: L2[] };

const bnNum = (n: number) => String(n).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[Number(d)]);

const GITA: [string, string][] = [
  ['Arjuna Vishada Yoga', 'অর্জুনবিষাদযোগ'], ['Sankhya Yoga', 'সাংখ্যযোগ'], ['Karma Yoga', 'কর্মযোগ'], ['Jnana Karma Sannyasa Yoga', 'জ্ঞানকর্মসন্ন্যাসযোগ'],
  ['Karma Sannyasa Yoga', 'কর্মসন্ন্যাসযোগ'], ['Dhyana Yoga', 'ধ্যানযোগ'], ['Jnana Vijnana Yoga', 'জ্ঞানবিজ্ঞানযোগ'], ['Akshara Brahma Yoga', 'অক্ষরব্রহ্মযোগ'],
  ['Raja Vidya Raja Guhya Yoga', 'রাজবিদ্যারাজগুহ্যযোগ'], ['Vibhuti Yoga', 'বিভূতিযোগ'], ['Vishvarupa Darshana Yoga', 'বিশ্বরূপদর্শনযোগ'], ['Bhakti Yoga', 'ভক্তিযোগ'],
  ['Kshetra Kshetrajna Vibhaga Yoga', 'ক্ষেত্রক্ষেত্রজ্ঞবিভাগযোগ'], ['Gunatraya Vibhaga Yoga', 'গুণত্রয়বিভাগযোগ'], ['Purushottama Yoga', 'পুরুষোত্তমযোগ'],
  ['Daivasura Sampad Vibhaga Yoga', 'দৈবাসুরসম্পদবিভাগযোগ'], ['Shraddhatraya Vibhaga Yoga', 'শ্রদ্ধাত্রয়বিভাগযোগ'], ['Moksha Sannyasa Yoga', 'মোক্ষসন্ন্যাসযোগ'],
];
const DHAMMAPADA: [string, string][] = [
  ['The Pairs (Yamaka)', 'যমক বর্গ'], ['Heedfulness (Appamada)', 'অপ্রমাদ বর্গ'], ['The Mind (Citta)', 'চিত্ত বর্গ'], ['Flowers (Puppha)', 'পুষ্প বর্গ'], ['The Fool (Bala)', 'বাল বর্গ'],
  ['The Wise (Pandita)', 'পণ্ডিত বর্গ'], ['The Arahant', 'অর্হৎ বর্গ'], ['Thousands (Sahassa)', 'সহস্র বর্গ'], ['Evil (Papa)', 'পাপ বর্গ'], ['The Rod (Danda)', 'দণ্ড বর্গ'],
  ['Old Age (Jara)', 'জরা বর্গ'], ['The Self (Atta)', 'আত্ম বর্গ'], ['The World (Loka)', 'লোক বর্গ'], ['The Buddha', 'বুদ্ধ বর্গ'], ['Happiness (Sukha)', 'সুখ বর্গ'],
  ['Affection (Piya)', 'প্রিয় বর্গ'], ['Anger (Kodha)', 'ক্রোধ বর্গ'], ['Impurity (Mala)', 'মল বর্গ'], ['The Just (Dhammattha)', 'ধর্মস্থ বর্গ'], ['The Path (Magga)', 'মার্গ বর্গ'],
  ['Miscellaneous (Pakinnaka)', 'প্রকীর্ণক বর্গ'], ['Hell (Niraya)', 'নিরয় বর্গ'], ['The Elephant (Naga)', 'নাগ বর্গ'], ['Craving (Tanha)', 'তৃষ্ণা বর্গ'], ['The Monk (Bhikkhu)', 'ভিক্ষু বর্গ'],
  ['The Brahmin (Brahmana)', 'ব্রাহ্মণ বর্গ'],
];
const GOSPELS: [string, string, number][] = [['Matthew', 'মথি', 28], ['Mark', 'মার্ক', 16], ['Luke', 'লূক', 24], ['John', 'যোহন', 21]];
/** Luke in 30 days: 24 chapters, the six longest read over two days. [chapter, last verse of the first half, last verse]. */
const LUKE_SPLIT: Record<number, [number, number]> = { 1: [38, 80], 9: [27, 62], 11: [28, 54], 12: [34, 59], 22: [38, 71], 23: [25, 56] };

const numbered = (rows: [string, string][], en: string, bn: string): L2[] => rows.map(([e, b], i) => ({ en: `${en} ${i + 1}: ${e}`, bn: `${bn} ${bnNum(i + 1)}: ${b}` }));
const gospels = (): L2[] => GOSPELS.flatMap(([e, b, n]) => Array.from({ length: n }, (_, i) => ({ en: `${e} ${i + 1}`, bn: `${b} ${bnNum(i + 1)}` })));
const luke30 = (): L2[] => Array.from({ length: 24 }, (_, i) => i + 1).flatMap((c) => {
  const s = LUKE_SPLIT[c];
  if (!s) return [{ en: `Luke ${c}`, bn: `লূক ${bnNum(c)}` }];
  return [{ en: `Luke ${c}:1-${s[0]}`, bn: `লূক ${bnNum(c)}:${bnNum(1)}-${bnNum(s[0])}` }, { en: `Luke ${c}:${s[0] + 1}-${s[1]}`, bn: `লূক ${bnNum(c)}:${bnNum(s[0] + 1)}-${bnNum(s[1])}` }];
});

const l = (en: string, bn: string): L2 => ({ en, bn });
/** Day-by-day lists for the plans of other faiths. The Quran plans keep their own page and juz logic. */
export const PLAN_LISTS: Record<string, () => L2[]> = {
  'gita-18': () => numbered(GITA, 'Chapter', 'অধ্যায়'),
  'dhammapada-26': () => numbered(DHAMMAPADA, 'Chapter', 'বর্গ'),
  'bible-gospels-90': gospels,
  'bible-luke-30': luke30,
};
/** Plans added with this work; the three older rows only get their day list filled in. */
export const NEW_PLANS = [
  { id: 'bible-luke-30', religionCode: 'CHRISTIANITY', title: l('The Gospel of Luke in 30 days', '৩০ দিনে লূকের সুসমাচার'), summary: l('One chapter a day; the six longest are read over two days.', 'দিনে এক অধ্যায়; সবচেয়ে বড় ছয়টি দুই দিনে।'), units: { kind: 'CHAPTER', perDay: 1, total: 30 }, days: 30, sortOrder: 4 },
];

/** What to read on day `dayIndex` (0-based). Null when the plan has no list (Quran plans) or is finished. */
export function portionFor(units: PlanUnits | null | undefined, dayIndex: number): L2 | null {
  const list = units?.list;
  if (!Array.isArray(list) || !list.length || dayIndex < 0 || dayIndex >= list.length) return null;
  return list[dayIndex];
}
export const planFinished = (days: number, dayIndex: number) => dayIndex >= days;
/** A person sees the plans of their own faith, plus any plan they already started. */
export function plansFor<T extends { id: string; religionCode: string }>(plans: T[], religionCode: string | null | undefined, startedIds: string[]): T[] {
  return plans.filter((p) => p.religionCode === religionCode || startedIds.includes(p.id));
}

/**
 * Voice entry (Part J 20: "one mic button: পানি খেলাম, ২০০ টাকা বাজার, আজ মন খারাপ → confirm card"). Pure code.
 * The phone turns speech into text; this turns one short line into one thing to save. Nothing is saved here: the app
 * shows the result as a card and the person confirms with one tap. No AI is used.
 */
import { Cat, guessCategory } from './own-lists';

export type Intent =
  | { kind: 'MONEY'; type: 'EXPENSE' | 'INCOME'; amount: number; note: string; categoryId: string | null }
  | { kind: 'WATER'; glasses: number }
  | { kind: 'MOOD'; mood: number }
  | { kind: 'SHOPPING'; title: string }
  | { kind: 'TODO'; title: string }
  | { kind: 'NOTE'; text: string };

const ONES: Record<string, number> = {
  এক: 1, একটা: 1, একটি: 1, দুই: 2, দু: 2, দুইটা: 2, দুটো: 2, তিন: 3, চার: 4, পাঁচ: 5, ছয়: 6, সাত: 7, আট: 8, নয়: 9, দশ: 10, বারো: 12, পনেরো: 15, বিশ: 20, কুড়ি: 20, পঁচিশ: 25,
  ত্রিশ: 30, তিরিশ: 30, চল্লিশ: 40, পঞ্চাশ: 50, ষাট: 60, সত্তর: 70, আশি: 80, নব্বই: 90, দেড়: 1.5, আড়াই: 2.5,
  one: 1, a: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
};
const MULT: Record<string, number> = { শ: 100, শো: 100, শত: 100, hundred: 100, হাজার: 1000, thousand: 1000, লাখ: 100000, লক্ষ: 100000 };
const ascii = (s: string) => s.replace(/[০-৯]/g, (d) => String('০১২৩৪৫৬৭৮৯'.indexOf(d)));
const tidy = (s: string) => s.replace(/\s+/g, ' ').replace(/^[\s,।.-]+|[\s,।.-]+$/g, '').trim();

/**
 * The first amount in a line, as digits ("২০০", "1,500") or simple number words ("পাঁচশ", "দুই হাজার পাঁচশ", "দেড় হাজার").
 * Returns the value and the line without it.
 */
export function readNumber(text: string): { value: number | null; rest: string } {
  const s = ascii(text.normalize('NFC'));
  const m = s.match(/\d[\d,]*(?:\.\d+)?/);
  if (m) {
    let v = Number(m[0].replace(/,/g, ''));
    let cut = m[0];
    const after = s.slice(m.index! + m[0].length).match(/^\s*(হাজার|thousand|লাখ|লক্ষ|শ|শো|শত|hundred)(?![\p{L}\p{M}])/u);
    if (after) { v *= MULT[after[1]]; cut += after[0]; }
    return { value: v, rest: tidy(s.replace(cut, ' ')) };
  }
  const words = s.split(/\s+/);
  let total = 0, cur = 0, seen = false, start = -1, end = -1;
  for (let i = 0; i < words.length; i++) {
    const w = words[i].toLowerCase().replace(/[,।.]/g, '');
    const glued = w.match(/^(.+?)(শো|শত|শ)$/);
    let used = true;
    if (w in ONES) cur += ONES[w];
    else if (w in MULT) { total += (cur || 1) * MULT[w]; cur = 0; }
    else if (glued && glued[1] in ONES) { total += ONES[glued[1]] * 100; }
    else used = false;
    if (used) { if (!seen) start = i; seen = true; end = i; } else if (seen) break;
  }
  if (!seen) return { value: null, rest: tidy(s) };
  return { value: total + cur, rest: tidy([...words.slice(0, start), ...words.slice(end + 1)].join(' ')) };
}

const has = (s: string, re: RegExp) => re.test(s);
const MONEY_WORD = /টাকা|taka|\btk\b|৳|bdt/i;
const INCOME_WORD = /পেলাম|পেয়েছি|বেতন|আয়|জমা হ|income|salary|received|\bgot\b/i;
const SPEND_WORD = /খরচ|দিলাম|দিয়েছি|কিনলাম|কিনেছি|ভাড়া|বিল|spent|paid|bought/i;
const WATER = /পানি|জল|water/i;
const DRANK = /খেলাম|খেয়েছি|খাইলাম|পান কর|drank|drink|গ্লাস|glass/i;
const MOODS: [RegExp, number][] = [
  [/খুব খারাপ|একদম ভালো না|ভীষণ খারাপ|very sad|terrible|awful/i, 1],
  [/মন খারাপ|মন ভালো না|ভালো লাগছে না|ক্লান্ত|চিন্তা হচ্ছে|\bsad\b|\btired\b|\bstressed\b|feeling low|not good/i, 2],
  [/খুব ভালো|দারুণ|অসাধারণ|very happy|great|wonderful/i, 5],
  [/মন ভালো|ভালো লাগছে|ভালো আছি|\bhappy\b|feeling good/i, 4],
  [/মোটামুটি|ঠিক আছি|ঠিকঠাক|\bokay\b|\bfine\b|so so/i, 3],
];
const NEED = /\s*(লাগবে|কিনতে হবে|আনতে হবে|কিনব|আনব)\s*$/;
const NEED_EN = /^\s*(need to buy|buy|need|get)\s+/i;
const TODO = /করতে হবে|মনে করিয়ে দ|মনে করিয়ে দিও|যেতে হবে|দিতে হবে|করব|remind me to|remind me|todo|to do|i have to|i need to/i;

/** One line of speech or typing → one thing to save. `cats` and `learned` are the person's own money categories and words. */
export function parseIntent(raw: string, cats: Cat[] = [], learned: { note: string; categoryId: string; n: number }[] = []): Intent | null {
  const text = tidy(String(raw ?? '').normalize('NFC')).slice(0, 200);
  if (!text) return null;
  const num = readNumber(text);
  const money = has(text, MONEY_WORD);

  if (!money && has(text, WATER) && has(text, DRANK)) return { kind: 'WATER', glasses: Math.max(1, Math.min(12, Math.round(num.value ?? 1))) };

  if (num.value != null && num.value > 0 && (money || has(text, SPEND_WORD) || has(text, INCOME_WORD))) {
    const type = has(text, INCOME_WORD) && !has(text, SPEND_WORD) ? 'INCOME' : 'EXPENSE';
    const note = tidy(num.rest.replace(/টাকা(র|য়)?|taka|\btk\b|৳|bdt/gi, ' ').replace(/খরচ (হলো|হল|হয়েছে|করলাম|করেছি)|খরচ|spent on|spent|paid for|paid/gi, ' '));
    return { kind: 'MONEY', type, amount: Math.round(num.value * 100) / 100, note: note.slice(0, 80), categoryId: guessCategory(note || text, cats.filter((c) => c.type === type), learned) };
  }

  for (const [re, mood] of MOODS) if (has(text, re)) return { kind: 'MOOD', mood };

  if (NEED.test(text)) { const title = tidy(text.replace(NEED, '')); if (title) return { kind: 'SHOPPING', title: title.slice(0, 60) }; }
  if (NEED_EN.test(text)) { const title = tidy(text.replace(NEED_EN, '')); if (title && !/^to\b/i.test(title)) return { kind: 'SHOPPING', title: title.slice(0, 60) }; }

  if (has(text, TODO)) {
    const title = tidy(text.replace(/মনে করিয়ে দিও|মনে করিয়ে দাও|মনে করিয়ে দিন|remind me to|remind me|^todo:?|^to do:?|i have to|i need to/gi, ' '));
    return { kind: 'TODO', title: (title || text).slice(0, 120) };
  }
  return { kind: 'NOTE', text };
}

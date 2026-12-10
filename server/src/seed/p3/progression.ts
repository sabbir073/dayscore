/** Progression chains, goal ceilings and habit tracks (Phase 3 Part 10 content pack: 12 chains, 7+ habit tracks). Admin-editable. */
import { l } from '../../common';
import type { Chain, CeilingRule, HabitTrack } from '../../progression-engine';

type Lv = [string, number, number, number, number, ('reps' | 'sec')?];
const ch = (id: string, en: string, bn: string, family: string, levels: Lv[], tests: number[], testItem: string) => ({
  id, name: l(en, bn), family, testItem,
  chain: { id, levels: levels.map(([item, sets, maxSets, min, max, unit]) => ({ item, sets, maxSets, min, max, unit: unit ?? 'reps' })), tests } satisfies Chain,
});

export const chains = [
  ch('push', 'Push', 'ঠেলা (পুশ)', 'PUSH', [['pushup-wall', 2, 2, 10, 12], ['pushup-table', 2, 2, 10, 12], ['pushup-knee', 2, 2, 8, 10], ['pushup', 2, 3, 8, 15], ['pushup-decline', 3, 3, 6, 12], ['pushup-diamond', 3, 3, 6, 12]], [0, 3, 6, 10, 25, 35], 'pushup-knee'),
  ch('squat', 'Squat', 'স্কোয়াট', 'LEGS', [['chair-squat', 2, 2, 10, 15], ['squat', 2, 3, 10, 15], ['sumo-squat', 3, 3, 10, 15], ['split-squat', 2, 3, 8, 12], ['squat-jump', 2, 3, 6, 12]], [0, 8, 20, 30, 40], 'squat'),
  ch('core', 'Core', 'কোর', 'CORE', [['dead-bug', 2, 2, 8, 12], ['knee-plank', 2, 2, 15, 30, 'sec'], ['plank', 2, 3, 20, 60, 'sec'], ['side-plank', 2, 3, 15, 45, 'sec']], [0, 10, 20, 60], 'plank'),
  ch('glute', 'Glutes and hips', 'নিতম্ব ও কোমর', 'HINGE', [['glute-bridge', 2, 3, 8, 15], ['bridge-march', 2, 3, 8, 14], ['single-leg-bridge', 2, 3, 6, 12]], [0, 15, 25], 'glute-bridge'),
  ch('pull', 'Back and pull', 'পিঠ ও টান', 'PULL', [['prone-y-raise', 2, 3, 8, 12], ['superman', 2, 3, 8, 12], ['towel-row', 2, 3, 8, 15], ['backpack-row', 3, 3, 8, 15]], [0, 8, 12, 20], 'superman'),
  ch('lunge', 'Lunge', 'লাঞ্জ', 'LEGS', [['reverse-lunge', 2, 3, 6, 12], ['lunge', 2, 3, 8, 12], ['walking-lunge', 2, 3, 10, 16], ['side-lunge', 2, 3, 8, 12], ['jump-lunge', 2, 3, 6, 10]], [0, 8, 14, 20, 28], 'reverse-lunge'),
  ch('calf', 'Calves and ankles', 'পায়ের গোছা', 'LEGS', [['calf-raise', 2, 3, 10, 20], ['single-leg-calf-raise', 2, 3, 8, 15]], [0, 25], 'calf-raise'),
  ch('mobility', 'Mobility for sujud and sitting', 'সিজদা ও বসার নমনীয়তা', 'MOBILITY', [['cat-camel-standing', 2, 2, 6, 10], ['deep-squat-hold', 2, 3, 15, 45, 'sec'], ['hip-opener-90', 2, 3, 4, 8], ['world-greatest', 2, 3, 4, 8]], [0, 15, 30, 45], 'deep-squat-hold'),
  ch('shoulder', 'Shoulders', 'কাঁধ', 'PUSH', [['wall-slide', 2, 3, 8, 12], ['bottle-press', 2, 3, 8, 15], ['pike-pushup', 2, 3, 5, 10]], [0, 10, 20], 'wall-slide'),
  ch('cardio', 'Cardio bursts', 'হৃদস্পন্দন বাড়ানো', 'CARDIO', [['step-jacks', 2, 3, 20, 45, 'sec'], ['jumping-jacks', 2, 3, 20, 45, 'sec'], ['star-jump', 2, 3, 8, 15], ['half-burpee', 2, 3, 6, 10], ['burpee', 2, 3, 6, 12]], [0, 30, 45, 60, 90], 'jumping-jacks'),
  ch('balance', 'Balance and steady legs', 'ভারসাম্য ও স্থির পা', 'BALANCE', [['seated-march', 2, 2, 30, 60, 'sec'], ['sit-to-stand-slow', 2, 3, 5, 12], ['standing-balance', 2, 3, 10, 30, 'sec'], ['heel-to-toe-walk', 2, 3, 8, 15]], [0, 5, 10, 20], 'sit-to-stand-slow'),
  ch('abs', 'Abs', 'পেট', 'CORE', [['reverse-crunch', 2, 3, 8, 15], ['bicycle-crunch', 2, 3, 12, 24], ['v-up-tuck', 2, 3, 6, 12]], [0, 15, 25], 'reverse-crunch'),
];

const c = (step: number, sets: number, reps: number) => ({ step, sets, reps });
/** Goal ceilings: where growth stops by default. LIMIT rows lower them for age bands and conditions (never raise). */
export const ceilingRules: (CeilingRule & { id: string; name: { en: string; bn: string } })[] = [
  { id: 'healthy', goal: 'HEALTHY', name: l('Stay healthy', 'সুস্থ থাকা'), weeklyMinutes: 150, strengthDays: 2,
    ceilings: { push: c(3, 2, 10), squat: c(1, 3, 12), core: c(2, 2, 45), glute: c(1, 3, 12), pull: c(2, 3, 12), lunge: c(1, 2, 12), calf: c(0, 3, 15), mobility: c(3, 2, 6), shoulder: c(1, 2, 12), cardio: c(1, 2, 45), balance: null, abs: c(1, 2, 20) } },
  { id: 'strength', goal: 'STRENGTH', name: l('Build strength', 'শক্তি বাড়ানো'), weeklyMinutes: 180, strengthDays: 3,
    ceilings: { push: c(5, 3, 12), squat: c(4, 3, 10), core: c(3, 3, 45), glute: c(2, 3, 12), pull: c(3, 3, 15), lunge: c(4, 3, 10), calf: c(1, 3, 15), mobility: c(3, 2, 8), shoulder: c(2, 3, 10), cardio: c(4, 3, 10), balance: null, abs: c(2, 3, 12) } },
  { id: 'back', goal: 'BACK_PAIN', name: l('Ease back pain', 'পিঠের ব্যথা কমানো'), weeklyMinutes: 150, strengthDays: 2,
    ceilings: { push: c(1, 2, 12), squat: c(1, 2, 12), core: c(2, 2, 40), glute: c(1, 3, 12), pull: c(1, 2, 12), lunge: null, calf: c(0, 2, 15), mobility: c(3, 2, 8), shoulder: c(0, 2, 12), cardio: c(0, 2, 45), balance: null, abs: null } },
  { id: 'prayer', goal: 'PRAYER_COMFORT', name: l('Comfort in salah', 'নামাজে আরাম'), weeklyMinutes: 150, strengthDays: 2,
    ceilings: { push: c(1, 2, 12), squat: c(1, 2, 15), core: c(1, 2, 30), glute: c(1, 2, 12), pull: c(1, 2, 10), lunge: c(0, 2, 10), calf: c(0, 2, 15), mobility: c(3, 2, 8), shoulder: c(0, 2, 12), cardio: null, balance: c(2, 2, 30), abs: null } },
  // Health limits always sit above the goal ceiling (Part 10.1).
  { id: 'senior', goal: 'LIMIT', name: l('Age 60+', '৬০+ বয়স'), ageBands: ['60_PLUS'], weeklyMinutes: 150, strengthDays: 2, noMaxTests: true,
    ceilings: { push: c(1, 2, 10), squat: c(0, 2, 12), core: c(1, 2, 30), lunge: null, cardio: c(0, 2, 30), pull: c(1, 2, 10), abs: null, shoulder: c(1, 2, 10), calf: c(0, 2, 15), balance: c(3, 2, 12) } },
  { id: 'heart', goal: 'LIMIT', name: l('Heart condition', 'হৃদরোগ'), conditions: ['HEART_DISEASE', 'HEART_FAILURE', 'HYPERTENSION'], weeklyMinutes: 120, strengthDays: 2, noMaxTests: true,
    ceilings: { push: c(0, 2, 12), squat: c(0, 2, 10), core: c(1, 2, 20), lunge: null, cardio: c(0, 2, 30), pull: c(0, 2, 10), abs: null, shoulder: c(0, 2, 10), glute: c(0, 2, 12), mobility: c(1, 2, 30), calf: c(0, 2, 12) } },
  { id: 'pregnancy', goal: 'LIMIT', name: l('Pregnancy', 'গর্ভাবস্থা'), conditions: ['PREGNANCY'], weeklyMinutes: 150, strengthDays: 2, noMaxTests: true,
    ceilings: { push: c(0, 2, 12), squat: c(0, 2, 12), core: c(0, 2, 8), lunge: null, cardio: c(0, 2, 30), abs: null, pull: c(0, 2, 10), glute: c(0, 2, 12), shoulder: c(0, 2, 10) } },
  { id: 'knee', goal: 'LIMIT', name: l('Knee or joint pain', 'হাঁটু বা গাঁটের ব্যথা'), conditions: ['ARTHRITIS', 'KNEE_PAIN'], weeklyMinutes: 150, strengthDays: 2,
    ceilings: { squat: c(0, 2, 12), lunge: null, cardio: c(0, 2, 45), calf: c(0, 2, 12) } },
  { id: 'kids', goal: 'LIMIT', name: l('Under 18', '১৮-র কম'), ageBands: ['UNDER_18'], weeklyMinutes: 420, strengthDays: 3, noMaxTests: true,
    ceilings: { push: c(2, 2, 10), squat: c(1, 2, 12), core: c(1, 2, 30), cardio: c(2, 2, 12), lunge: c(1, 2, 10) } },
];

const track = (id: string, en: string, bn: string, unit: string, grow: HabitTrack['grow'], ceiling: number, featureKey: string, extra: Partial<HabitTrack> & { startDefault: number; seniorCeiling?: number; note?: [string, string] }) => ({
  id, name: l(en, bn), unit, featureKey, startDefault: extra.startDefault, seniorCeiling: extra.seniorCeiling ?? null, note: extra.note ? l(extra.note[0], extra.note[1]) : null,
  track: { id, unit, grow, ceiling, direction: extra.direction ?? 1 } satisfies HabitTrack,
});
/** The same journey for every habit (Part 10.4). Units: steps/day, pages/day, minutes/day, glasses/day, % of income, minutes past 9 pm (bedtime), minutes/day. */
export const habitTracks = [
  track('walking', 'Walking', 'হাঁটা', 'steps', { kind: 'pct', value: 0.1, every: 'week' }, 8000, 'progression.walking', { startDefault: 3000, seniorCeiling: 6000, note: ['+10% a week up to 7,000-10,000 steps a day', 'সপ্তাহে ১০% বাড়িয়ে দিনে ৭,০০০-১০,০০০ পা'] }),
  track('quran', 'Quran reading', 'কুরআন পড়া', 'pages', { kind: 'abs', value: 0.5, every: 'week' }, 1, 'progression.quran', { startDefault: 0.25, note: ['From 3 ayat to your goal, +½ page a week', '৩ আয়াত থেকে, সপ্তাহে আধা পৃষ্ঠা বাড়িয়ে'] }),
  track('study', 'Study focus', 'পড়ায় মনোযোগ', 'minutes', { kind: 'abs', value: 5, every: 'week' }, 90, 'progression.study', { startDefault: 15, note: ['15 minutes up to 2 × 45 minutes', '১৫ মিনিট থেকে ২ × ৪৫ মিনিট'] }),
  track('water', 'Water', 'পানি', 'glasses', { kind: 'abs', value: 1, every: 'week' }, 8, 'progression.water', { startDefault: 4, note: ['+1 glass a week up to your target', 'সপ্তাহে ১ গ্লাস বাড়িয়ে লক্ষ্য পর্যন্ত'] }),
  track('saving', 'Saving', 'সঞ্চয়', 'percent', { kind: 'abs', value: 1, every: 'month' }, 10, 'progression.saving', { startDefault: 2, note: ['2% of income, +1% a month up to your goal', 'আয়ের ২% থেকে, মাসে ১% বাড়িয়ে'] }),
  track('sleep', 'Sleep timing', 'ঘুমের সময়', 'minutes after 9 pm', { kind: 'abs', value: 15, every: 'week' }, 90, 'progression.sleep', { startDefault: 180, direction: -1, note: ['Bedtime 15 minutes earlier each week', 'প্রতি সপ্তাহে ১৫ মিনিট আগে ঘুম'] }),
  track('kidsReading', 'Kids reading', 'শিশুর পড়া', 'minutes', { kind: 'abs', value: 2, every: 'week' }, 20, 'progression.kidsReading', { startDefault: 5, note: ['5 minutes up to 20-30 by age', '৫ মিনিট থেকে বয়স অনুযায়ী ২০-৩০'] }),
];

/** Guided routines (one session in the player) and Phase 2 programs (a sequence of routines with rest days). */
import { L, l } from '../../common';

export type Step = { itemSlug: string; reps?: number; sets?: number; durationSec?: number; restSec?: number; count?: number; side?: string };
export type RoutineRow = {
  slug: string; type: string; title: L; summary: L; durationMin: number; difficulty: string; targetAreas: string[]; audience: string;
  equipment: string[]; contraindications: string[]; religionCode: string | null; mode: string | null; coverKey: string; premium: boolean; sortOrder: number; steps: Step[];
};

let order = 0;
function r(slug: string, type: string, title: [string, string], summary: [string, string], difficulty: string, areas: string[], steps: (string | Step)[], extra: Partial<RoutineRow> = {}): RoutineRow {
  const st = steps.map((s) => (typeof s === 'string' ? { itemSlug: s } : s));
  const secs = st.reduce((a, s) => a + (s.durationSec ?? (s.reps ? s.reps * 3 : 40)) * (s.sets ?? 1) + (s.restSec ?? 15), 0);
  return {
    slug, type, title: l(...title), summary: l(...summary), durationMin: Math.max(2, Math.round(secs / 60)), difficulty, targetAreas: areas, audience: 'ALL', equipment: [],
    contraindications: [], religionCode: null, mode: null, coverKey: type === 'PRAYER' ? 'mosque' : type === 'BREATHING' ? 'art-calm' : 'art-plank', premium: false, sortOrder: order++, steps: st, ...extra,
  };
}
const t = (itemSlug: string, durationSec: number, restSec = 15): Step => ({ itemSlug, durationSec, restSec });
const x = (itemSlug: string, reps: number, sets = 1, restSec = 20): Step => ({ itemSlug, reps, sets, restSec });

const WARM = [t('march-in-place', 45), t('arm-circles', 30), t('hip-circles', 30)];
const COOL = [t('hamstring-stretch', 30), t('quad-stretch', 30), t('child-pose', 40)];

export const routines: RoutineRow[] = [
  r('warmup-3', 'EXERCISE', ['3-minute warm-up', '৩ মিনিটের ওয়ার্ম-আপ'], ['Gentle moves to get the body ready.', 'শরীর তৈরি করার হালকা নড়াচড়া।'], 'BEGINNER', ['WARMUP'], [...WARM, t('neck-rolls', 30)]),
  r('cooldown-3', 'STRETCH', ['3-minute stretch', '৩ মিনিটের স্ট্রেচ'], ['Slow stretches to finish.', 'শেষে ধীর স্ট্রেচ।'], 'BEGINNER', ['STRETCH'], COOL),
  r('full-body-7-beginner', 'EXERCISE', ['7-minute full body · Beginner', '৭ মিনিট পুরো শরীর · শুরু'], ['No jumping. Works legs, arms and core.', 'লাফ ছাড়া। পা, হাত ও পেট কাজ করে।'], 'BEGINNER', ['FULL_BODY'],
    [t('step-jacks', 30), x('chair-squat', 10), x('pushup-wall', 10), t('knee-plank', 20), x('glute-bridge', 12), x('bird-dog', 8), t('seated-march', 40), x('calf-raise', 12)]),
  r('full-body-7-intermediate', 'EXERCISE', ['7-minute full body · Intermediate', '৭ মিনিট পুরো শরীর · মাঝারি'], ['A steady circuit for the whole body.', 'পুরো শরীরের জন্য একটানা সার্কিট।'], 'INTERMEDIATE', ['FULL_BODY'],
    [t('jumping-jacks', 30), x('squat', 12), x('pushup-knee', 10), t('plank', 30), x('reverse-lunge', 10), x('tricep-dip', 10), t('high-knees', 30), x('glute-bridge', 15), t('side-plank', 20)]),
  r('full-body-7-advanced', 'EXERCISE', ['7-minute full body · Advanced', '৭ মিনিট পুরো শরীর · উন্নত'], ['Faster circuit with jumps.', 'লাফসহ দ্রুত সার্কিট।'], 'ADVANCED', ['FULL_BODY'],
    [t('jumping-jacks', 40), x('squat-jump', 10), x('pushup', 12), t('mountain-climber', 30), x('lunge', 12), x('burpee', 8), t('plank', 45), t('skater', 30), x('shoulder-tap', 16)]),
  r('abs-beginner', 'EXERCISE', ['Core day · Beginner', 'পেটের দিন · শুরু'], ['Trains the core gently. Does not promise a six pack.', 'আলতোভাবে পেটের পেশি কাজ করায়। সিক্স প্যাকের প্রতিশ্রুতি নয়।'], 'BEGINNER', ['CORE'],
    [...WARM, t('knee-plank', 20), x('dead-bug', 10), x('glute-bridge', 12), x('bird-dog', 10), x('crunch', 10), t('child-pose', 40)]),
  r('abs-intermediate', 'EXERCISE', ['Core day · Intermediate', 'পেটের দিন · মাঝারি'], ['Planks, crunches and leg raises.', 'প্ল্যাংক, ক্রাঞ্চ ও পা তোলা।'], 'INTERMEDIATE', ['CORE'],
    [...WARM, t('plank', 30), x('bicycle-crunch', 16), x('leg-raise', 10), t('side-plank', 20), t('mountain-climber', 30), x('dead-bug', 12), t('child-pose', 40)]),
  r('arms-beginner', 'EXERCISE', ['Arms and shoulders · Beginner', 'হাত ও কাঁধ · শুরু'], ['No equipment needed.', 'কোনো যন্ত্র লাগবে না।'], 'BEGINNER', ['ARMS'],
    [t('arm-circles', 40), x('pushup-wall', 12, 2), x('seated-arm-raise', 12), x('incline-pushup', 8), t('shadow-boxing', 40), t('shoulder-stretch', 30)]),
  r('arms-intermediate', 'EXERCISE', ['Arms and shoulders · Intermediate', 'হাত ও কাঁধ · মাঝারি'], ['Push-ups, dips and holds.', 'পুশ-আপ, ডিপ ও হোল্ড।'], 'INTERMEDIATE', ['ARMS'],
    [t('arm-circles', 40), x('pushup-knee', 10, 2), x('tricep-dip', 10, 2), x('shoulder-tap', 16), t('shadow-boxing', 45), t('shoulder-stretch', 30)]),
  r('core-low-impact', 'EXERCISE', ['Core, low impact', 'পেট, কম ঝাঁকুনি'], ['For anyone who wants a gentle core session.', 'যাঁরা আলতো পেটের সেশন চান।'], 'BEGINNER', ['CORE', 'LOW_IMPACT'],
    [t('march-in-place', 45), x('pelvic-tilt', 10), x('glute-bridge', 12), x('bird-dog', 10), x('dead-bug', 8), t('cat-cow', 40), t('child-pose', 40)]),
  r('posture-flex', 'STRETCH', ['Posture and flexibility', 'দেহভঙ্গি ও নমনীয়তা'], ['For desk and phone users. Exercise does not change adult height; it can help you stand tall.', 'ডেস্ক ও ফোন ব্যবহারকারীদের জন্য। ব্যায়ামে প্রাপ্তবয়স্কের উচ্চতা বাড়ে না; সোজা হয়ে দাঁড়াতে সাহায্য করে।'], 'BEGINNER', ['POSTURE'],
    [x('chin-tuck', 10), x('wall-angels', 10), t('chest-opener', 30), t('cat-cow', 40), t('spinal-twist', 30), t('hamstring-stretch', 30), t('child-pose', 40)]),
  r('women-low-impact', 'EXERCISE', ['Low-impact session', 'কম ঝাঁকুনির সেশন'], ['Hips, legs and core without jumping.', 'লাফ ছাড়া কোমর, পা ও পেট।'], 'BEGINNER', ['GLUTES', 'LEGS', 'LOW_IMPACT'],
    [t('step-jacks', 40), x('squat', 10), x('side-leg-raise', 12), x('glute-bridge', 15), x('donkey-kick', 10), t('knee-plank', 20), t('hamstring-stretch', 30)], { audience: 'WOMEN' }),
  r('kids-fun', 'KIDS', ['Superhero playtime', 'সুপারহিরো খেলার সময়'], ['Ten playful minutes for kids.', 'শিশুদের জন্য মজার দশ মিনিট।'], 'BEGINNER', ['FULL_BODY'],
    [t('kids-animal-walk', 60), x('kids-star-jumps', 10), t('kids-balance', 30), x('kids-superhero', 8), t('kids-dance', 120), t('kids-stretch-tree', 30)], { audience: 'KIDS' }),
  r('face-yoga', 'FACE', ['Face yoga, 6 minutes', 'ফেস ইয়োগা, ৬ মিনিট'], ['Relaxing face and neck exercises.', 'মুখ ও ঘাড়ের আরামদায়ক ব্যায়াম।'], 'BEGINNER', ['FACE'],
    [x('face-cheek-puff', 10), t('face-jaw-release', 30), t('face-forehead-smooth', 30), x('face-neck-lift', 10), t('face-eye-palming', 45)]),
  r('skincare-day', 'FACE', ['Daily skincare', 'প্রতিদিনের ত্বকের যত্ন'], ['Two minutes morning and night.', 'সকাল-রাতে দুই মিনিট।'], 'BEGINNER', ['FACE'], [t('skin-cleanse', 60), t('skin-sunscreen', 30)]),
  r('desk-break', 'STRETCH', ['Desk break, 3 minutes', 'ডেস্ক বিরতি, ৩ মিনিট'], ['Stand up, stretch, reset.', 'উঠুন, স্ট্রেচ করুন, আবার শুরু করুন।'], 'BEGINNER', ['POSTURE'], [t('desk-stretch', 60), x('chin-tuck', 8), t('shoulder-stretch', 30), x('calf-raise', 12)]),
  r('recovery-gentle', 'RECOVERY', ['Gentle recovery', 'আলতো সেরে ওঠা'], ['For sick or tired days. Rest counts too.', 'অসুস্থ বা ক্লান্ত দিনের জন্য। বিশ্রামও গণনা হয়।'], 'BEGINNER', ['RECOVERY'],
    [t('sit-and-breathe', 120), x('ankle-pumps', 20), x('shoulder-rolls', 10), x('heel-slides', 8), t('gentle-walk', 300)]),
  r('calm-breathing', 'BREATHING', ['Calm breathing, 5 minutes', 'শান্ত শ্বাস, ৫ মিনিট'], ['When you feel stressed or cannot sleep.', 'চাপ লাগলে বা ঘুম না এলে।'], 'BEGINNER', ['MIND'], [t('belly-breathing', 90), t('breath-4-6', 120), t('box-breathing', 90)]),
  r('sleep-winddown', 'BREATHING', ['Sleep wind-down', 'ঘুমের প্রস্তুতি'], ['Start 45 minutes before bed.', 'ঘুমের ৪৫ মিনিট আগে শুরু করুন।'], 'BEGINNER', ['MIND'], [t('child-pose', 45), t('breath-4-6', 120), t('body-scan', 300)]),
  r('morning-mobility', 'STRETCH', ['Morning mobility', 'সকালের সচলতা'], ['Wake the body up in four minutes.', 'চার মিনিটে শরীর জাগান।'], 'BEGINNER', ['FULL_BODY'], [t('neck-rolls', 30), t('arm-circles', 30), t('cat-cow', 40), t('hip-circles', 30), t('spinal-twist', 30), t('march-in-place', 45)]),
  r('walk-20', 'EXERCISE', ['20-minute brisk walk', '২০ মিনিট দ্রুত হাঁটা'], ['The simplest exercise there is.', 'সবচেয়ে সহজ ব্যায়াম।'], 'BEGINNER', ['CARDIO'], [t('march-in-place', 60), t('brisk-walk', 1080), t('calf-stretch', 30)]),
  r('run-5k-w1', 'EXERCISE', ['First 5K · Week 1 session', 'প্রথম ৫কে · সপ্তাহ ১'], ['Walk 90 seconds, jog 60 seconds, six times. Use the run tracker outside.', '৯০ সেকেন্ড হাঁটা, ৬০ সেকেন্ড হালকা দৌড়, ছয়বার। বাইরে রান ট্র্যাকার ব্যবহার করুন।'], 'BEGINNER', ['CARDIO'],
    [t('march-in-place', 60), ...Array.from({ length: 6 }, () => [t('brisk-walk', 90, 0), t('butt-kicks', 60, 0)]).flat(), t('calf-stretch', 30)]),
  r('gym-starter-a', 'EXERCISE', ['Gym starter · Day A', 'জিম স্টার্টার · দিন A'], ['Bodyweight version you can also do at home. Log weights in the gym log.', 'বাসায়ও করা যায় এমন সংস্করণ। ওজন জিম লগে লিখুন।'], 'BEGINNER', ['FULL_BODY'],
    [...WARM, x('squat', 12, 3, 60), x('pushup-knee', 10, 3, 60), x('glute-bridge', 12, 3, 45), t('plank', 30)], { equipment: ['GYM_OPTIONAL'] }),
  r('ramadan-light', 'EXERCISE', ['Ramadan light session', 'রমজানের হালকা সেশন'], ['Ten easy minutes after iftar. Drink water first.', 'ইফতারের পর দশ মিনিটের সহজ সেশন। আগে পানি পান করুন।'], 'BEGINNER', ['FULL_BODY', 'LOW_IMPACT'],
    [t('march-in-place', 60), x('chair-squat', 10), x('pushup-wall', 10), x('glute-bridge', 10), t('cat-cow', 40), t('child-pose', 40)]),
];

// ---- Prayer routines, generated rakat by rakat -------------------------------------------------------------------------------
const PRAYERS: [string, string, string, number][] = [['fajr', 'Fajr', 'ফজর', 2], ['dhuhr', 'Dhuhr', 'যোহর', 4], ['asr', 'Asr', 'আসর', 4], ['maghrib', 'Maghrib', 'মাগরিব', 3], ['isha', 'Isha', 'এশা', 4]];
function rakats(n: number): string[] {
  const s = ['salah-intention', 'salah-takbir', 'salah-thana'];
  for (let i = 1; i <= n; i++) {
    s.push('salah-fatiha');
    if (i <= 2) s.push('salah-surah');
    s.push('salah-ruku', 'salah-qawmah', 'salah-sujud', 'salah-jalsa', 'salah-sujud');
    if (i === 2 && n > 2) s.push('salah-tashahhud');
  }
  s.push('salah-tashahhud', 'salah-durood', 'salah-salam');
  return s;
}
for (const [key, en, bn, n] of PRAYERS) {
  for (const mode of ['LEARN', 'PRACTICE']) {
    routines.push(r(`salah-${key}-${mode.toLowerCase()}`, 'PRAYER',
      [`${en} prayer · ${n} rakats (${mode === 'LEARN' ? 'learn' : 'practice'})`, `${bn}ের নামাজ · ${n === 2 ? '২' : n === 3 ? '৩' : '৪'} রাকাত (${mode === 'LEARN' ? 'শিখুন' : 'অনুশীলন'})`],
      mode === 'LEARN' ? ['Step by step with meaning and transliteration. This shows the fard rakats as commonly taught; follow your local scholar for details.', 'অর্থ ও উচ্চারণসহ ধাপে ধাপে। সাধারণভাবে শেখানো ফরজ রাকাত দেখানো হয়েছে; বিস্তারিত জানতে স্থানীয় আলেমের পরামর্শ নিন।']
        : ['Step names and counters only, for praying without reading.', 'শুধু ধাপের নাম ও গণনা, পড়া ছাড়াই নামাজের জন্য।'],
      'BEGINNER', ['PRAYER'], rakats(n), { religionCode: 'ISLAM', mode }));
  }
}
routines.push(
  r('wudu-learn', 'PRAYER', ['Wudu step by step', 'ধাপে ধাপে অজু'], ['Seven steps with references.', 'সূত্রসহ সাতটি ধাপ।'], 'BEGINNER', ['PRAYER'],
    ['wudu-intention', 'wudu-hands', 'wudu-mouth-nose', 'wudu-face', 'wudu-arms', 'wudu-head', 'wudu-feet', 'wudu-dua'], { religionCode: 'ISLAM', mode: 'LEARN' }),
  r('after-salah-dhikr', 'PRAYER', ['After-prayer dhikr', 'নামাজের পরের জিকির'], ['Istighfar, then 33 / 33 / 34 with the counter.', 'ইস্তিগফার, তারপর কাউন্টারে ৩৩ / ৩৩ / ৩৪।'], 'BEGINNER', ['PRAYER'],
    ['dhikr-istighfar', 'dhikr-subhanallah', 'dhikr-alhamdulillah', 'dhikr-allahuakbar', 'ayat-kursi'], { religionCode: 'ISLAM' }),
  r('morning-adhkar', 'PRAYER', ['Morning adhkar', 'সকালের আজকার'], ['Remembrance after Fajr.', 'ফজরের পর জিকির।'], 'BEGINNER', ['PRAYER'], ['ayat-kursi', 'morning-adhkar', 'dhikr-salawat'], { religionCode: 'ISLAM' }),
  r('evening-adhkar', 'PRAYER', ['Evening adhkar', 'সন্ধ্যার আজকার'], ['Remembrance after Asr or Maghrib.', 'আসর বা মাগরিবের পর জিকির।'], 'BEGINNER', ['PRAYER'], ['evening-adhkar', 'dhikr-tahlil'], { religionCode: 'ISLAM' }),
  r('azan-answer', 'PRAYER', ['Answering the adhan', 'আজানের জবাব'], ['What to say when you hear the adhan.', 'আজান শুনলে যা বলবেন।'], 'BEGINNER', ['PRAYER'], ['azan-answer'], { religionCode: 'ISLAM' }),
  r('jumuah', 'PRAYER', ['Jumu’ah checklist', 'জুমার চেকলিস্ট'], ['Friday sunnah practices.', 'জুমার দিনের সুন্নাহ আমল।'], 'BEGINNER', ['PRAYER'], ['jumuah-checklist'], { religionCode: 'ISLAM' }),
  r('sick-prayer', 'PRAYER', ['Praying when sick', 'অসুস্থ অবস্থায় নামাজ'], ['Sitting or lying down when standing is hard.', 'দাঁড়ানো কঠিন হলে বসে বা শুয়ে।'], 'BEGINNER', ['PRAYER'], ['seated-prayer', 'dhikr-istighfar'], { religionCode: 'ISLAM' }),
  r('hindu-morning-puja', 'PRAYER', ['Morning puja', 'সকালের পূজা'], ['Sankalp, lamp, Gayatri and a verse.', 'সংকল্প, প্রদীপ, গায়ত্রী ও একটি শ্লোক।'], 'BEGINNER', ['PRAYER'], ['hindu-sankalp', 'hindu-diya', 'hindu-gayatri', 'hindu-gita'], { religionCode: 'HINDUISM' }),
  r('hindu-evening-aarti', 'PRAYER', ['Evening aarti and japa', 'সন্ধ্যা আরতি ও জপ'], ['Aarti and 108 japa with the counter.', 'আরতি ও কাউন্টারে ১০৮ জপ।'], 'BEGINNER', ['PRAYER'], ['hindu-aarti', 'hindu-japa'], { religionCode: 'HINDUISM' }),
  r('buddhist-morning', 'PRAYER', ['Morning chanting and sitting', 'সকালের বন্দনা ও ধ্যান'], ['Refuges, precepts and five minutes of quiet.', 'ত্রিশরণ, পঞ্চশীল ও পাঁচ মিনিট নীরবতা।'], 'BEGINNER', ['PRAYER'], ['buddhist-refuge', 'buddhist-precepts', 'silent-sit'], { religionCode: 'BUDDHISM' }),
  r('buddhist-evening', 'PRAYER', ['Evening metta', 'সন্ধ্যার মৈত্রী ভাবনা'], ['A verse and kindness meditation.', 'একটি গাথা ও মৈত্রী ধ্যান।'], 'BEGINNER', ['PRAYER'], ['buddhist-dhammapada', 'metta'], { religionCode: 'BUDDHISM' }),
  r('christian-morning', 'PRAYER', ['Morning prayer', 'সকালের প্রার্থনা'], ['The Lord’s Prayer and today’s verse.', 'প্রভুর প্রার্থনা ও আজকের পদ।'], 'BEGINNER', ['PRAYER'], ['christian-lords-prayer', 'christian-verse'], { religionCode: 'CHRISTIANITY' }),
  r('christian-evening', 'PRAYER', ['Evening rosary', 'সন্ধ্যার জপমালা'], ['One decade with the bead counter.', 'দানা কাউন্টারে এক দশক।'], 'BEGINNER', ['PRAYER'], ['christian-rosary'], { religionCode: 'CHRISTIANITY' }),
  r('quiet-morning', 'BREATHING', ['Quiet morning moment', 'সকালের নীরব মুহূর্ত'], ['Breathing and an intention for the day.', 'শ্বাস ও দিনের সংকল্প।'], 'BEGINNER', ['MIND'], ['belly-breathing', 'quiet-reflection'], { religionCode: 'NONE' }),
  r('quiet-evening', 'BREATHING', ['Quiet evening moment', 'সন্ধ্যার নীরব মুহূর্ত'], ['Gratitude and a calm breath.', 'কৃতজ্ঞতা ও শান্ত শ্বাস।'], 'BEGINNER', ['MIND'], ['quiet-gratitude', 'breath-4-6'], { religionCode: 'NONE' }),
);

// ---- Programs: sequences of routines with rest days, plus a lighter Ramadan variant of each ----------------------------------
export type ProgramRow = {
  id: string; slug: string; category: string; title: L; summary: L; durationDays: number; minutes: number; level: string; imageKey: string; audience: string;
  schedule: (string | null)[]; variantOf: string | null; areaId: string; sortOrder: number;
};
function plan(days: number, pattern: (string | null)[]) { return Array.from({ length: days }, (_, i) => pattern[i % pattern.length]); }
const P: Omit<ProgramRow, 'sortOrder' | 'variantOf'>[] = [
  { id: 'p2_fb7_beg', slug: 'full-body-7-beginner', category: 'FITNESS', title: l('7-minute full body · Beginner', '৭ মিনিট পুরো শরীর · শুরু'), summary: l('Four weeks of short, no-jump sessions.', 'লাফ ছাড়া ছোট সেশনের চার সপ্তাহ।'), durationDays: 28, minutes: 7, level: 'BEGINNER', imageKey: 'art-plank', audience: 'ALL', areaId: 'FITNESS', schedule: plan(28, ['full-body-7-beginner', 'full-body-7-beginner', null, 'full-body-7-beginner', 'morning-mobility', 'full-body-7-beginner', null]) },
  { id: 'p2_fb7_int', slug: 'full-body-7-intermediate', category: 'FITNESS', title: l('7-minute full body · Intermediate', '৭ মিনিট পুরো শরীর · মাঝারি'), summary: l('A steady circuit, five days a week.', 'সপ্তাহে পাঁচ দিন একটানা সার্কিট।'), durationDays: 28, minutes: 9, level: 'INTERMEDIATE', imageKey: 'art-plank', audience: 'ALL', areaId: 'FITNESS', schedule: plan(28, ['full-body-7-intermediate', 'full-body-7-intermediate', 'cooldown-3', 'full-body-7-intermediate', 'full-body-7-intermediate', 'full-body-7-intermediate', null]) },
  { id: 'p2_fb7_adv', slug: 'full-body-7-advanced', category: 'FITNESS', title: l('7-minute full body · Advanced', '৭ মিনিট পুরো শরীর · উন্নত'), summary: l('For people who already exercise regularly.', 'যাঁরা নিয়মিত ব্যায়াম করেন তাঁদের জন্য।'), durationDays: 28, minutes: 10, level: 'ADVANCED', imageKey: 'art-plank', audience: 'ALL', areaId: 'FITNESS', schedule: plan(28, ['full-body-7-advanced', 'full-body-7-advanced', 'cooldown-3', 'full-body-7-advanced', 'full-body-7-advanced', null, 'walk-20']) },
  { id: 'p2_core30', slug: 'core-30', category: 'FITNESS', title: l('Core, 30 days', 'পেটের পেশি, ৩০ দিন'), summary: l('Builds core strength step by step. Named for what it trains, not a promise.', 'ধাপে ধাপে পেটের শক্তি বাড়ায়। যা কাজ করায় সেই নামে, প্রতিশ্রুতি নয়।'), durationDays: 30, minutes: 10, level: 'BEGINNER', imageKey: 'art-plank', audience: 'ALL', areaId: 'FITNESS', schedule: [...plan(14, ['abs-beginner', 'abs-beginner', null]), ...plan(16, ['abs-intermediate', 'abs-intermediate', null, 'core-low-impact'])] },
  { id: 'p2_arms30', slug: 'arms-30', category: 'FITNESS', title: l('Arms and shoulders, 30 days', 'হাত ও কাঁধ, ৩০ দিন'), summary: l('No equipment needed.', 'কোনো যন্ত্র লাগবে না।'), durationDays: 30, minutes: 8, level: 'BEGINNER', imageKey: 'art-plank', audience: 'ALL', areaId: 'FITNESS', schedule: [...plan(14, ['arms-beginner', null]), ...plan(16, ['arms-intermediate', 'morning-mobility', null])] },
  { id: 'p2_core4w', slug: 'core-4-weeks', category: 'FITNESS', title: l('Core and walking, 4 weeks', 'পেট ও হাঁটা, ৪ সপ্তাহ'), summary: l('Core work plus walking. Combine with the food plan for best results over time.', 'পেটের ব্যায়ামের সাথে হাঁটা। সময়ের সাথে ভালো ফলের জন্য খাবার পরিকল্পনার সাথে মিলিয়ে নিন।'), durationDays: 28, minutes: 20, level: 'BEGINNER', imageKey: 'art-walk', audience: 'ALL', areaId: 'FITNESS', schedule: plan(28, ['core-low-impact', 'walk-20', 'abs-beginner', 'walk-20', null, 'core-low-impact', 'walk-20']) },
  { id: 'p2_posture', slug: 'posture-4-weeks', category: 'FITNESS', title: l('Posture and flexibility, 4 weeks', 'দেহভঙ্গি ও নমনীয়তা, ৪ সপ্তাহ'), summary: l('Stand taller and move easier. Adult height does not change with exercise.', 'সোজা হয়ে দাঁড়ান, সহজে চলুন। ব্যায়ামে প্রাপ্তবয়স্কের উচ্চতা বাড়ে না।'), durationDays: 28, minutes: 6, level: 'BEGINNER', imageKey: 'art-study', audience: 'ALL', areaId: 'FITNESS', schedule: plan(28, ['posture-flex', 'desk-break', 'posture-flex', 'morning-mobility', 'posture-flex', null, 'desk-break']) },
  { id: 'p2_women', slug: 'women-low-impact', category: 'FITNESS', title: l('Women’s low impact, 4 weeks', 'নারীদের কম ঝাঁকুনির ব্যায়াম, ৪ সপ্তাহ'), summary: l('Hips, legs and core, no jumping.', 'লাফ ছাড়া কোমর, পা ও পেট।'), durationDays: 28, minutes: 8, level: 'BEGINNER', imageKey: 'art-plank', audience: 'WOMEN', areaId: 'FITNESS', schedule: plan(28, ['women-low-impact', 'walk-20', 'women-low-impact', null, 'women-low-impact', 'morning-mobility', null]) },
  { id: 'p2_kids', slug: 'kids-3-weeks', category: 'FITNESS', title: l('Kids’ superhero weeks', 'শিশুদের সুপারহিরো সপ্তাহ'), summary: l('Three weeks of play for children, with a parent. No weight talk.', 'অভিভাবকের সাথে শিশুদের তিন সপ্তাহের খেলা। ওজনের কথা নেই।'), durationDays: 21, minutes: 10, level: 'BEGINNER', imageKey: 'art-walk', audience: 'KIDS', areaId: 'FITNESS', schedule: plan(21, ['kids-fun', 'kids-fun', null]) },
  { id: 'p2_face', slug: 'face-yoga-30', category: 'FITNESS', title: l('Face yoga, 30 days', 'ফেস ইয়োগা, ৩০ দিন'), summary: l('Relaxing face and neck routine with daily skincare.', 'প্রতিদিনের ত্বকের যত্নসহ আরামদায়ক মুখ ও ঘাড়ের রুটিন।'), durationDays: 30, minutes: 6, level: 'BEGINNER', imageKey: 'art-calm', audience: 'ALL', areaId: 'HEALTH', schedule: plan(30, ['face-yoga', 'skincare-day']) },
  { id: 'p2_5k', slug: 'first-5k', category: 'FITNESS', title: l('My first 5K, 8 weeks', 'আমার প্রথম ৫কে, ৮ সপ্তাহ'), summary: l('Walk-jog sessions three times a week, tracked with GPS.', 'সপ্তাহে তিন দিন হাঁটা-দৌড়, জিপিএস দিয়ে ট্র্যাক।'), durationDays: 56, minutes: 25, level: 'BEGINNER', imageKey: 'art-walk', audience: 'ALL', areaId: 'FITNESS', schedule: plan(56, ['run-5k-w1', null, 'walk-20', 'run-5k-w1', null, 'run-5k-w1', null]) },
  { id: 'p2_gym', slug: 'gym-starter', category: 'FITNESS', title: l('Gym starter, 3 days a week', 'জিম স্টার্টার, সপ্তাহে ৩ দিন'), summary: l('Learn the basics and log your sets.', 'মূল বিষয় শিখুন, সেট লিখে রাখুন।'), durationDays: 28, minutes: 40, level: 'BEGINNER', imageKey: 'art-plank', audience: 'ALL', areaId: 'FITNESS', schedule: plan(28, ['gym-starter-a', null, 'gym-starter-a', null, 'gym-starter-a', null, null]) },
];
export const programs2: ProgramRow[] = [];
P.forEach((p, i) => {
  programs2.push({ ...p, variantOf: null, sortOrder: 100 + i * 2 });
  programs2.push({
    ...p, id: `${p.id}_ramadan`, slug: `${p.slug}-ramadan`, variantOf: p.id, sortOrder: 101 + i * 2, minutes: Math.max(5, Math.round(p.minutes * 0.6)),
    title: l(`${(p.title as L).en} · Ramadan`, `${(p.title as L).bn} · রমজান`),
    summary: l('Lighter sessions, scheduled after iftar. Drink water first.', 'হালকা সেশন, ইফতারের পরে। আগে পানি পান করুন।'),
    schedule: p.schedule.map((s, d) => (s === null || d % 3 === 2 ? null : p.audience === 'KIDS' ? s : 'ramadan-light')),
  });
});

/**
 * Master Prompt Part K.3: every feature is connected to the plan. Each module that gives the person something to do at
 * a time is a provider: it says whether it fits the person, lists what can be added (catalog) and knows how a
 * completion inside the feature ticks the plan (source). The "build my own plan" screen lists the catalog of every
 * eligible provider, grouped by the nine areas, with the AI suggestions (Part K.5) at the top.
 */
import { BadRequestException, Body, CallHandler, Controller, ExecutionContext, Get, Injectable, NestInterceptor, Post, Query } from '@nestjs/common';
import { Observable, tap } from 'rxjs';
import { anchorsOf, place, timeOfDay } from './anchors';
import { addDays, dstr, L, toDate, Uid } from './common';
import { Db } from './db';
import { DayService } from './days';
import { Who, whoOf, fits, audienceOfText } from './eligibility';
import { Feature, Features } from './features';
import { dec } from './sealed';
import { prayerTimes, tzOffset } from './prayer-times';
import { coordsFor } from './bd-places';

export const AREAS = ['FAITH', 'HEALTH', 'FITNESS', 'FOOD', 'MONEY', 'MIND', 'PEOPLE', 'WORK', 'HOME'] as const;
export type Area = (typeof AREAS)[number];

export type CatalogItem = {
  id: string; area: Area; key: string; title: L; sub?: L; icon: string; category: string; anchor: string; offset: number;
  weight: number; rrule?: string; link?: string; source?: string; mode?: 'TAP' | 'COUNT' | 'TIMER'; target?: number;
};
type Ctx = { uid: string; who: Who; on: (key: string) => boolean; religion: string | null; profession: string | null; today: string; db: any };

const l = (en: string, bn: string): L => ({ en, bn });
const I = (id: string, area: Area, key: string, en: string, bn: string, icon: string, category: string, anchor: string, offset: number, weight: number, more: Partial<CatalogItem> = {}): CatalogItem =>
  ({ id, area, key, title: l(en, bn), icon, category, anchor, offset, weight, ...more });

/** Part K.3 required providers. Each returns [] when it does not fit; `plannable` keys without one fail plan:coverage. */
export const PROVIDERS: { key: string; area: Area; catalog: (c: Ctx) => Promise<CatalogItem[]> | CatalogItem[] }[] = [
  // ---- faith
  { key: 'faith', area: 'FAITH', catalog: async (c) => {
    const rows = await c.db.taskTemplate.findMany({ where: { category: 'FAITH', isPublished: true, religionCode: c.religion ?? '__none' }, orderBy: { sortOrder: 'asc' } });
    return rows.map((t: any) => I(`tpl:${t.id}`, 'FAITH', 'faith', t.title.en, t.title.bn, t.icon, 'FAITH', t.anchor ?? 'WAKE', t.offsetMin ?? 0, t.defaultWeight, { link: '/faith', source: t.id.startsWith('tpl_') && ['tpl_fajr', 'tpl_dhuhr', 'tpl_asr', 'tpl_maghrib', 'tpl_isha'].includes(t.id) ? `prayer:${t.id.slice(4)}` : undefined }));
  } },
  { key: 'faith.quran', area: 'FAITH', catalog: (c) => c.religion !== 'ISLAM' ? [] : [
    I('quran-page', 'FAITH', 'faith.quran', 'Read one page of the Quran', 'কুরআনের এক পাতা পড়া', 'book-open', 'FAITH', 'WAKE', 25, 6, { link: '/quran', source: 'quran' }),
  ] },
  { key: 'faith.quran.hifz', area: 'FAITH', catalog: (c) => c.religion !== 'ISLAM' ? [] : [
    I('hifz', 'FAITH', 'faith.quran.hifz', 'Memorise and revise (hifz)', 'হিফজ: মুখস্থ ও রিভিশন', 'brain', 'FAITH', 'DINNER', 60, 6, { link: '/hifz', source: 'hifz' }),
  ] },
  { key: 'faith.adhkar', area: 'FAITH', catalog: (c) => c.religion !== 'ISLAM' ? [] : [
    I('adhkar-morning', 'FAITH', 'faith.adhkar', 'Morning remembrance', 'সকালের জিকির', 'sun', 'FAITH', 'WAKE', 15, 4, { link: '/dua-book' }),
    I('adhkar-evening', 'FAITH', 'faith.adhkar', 'Evening remembrance', 'সন্ধ্যার জিকির', 'moon', 'FAITH', 'DINNER', -60, 4, { link: '/dua-book' }),
  ] },
  // ---- fitness
  { key: 'fitness.routines', area: 'FITNESS', catalog: async (c) => {
    const rows = await c.db.guidedRoutine.findMany({ where: { status: 'PUBLISHED', type: { in: ['EXERCISE', 'STRETCH', 'YOGA', 'WALK'] } }, orderBy: { sortOrder: 'asc' }, take: 30 });
    return rows.filter((r: any) => fits(c.who, audienceOfText(`${r.slug} ${JSON.stringify(r.title)}`))).slice(0, 10)
      .map((r: any) => I(`routine:${r.slug}`, 'FITNESS', 'fitness.routines', r.title.en, r.title.bn, 'dumbbell', 'FITNESS', 'WAKE', 45, 6, { link: `/play/${r.slug}`, source: `routine:${r.slug}`, sub: l(`${Math.round((r.minutes ?? 10))} min`, `${Math.round(r.minutes ?? 10)} মিনিট`) }));
  } },
  { key: 'fitness.steps', area: 'FITNESS', catalog: () => [
    I('walk-20', 'FITNESS', 'fitness.steps', '20-minute walk', '২০ মিনিট হাঁটা', 'footprints', 'FITNESS', 'WAKE', 60, 6, { link: '/fitness', source: 'steps' }),
    I('steps-goal', 'FITNESS', 'fitness.steps', 'Reach your step goal', 'দিনের কদমের লক্ষ্য পূরণ', 'footprints', 'FITNESS', 'WORK_END', 90, 5, { link: '/fitness', source: 'steps' }),
  ] },
  { key: 'fitness.gym', area: 'FITNESS', catalog: () => [
    I('gym', 'FITNESS', 'fitness.gym', 'Gym session', 'জিম সেশন', 'dumbbell', 'FITNESS', 'WORK_END', 60, 8, { link: '/gym', source: 'gym', rrule: 'FREQ=WEEKLY;BYDAY=SA,MO,WE' }),
  ] },
  // ---- food
  { key: 'food', area: 'FOOD', catalog: () => [
    I('breakfast', 'FOOD', 'food', 'Breakfast', 'সকালের নাশতা', 'coffee', 'FOOD', 'BREAKFAST', 0, 4, { link: '/diet', source: 'meal:BREAKFAST' }),
    I('lunch', 'FOOD', 'food', 'Lunch', 'দুপুরের খাবার', 'utensils', 'FOOD', 'LUNCH', 0, 4, { link: '/diet', source: 'meal:LUNCH' }),
    I('dinner', 'FOOD', 'food', 'Dinner', 'রাতের খাবার', 'soup', 'FOOD', 'DINNER', 0, 4, { link: '/diet', source: 'meal:DINNER' }),
  ] },
  { key: 'food.water', area: 'FOOD', catalog: () => [
    I('water-8', 'FOOD', 'food.water', '8 glasses of water', '৮ গ্লাস পানি', 'droplet', 'FOOD', 'WAKE', 0, 5, { link: '/water', source: 'water', mode: 'COUNT', target: 8 }),
  ] },
  // ---- health
  { key: 'health.medicines', area: 'HEALTH', catalog: async (c) => {
    const rows = await c.db.medicineStock.findMany({ where: { userId: c.uid, active: true } });
    const rem = new Map((await c.db.reminder.findMany({ where: { userId: c.uid, kind: 'MEDICINE' } })).map((r: any) => [r.id, r]));
    return rows.map((m: any) => {
      const name = dec(m.nameEnc) || 'Medicine';
      const time = (rem.get(m.reminderId) as any)?.times?.[0] as string | undefined;
      return I(`med:${m.id}`, 'HEALTH', 'health.medicines', `Take ${name}`, `${name} খাওয়া`, 'pill', 'CUSTOM', time ? 'CLOCK' : 'BREAKFAST', time ? 0 : 0, 8, { link: '/health/medicines', source: `med:${m.id}`, ...(time ? { clock: time } : {}) } as any);
    });
  } },
  { key: 'health.sickMode', area: 'HEALTH', catalog: async (c) => {
    const hp = await c.db.healthProfile.findUnique({ where: { userId: c.uid }, select: { sick: true } });
    return hp?.sick ? [
      I('sick-fluids', 'HEALTH', 'health.sickMode', 'Fluids and rest', 'তরল খাবার ও বিশ্রাম', 'cup-soda', 'CUSTOM', 'WAKE', 60, 4, { link: '/bad-day' }),
      I('sick-temp', 'HEALTH', 'health.sickMode', 'Check temperature', 'জ্বর মাপা', 'thermometer', 'CUSTOM', 'LUNCH', 0, 3, { link: '/bad-day' }),
    ] : [];
  } },
  { key: 'health.cycle', area: 'HEALTH', catalog: () => [
    I('cycle-log', 'HEALTH', 'health.cycle', 'Log how your body feels', 'শরীরের অবস্থা লিখে রাখা', 'calendar-heart', 'CUSTOM', 'SLEEP', -60, 3, { link: '/health/cycle', source: 'cycle' }),
  ] },
  { key: 'health.conditionRules', area: 'HEALTH', catalog: (c) => [
    ...(c.who.conditions?.some((x) => /HYPERTENSION|BP/.test(x)) ? [I('bp-check', 'HEALTH', 'health.conditionRules', 'Check blood pressure', 'রক্তচাপ মাপা', 'heart-pulse', 'CUSTOM', 'WAKE', 30, 5, { link: '/plan?t=2', source: 'vital:BP' })] : []),
    ...(c.who.conditions?.some((x) => /DIABET/.test(x)) ? [I('sugar-check', 'HEALTH', 'health.conditionRules', 'Check blood sugar', 'সুগার মাপা', 'droplets', 'CUSTOM', 'BREAKFAST', -15, 5, { link: '/plan?t=2', source: 'vital:SUGAR' }),
      I('walk-after-meal', 'HEALTH', 'health.conditionRules', '10-minute walk after lunch', 'দুপুরের খাবারের পর ১০ মিনিট হাঁটা', 'footprints', 'FITNESS', 'LUNCH', 30, 4, { link: '/fitness', source: 'steps' })] : []),
  ] },
  // ---- mind and sleep
  { key: 'mind.mood', area: 'MIND', catalog: () => [
    I('mood', 'MIND', 'mind.mood', 'How do you feel? (check-in)', 'মন কেমন? (চেক-ইন)', 'smile', 'MIND', 'SLEEP', -120, 3, { link: '/mood', source: 'mood' }),
  ] },
  { key: 'mind.gratitude', area: 'MIND', catalog: () => [
    I('gratitude', 'MIND', 'mind.gratitude', 'Write 3 things you are grateful for', 'কৃতজ্ঞতার ৩টি কথা লিখুন', 'heart', 'MIND', 'SLEEP', -90, 5, { link: '/mind', source: 'gratitude' }),
  ] },
  { key: 'mind.breathing', area: 'MIND', catalog: () => [
    I('breathe', 'MIND', 'mind.breathing', '5 minutes of calm breathing', '৫ মিনিট শান্ত শ্বাস', 'wind', 'MIND', 'LUNCH', 60, 4, { link: '/mind', source: 'breathing' }),
  ] },
  { key: 'mind', area: 'MIND', catalog: () => [
    I('wind-down', 'MIND', 'mind', 'Phone away, wind down', 'ফোন দূরে, ঘুমের প্রস্তুতি', 'smartphone', 'PHONE', 'SLEEP', -30, 5, { link: '/sleep' }),
    I('sleep', 'MIND', 'mind', 'Go to bed on time', 'সময়মতো ঘুমাতে যাওয়া', 'bed', 'SLEEP', 'SLEEP', 0, 6, { link: '/sleep', source: 'sleep' }),
  ] },
  // ---- work and study
  { key: 'work.study', area: 'WORK', catalog: (c) => [
    I('study-45', 'WORK', 'work.study', 'Study block, 45 minutes', '৪৫ মিনিট পড়াশোনা', 'graduation-cap', 'STUDY', c.profession === 'STUDENT' ? 'WORK_END' : 'DINNER', c.profession === 'STUDENT' ? 120 : -60, 8, { link: '/study', source: 'study' }),
    I('read-10', 'WORK', 'work.study', 'Read 10 pages', '১০ পৃষ্ঠা পড়া', 'book', 'STUDY', 'LUNCH', 30, 5, { link: '/study', source: 'study' }),
  ] },
  { key: 'work.studyBlocks', area: 'WORK', catalog: () => [
    I('focus-25', 'WORK', 'work.studyBlocks', 'Focus timer, 25 minutes', '২৫ মিনিট ফোকাস টাইমার', 'timer', 'WORK', 'WORK_START', 30, 5, { link: '/focus', source: 'focus' }),
  ] },
  { key: 'work', area: 'WORK', catalog: (c) => ['STUDENT', 'HOMEMAKER'].includes(c.profession ?? '') ? [] : [
    I('top3', 'WORK', 'work', 'Plan the top 3 tasks of the day', 'দিনের সেরা ৩টি কাজ ঠিক করুন', 'list-checks', 'WORK', 'WORK_START', 0, 5, { link: '/todos' }),
    I('deep-work', 'WORK', 'work', 'Deep work block, 90 minutes', '৯০ মিনিট মনোযোগী কাজ', 'briefcase', 'WORK', 'WORK_START', 60, 6, { link: '/focus', source: 'focus' }),
    I('eye-rest', 'WORK', 'work', 'Eye rest: every 20 minutes look 20 feet away for 20 seconds', 'চোখের বিশ্রাম: ২০ মিনিট পরপর ২০ ফুট দূরে ২০ সেকেন্ড তাকান', 'eye', 'HEALTH', 'WORK_START', 120, 3, { rrule: 'FREQ=WEEKLY;BYDAY=SU,MO,TU,WE,TH' }),
  ] },
  { key: 'work.todos', area: 'WORK', catalog: async (c) => {
    const n = await c.db.todo.count({ where: { userId: c.uid, done: false } }).catch(() => 0);
    return n ? [I('todos-3', 'WORK', 'work.todos', `Finish 3 of your ${n} to-dos`, `${n}টি কাজের মধ্যে ৩টি শেষ করা`, 'square-check', 'WORK', 'LUNCH', -60, 4, { link: '/todos', source: 'todo' })] : [];
  } },
  // ---- money
  { key: 'money.quickAdd', area: 'MONEY', catalog: () => [
    I('log-spend', 'MONEY', 'money.quickAdd', 'Note today’s spending', 'আজকের খরচ লিখে রাখুন', 'wallet', 'FINANCE', 'SLEEP', -120, 4, { link: '/finance/add?type=EXPENSE', source: 'money' }),
  ] },
  { key: 'money.bills', area: 'MONEY', catalog: async (c) => {
    const rows = await c.db.bill.findMany({ where: { userId: c.uid } });
    const month = c.today.slice(0, 7);
    return rows.filter((b: any) => b.paidMonth !== month).map((b: any) => I(`bill:${b.id}`, 'MONEY', 'money.bills', `Pay ${b.title}`, `${b.title} বিল দেওয়া`, 'receipt', 'FINANCE', 'WORK_END', 30, 5, { link: '/finance/bills', source: `bill:${b.id}`, rrule: 'FREQ=MONTHLY' }));
  } },
  { key: 'home.bazarPlanner', area: 'MONEY', catalog: () => [
    I('bazar', 'MONEY', 'home.bazarPlanner', 'Weekly bazar from the list', 'তালিকা দেখে সাপ্তাহিক বাজার', 'shopping-basket', 'FINANCE', 'WORK_END', 60, 4, { link: '/finance/shopping', rrule: 'FREQ=WEEKLY;BYDAY=FR' }),
  ] },
  // ---- people and family
  { key: 'people.calls', area: 'PEOPLE', catalog: () => [
    I('call-parents', 'PEOPLE', 'people.calls', 'Call your parents', 'বাবা-মাকে ফোন করুন', 'phone', 'FAMILY', 'WORK_END', 60, 5, { link: '/people' }),
  ] },
  { key: 'people', area: 'PEOPLE', catalog: () => [
    I('family-time', 'PEOPLE', 'people', 'Family time, no phone', 'পরিবারের সাথে সময়, ফোন ছাড়া', 'users', 'FAMILY', 'DINNER', 30, 6),
  ] },
  { key: 'kids', area: 'PEOPLE', catalog: async (c) => {
    const kids = await c.db.childProfile.findMany({ where: { parentUserId: c.uid }, select: { id: true, name: true } });
    return kids.flatMap((k: any) => [
      I(`kid-school:${k.id}`, 'PEOPLE', 'kids', `${k.name}: school time`, `${k.name}: স্কুলের সময়`, 'school', 'FAMILY', 'BREAKFAST', 30, 4, { link: `/kids/${k.id}` }),
      I(`kid-read:${k.id}`, 'PEOPLE', 'kids', `Read with ${k.name}`, `${k.name}-এর সাথে পড়া`, 'book-open', 'FAMILY', 'DINNER', -45, 5, { link: `/kids/${k.id}` }),
    ]);
  } },
  { key: 'social.circles', area: 'PEOPLE', catalog: async (c) => {
    const rows = await c.db.circleMember.findMany({ where: { userId: c.uid }, include: { circle: { select: { id: true, name: true } } } }).catch(() => []);
    return rows.map((m: any) => I(`circle:${m.circle.id}`, 'PEOPLE', 'social.circles', `Check in with ${m.circle.name}`, `${m.circle.name}-এ চেক-ইন`, 'users-round', 'CUSTOM', 'DINNER', 60, 3, { link: `/circles/${m.circle.id}` }));
  } },
  // ---- home, trips and goals
  { key: 'home.chores', area: 'HOME', catalog: () => [
    I('tidy-15', 'HOME', 'home.chores', 'Tidy up for 15 minutes', '১৫ মিনিট ঘর গোছানো', 'sparkles', 'CUSTOM', 'WORK_END', 45, 3, { link: '/chores' }),
  ] },
  { key: 'tours', area: 'HOME', catalog: async (c) => {
    const rows = await c.db.tourMember.findMany({ where: { userId: c.uid }, include: { tour: true } }).catch(() => []);
    return rows.filter((m: any) => m.tour.status !== 'DONE' && dstr(m.tour.startDate) >= c.today && dstr(m.tour.startDate) <= addDays(c.today, 14))
      .map((m: any) => I(`tour:${m.tour.id}`, 'HOME', 'tours', `Get ready for ${m.tour.title}`, `${m.tour.title}-এর প্রস্তুতি`, 'backpack', 'CUSTOM', 'DINNER', 45, 3, { link: `/trips/${m.tour.id}` }));
  } },
  { key: 'tasks', area: 'HOME', catalog: async (c) => {
    const rows = await c.db.goal.findMany({ where: { userId: c.uid } });
    return rows.filter((g: any) => g.progress < g.target).slice(0, 5).map((g: any) => I(`goal:${g.id}`, 'HOME', 'tasks', `Work on: ${g.title}`, `লক্ষ্যের কাজ: ${g.title}`, 'target', 'CUSTOM', 'LUNCH', 90, 4, { link: '/goals' }));
  } },
];

/** What to say when an area is empty, and where to fill it. */
/** Onboarding templates that are the same thing as a catalog item. */
const TEMPLATE_SAME: Record<string, string> = { tpl_walk: 'walk-20', tpl_breakfast: 'breakfast' };

export const EMPTY_HINT: Record<Area, { text: L; link: string }> = {
  FAITH: { text: l('Choose your faith in settings to see its routines.', 'ধর্মের রুটিন দেখতে সেটিংসে ধর্ম বেছে নিন।'), link: '/settings' },
  HEALTH: { text: l('Add a medicine or fill your health profile.', 'ওষুধ যোগ করুন বা স্বাস্থ্য প্রোফাইল পূরণ করুন।'), link: '/health/medicines' },
  FITNESS: { text: l('Turn on fitness to see workouts.', 'ব্যায়াম দেখতে ফিটনেস চালু করুন।'), link: '/areas' },
  FOOD: { text: l('Turn on food to see meals and water.', 'খাবার ও পানি দেখতে খাবার চালু করুন।'), link: '/areas' },
  MONEY: { text: l('Add a bill to plan its payment.', 'বিল যোগ করলে তার দিন প্ল্যানে আসবে।'), link: '/finance/bills' },
  MIND: { text: l('Turn on mind to see check-ins.', 'চেক-ইন দেখতে মন চালু করুন।'), link: '/areas' },
  PEOPLE: { text: l('Add family or join a circle.', 'পরিবার যোগ করুন বা সার্কেলে যোগ দিন।'), link: '/people' },
  WORK: { text: l('Add a to-do or set your work times.', 'কাজ যোগ করুন বা কাজের সময় ঠিক করুন।'), link: '/settings/times' },
  HOME: { text: l('Add a goal or plan a tour.', 'লক্ষ্য যোগ করুন বা ট্যুর প্ল্যান করুন।'), link: '/goals' },
};

const BAND_AGE: Record<string, number> = { '13-17': 15, '18-29': 24, '30-44': 37, '45-64': 55, '65+': 70 };

/**
 * Part K.5: picks for this person from the eligible catalog only, each with a one-line reason. Rules from CDC sleep and
 * WHO 2020 activity guidance; never calorie items for under-18s.
 */
export function suggest(items: CatalogItem[], c: { who: Who; bmi?: number | null; profession?: string | null; gym?: boolean }): { id: string; why: L }[] {
  const has = (id: string) => items.some((i) => i.id === id);
  const firstRoutine = items.find((i) => i.id.startsWith('routine:'));
  const out: { id: string; why: L }[] = [];
  const age = BAND_AGE[c.who.ageBand ?? ''] ?? null;
  const add = (id: string | undefined, why: L) => { if (id && has(id) && !out.some((o) => o.id === id)) out.push({ id, why }); };
  if (age != null && age >= 65) {
    const bal = items.find((i) => /balance|chair|mobility/i.test(i.id));
    add(bal?.id ?? firstRoutine?.id, l(`You are ${age}+, so balance and strength 3 days a week (WHO).`, `আপনার বয়স ৬৫+, তাই সপ্তাহে ৩ দিন ব্যালান্স ও শক্তির ব্যায়াম (WHO)।`));
    for (const m of items.filter((i) => i.id.startsWith('med:'))) add(m.id, l('Medicines come first.', 'ওষুধ সবার আগে।'));
  }
  if (age != null && age < 18) add('study-45', l('Study blocks fit your school day; sleep 8-10 hours (CDC).', 'স্কুলের দিনের সাথে পড়ার সময়; ৮-১০ ঘণ্টা ঘুম (CDC)।'));
  if (c.bmi != null && c.bmi >= 25) add('walk-20', l('A daily low-impact walk helps with weight, gentle on joints.', 'প্রতিদিন হালকা হাঁটা ওজন কমাতে সাহায্য করে, হাঁটুর ওপর চাপ কম।'));
  if (c.bmi != null && c.bmi < 18.5) add(firstRoutine?.id, l('Strength training and regular meals help you gain healthy weight.', 'শক্তির ব্যায়াম আর নিয়মিত খাবার স্বাস্থ্যকর ওজন বাড়ায়।'));
  if (c.who.conditions?.some((x) => /HYPERTENSION|BP/.test(x))) add('bp-check', l('You have high blood pressure, so a daily check.', 'আপনার উচ্চ রক্তচাপ, তাই প্রতিদিন মাপা।'));
  if (c.who.conditions?.some((x) => /DIABET/.test(x))) add('sugar-check', l('You have diabetes, so check sugar before breakfast.', 'আপনার ডায়াবেটিস, তাই নাশতার আগে সুগার মাপা।'));
  if (c.gym) add('gym', l('You go to a gym, so 3 sessions a week.', 'আপনি জিমে যান, তাই সপ্তাহে ৩টি সেশন।'));
  add('water-8', l('Water through the day keeps energy up.', 'সারাদিন পানি খেলে শক্তি থাকে।'));
  add('walk-20', l('150 minutes of moderate activity a week (WHO): 20 minutes a day gets you there.', 'সপ্তাহে ১৫০ মিনিট মাঝারি ব্যায়াম (WHO): দিনে ২০ মিনিট হাঁটলেই হয়।'));
  add('sleep', l(age != null && age >= 65 ? 'Sleep 7-8 hours (CDC).' : 'Sleep 7 hours or more (CDC).', age != null && age >= 65 ? '৭-৮ ঘণ্টা ঘুম (CDC)।' : '৭ ঘণ্টা বা তার বেশি ঘুম (CDC)।'));
  return out.slice(0, 6);
}

@Controller('plan')
export class PlanController {
  constructor(private db: Db, private days: DayService, private features: Features) {}

  async ctx(uid: string): Promise<Ctx & { bmi: number | null; gym: boolean }> {
    const [{ profile, today }, who, map, hp] = await Promise.all([
      this.days.ctx(uid), whoOf(this.db, uid), this.features.resolve(uid),
      this.db.healthProfile.findUnique({ where: { userId: uid }, select: { heightCm: true, weightKg: true, activity: true } }).catch(() => null),
    ]);
    const bmi = hp?.heightCm && hp?.weightKg ? Math.round((hp.weightKg / (hp.heightCm / 100) ** 2) * 10) / 10 : null;
    return {
      uid, who, today, db: this.db, religion: profile.religionCode, profession: profile.professionCode, bmi,
      gym: (profile.settings as any)?.gym === true || hp?.activity === 'GYM', on: (key: string) => (map[key] ?? map[`area.${key}`] ?? 'ON') === 'ON',
    };
  }

  /** Every catalog item this person may add (used by the life analysis, M46). */
  async itemsFor(uid: string) {
    const c = await this.ctx(uid);
    const items: CatalogItem[] = [];
    for (const p of PROVIDERS) if (c.on(p.key)) items.push(...(await p.catalog(c)).filter((i) => c.on(i.key)));
    return items;
  }

  /** Every eligible provider's items, grouped by the nine areas, with AI picks on top (K.3). */
  @Feature('tasks.routineBuilder') @Get('catalog') async catalog(@Uid() uid: string, @Query('q') q?: string) {
    const c = await this.ctx(uid);
    const a = anchorsOf((await this.db.profile.findUnique({ where: { userId: uid } })) ?? {});
    const mine = await this.db.userTask.findMany({ where: { userId: uid, active: true }, select: { id: true, source: true, catalogId: true, templateId: true, title: true } });
    const items: CatalogItem[] = [];
    for (const p of PROVIDERS) if (c.on(p.key)) items.push(...(await p.catalog(c)).filter((i) => c.on(i.key)));
    await this.adopt(mine, items);
    const added = new Set(mine.flatMap((t) => [t.catalogId, t.templateId ? `tpl:${t.templateId}` : null]).filter(Boolean) as string[]);
    const s = q?.trim().toLowerCase();
    const shown = s ? items.filter((i) => `${i.title.en} ${i.title.bn}`.toLowerCase().includes(s)) : items;
    const prof = await this.db.profile.findUnique({ where: { userId: uid }, select: { timezone: true, settings: true, city: true } });
    const ps = (prof?.settings ?? {}) as any;
    const pt = prayerTimes(c.today, { method: ps.prayerMethod, madhab: ps.madhab, ...coordsFor(ps, prof?.city), tz: tzOffset(prof?.timezone ?? 'Asia/Dhaka', c.today) });
    const timeOf = (i: CatalogItem) => (i as any).clock ?? (i.anchor === 'PRAYER' ? pt[i.source?.split(':')[1] as keyof typeof pt] ?? null : place(i.anchor, i.offset, a));
    const view = (i: CatalogItem) => ({ ...i, time: timeOf(i), added: added.has(i.id) });
    return {
      suggestions: suggest(items, c).map((x) => ({ ...view(items.find((i) => i.id === x.id)!), why: x.why })),
      areas: AREAS.map((area) => {
        const list = shown.filter((i) => i.area === area);
        return { area, count: list.length, items: list.map(view), empty: list.length ? null : EMPTY_HINT[area] };
      }),
    };
  }

  /**
   * Plan items made before the catalog (onboarding templates, Life OS, programs) that are the same thing as a catalog
   * item get its id, source and link once, so the builder shows them as added and the feature ticks them too.
   */
  private async adopt(mine: { id: string; source: string | null; catalogId: string | null; templateId: string | null; title: any }[], items: CatalogItem[]) {
    const norm = (s?: string) => (s ?? '').trim().toLowerCase();
    for (const t of mine) {
      if (t.catalogId) continue;
      const i = items.find((x) => (t.templateId && TEMPLATE_SAME[t.templateId] === x.id) || (norm(x.title.bn) && norm(x.title.bn) === norm(t.title?.bn)) || norm(x.title.en) === norm(t.title?.en));
      if (!i || mine.some((m) => m.catalogId === i.id)) continue;
      await this.db.userTask.update({ where: { id: t.id }, data: { catalogId: i.id, source: t.source ?? i.source ?? null, link: i.link ?? null } });
      t.catalogId = i.id;
    }
  }

  /** Adds one catalog item to the plan, placed on its anchor. */
  @Feature('tasks.routineBuilder') @Post('add') async add(@Uid() uid: string, @Body() b: { id: string }) {
    const c = await this.ctx(uid);
    let item: CatalogItem | undefined;
    for (const p of PROVIDERS) if (!item && c.on(p.key)) item = (await p.catalog(c)).find((i) => i.id === b?.id && c.on(i.key));
    if (!item) throw new BadRequestException('This item is not available for you');
    if (await this.db.userTask.findFirst({ where: { userId: uid, active: true, catalogId: item.id } })) return { ok: true, already: true };
    const prof = await this.db.profile.findUniqueOrThrow({ where: { userId: uid } });
    const clock = (item as any).clock as string | undefined;
    const time = clock ?? place(item.anchor, item.offset, anchorsOf(prof));
    const tplId = item.id.startsWith('tpl:') ? item.id.slice(4) : null;
    const row = await this.db.userTask.create({
      data: {
        userId: uid, templateId: tplId, catalogId: item.id, source: item.source ?? null, link: item.link ?? null, title: item.title as object,
        category: item.category as any, anchor: clock ? 'CLOCK' : item.anchor, offsetMin: clock ? 0 : item.offset, time, timeOfDay: timeOfDay(time) as any,
        weight: item.weight, icon: item.icon, rrule: item.rrule ?? 'FREQ=DAILY', startDate: toDate(c.today), areaId: item.area,
        mode: item.mode ?? 'TAP', target: item.target ?? null,
      },
    });
    await this.days.recompute(uid, c.today);
    return { ok: true, task: row };
  }
}

/**
 * K.3 "both directions": a completion inside a feature (water glass, routine session, mood check-in, ...) ticks the
 * plan items fed by that source. COUNT items add one; others are marked done.
 */
export async function tickSource(db: any, days: DayService, userId: string, src: string, date?: string) {
  const [source, abs] = src.split('#');
  const set = abs !== undefined ? Number(abs) : null;
  const day = date ?? (await days.ctx(userId)).today;
  const tasks = await db.userTask.findMany({ where: { userId, active: true, source } });
  for (const t of tasks) {
    if (t.mode === 'COUNT' && t.target) {
      const key = { userTaskId_date: { userTaskId: t.id, date: toDate(day) } };
      const p = await db.taskProgress.upsert({ where: key, create: { userId, userTaskId: t.id, date: toDate(day), count: set ?? 1 }, update: set != null ? { count: set } : { count: { increment: 1 } } });
      if (p.count >= t.target) await days.log(userId, t.id, day, 'DONE');
      else if (set != null) await days.log(userId, t.id, day, 'PENDING');
    } else await days.log(userId, t.id, day, 'DONE');
  }
  return tasks.length;
}

/** Which feature events feed which plan sources (K.3 "both directions"). Returns the sources a request ticks. */
export function sourcesOf(method: string, path: string, params: Record<string, string>, body: any): string[] {
  const p = path.replace(/^\/?v1\//, '').replace(/^\//, '').split('?')[0];
  const m = method.toUpperCase();
  // Water saves the day's total, so the plan item's count is set to it (water#N).
  if (m === 'PUT' && p === 'water' && body?.glasses !== undefined && !body?.date) return [`water#${Math.max(0, Math.round(Number(body.glasses) || 0))}`];
  if (m === 'PUT' && p === 'sleep') return ['sleep'];
  if (m === 'POST' && p === 'steps') return ['steps'];
  if (m === 'POST' && p === 'gym/logs') return ['gym'];
  if (m === 'POST' && (p === 'quran/state' || /^reading-plans\/[^/]+\/read$/.test(p))) return ['quran'];
  if (m === 'POST' && /^quran\/hifz\/[^/]+\/review$/.test(p)) return ['hifz'];
  if (m === 'POST' && p === 'health/cycle/log') return ['cycle'];
  if (m === 'POST' && p === 'food-log') return [`meal:${String(body?.slot ?? body?.meal ?? '').toUpperCase()}`];
  if (/^finance\/bills\/[^/]+\/pay$/.test(p) && !body?.undo) return [`bill:${params.id ?? p.split('/')[2]}`];
  if (m === 'POST' && p.startsWith('r/')) {
    const name = params.name ?? p.split('/')[1];
    if (name === 'moods') return ['mood'];
    if (name === 'transactions') return ['money'];
    if (name === 'study') return [body?.kind === 'FOCUS' ? 'focus' : 'study', 'focus'];
    if (name === 'vitals') return [`vital:${String(body?.kind ?? '').toUpperCase()}`];
    if (name === 'meals') return [`meal:${String(body?.slot ?? '').toUpperCase()}`];
  }
  if (m === 'PATCH' && /^r\/todos\/[^/]+$/.test(p) && body?.done === true) return ['todo'];
  return [];
}

@Injectable()
export class PlanTickInterceptor implements NestInterceptor {
  constructor(private db: Db, private days: DayService) {}
  intercept(ctx: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = ctx.switchToHttp().getRequest();
    const uid: string | undefined = req.user?.id;
    const sources = uid && req.method !== 'GET' ? sourcesOf(req.method, req.path ?? req.url ?? '', req.params ?? {}, req.body) : [];
    if (!sources.length) return next.handle();
    return next.handle().pipe(tap(() => {
      // After the feature saved its own record; a failure here never breaks the feature.
      (async () => { for (const s of new Set(sources)) await tickSource(this.db, this.days, uid!, s); })().catch(() => undefined);
    }));
  }
}

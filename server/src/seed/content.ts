import { l } from '../common';

export const religions = [
  { code: 'ISLAM', name: l('Islam', 'ইসলাম'), weeklyReviewDay: 5 },
  { code: 'CHRISTIANITY', name: l('Christianity', 'খ্রিষ্টধর্ম'), weeklyReviewDay: 0 },
  { code: 'HINDUISM', name: l('Hinduism', 'হিন্দুধর্ম'), weeklyReviewDay: 0 },
  { code: 'BUDDHISM', name: l('Buddhism', 'বৌদ্ধধর্ম'), weeklyReviewDay: 0 },
  // Redesign (Figma 07): Jewish, Sikh and secular join the list; their days use the general theme.
  { code: 'JUDAISM', name: l('Judaism', 'ইহুদিধর্ম'), weeklyReviewDay: 6 },
  { code: 'SIKHISM', name: l('Sikhism', 'শিখধর্ম'), weeklyReviewDay: 0 },
  { code: 'SECULAR', name: l('Not religious', 'ধর্মনিরপেক্ষ'), weeklyReviewDay: 5 },
  { code: 'NONE', name: l('Prefer not to say', 'বলতে চাই না'), weeklyReviewDay: 5 },
  { code: 'OTHER', name: l('Other', 'অন্যান্য'), weeklyReviewDay: 5 },
].map((r, i) => ({ ...r, sortOrder: i }));

export const professions = [
  ['STUDENT', 'Student', 'শিক্ষার্থী', 'book'], ['OFFICE', 'Office job', 'চাকরিজীবী', 'briefcase'], ['BUSINESS', 'Business', 'ব্যবসায়ী', 'store'],
  ['HOMEMAKER', 'Homemaker', 'গৃহিণী', 'home'], ['TEACHER', 'Teacher', 'শিক্ষক', 'graduation-cap'], ['FREELANCER', 'Freelancer', 'ফ্রিল্যান্সার', 'laptop'],
  ['FARMER', 'Farmer', 'কৃষক', 'sprout'], ['OTHER', 'Something else', 'অন্য কিছু', 'user'],
].map(([code, en, bn, icon], i) => ({ code, name: l(en, bn), icon, sortOrder: i }));

type T = [id: string, category: string, timeOfDay: string, time: string | null, weight: number, icon: string, en: string, bn: string, religion?: string | null, profession?: string | null, core?: boolean];
const T: T[] = [
  ['wake', 'SLEEP', 'MORNING', '06:00', 3, 'sunrise', 'Wake up', 'ঘুম থেকে ওঠা', null, null, true],
  ['fajr', 'FAITH', 'MORNING', '05:05', 10, 'moon', 'Fajr prayer', 'ফজরের নামাজ', 'ISLAM'],
  ['dhuhr', 'FAITH', 'MIDDAY', '13:15', 10, 'moon', 'Dhuhr prayer', 'যোহরের নামাজ', 'ISLAM'],
  ['asr', 'FAITH', 'AFTERNOON', '16:00', 10, 'moon', 'Asr prayer', 'আসরের নামাজ', 'ISLAM'],
  ['maghrib', 'FAITH', 'EVENING', '17:20', 10, 'moon', 'Maghrib prayer', 'মাগরিবের নামাজ', 'ISLAM'],
  ['isha', 'FAITH', 'NIGHT', '19:00', 10, 'moon', 'Isha prayer', 'এশার নামাজ', 'ISLAM'],
  ['quran', 'FAITH', 'MORNING', '05:30', 6, 'book-open', 'Read the Qur’an for 10 minutes', '১০ মিনিট কুরআন তিলাওয়াত', 'ISLAM'],
  ['puja', 'FAITH', 'MORNING', '06:30', 8, 'flame', 'Morning prayer', 'সকালের প্রার্থনা', 'HINDUISM'],
  ['gita', 'FAITH', 'EVENING', '20:00', 6, 'book-open', 'Read a page of scripture', 'ধর্মগ্রন্থের এক পাতা পাঠ', 'HINDUISM'],
  ['meditate', 'FAITH', 'MORNING', '06:30', 8, 'flower', 'Meditate for 10 minutes', '১০ মিনিট ধ্যান', 'BUDDHISM'],
  ['bible', 'FAITH', 'MORNING', '06:30', 8, 'book-open', 'Morning prayer and reading', 'সকালের প্রার্থনা ও পাঠ', 'CHRISTIANITY'],
  ['gratitude', 'MIND', 'NIGHT', '21:30', 5, 'heart', 'Write 3 things you are grateful for', 'কৃতজ্ঞতার ৩টি কথা লিখুন', null, null, true],
  ['water', 'FOOD', 'MORNING', '06:00', 5, 'droplet', 'Glass of water after waking', 'ঘুম থেকে উঠে এক গ্লাস পানি', null, null, true],
  ['walk', 'FITNESS', 'MORNING', '07:00', 6, 'footprints', '20-minute walk', '২০ মিনিট হাঁটা', null, null, true],
  ['stretch', 'FITNESS', 'EVENING', '18:30', 4, 'dumbbell', 'Evening stretch', 'সন্ধ্যার স্ট্রেচিং'],
  ['breakfast', 'FOOD', 'MORNING', '08:00', 4, 'utensils', 'Breakfast', 'সকালের নাশতা'],
  ['read', 'STUDY', 'AFTERNOON', '14:00', 5, 'book', 'Read 10 pages', '১০ পৃষ্ঠা পড়া', null, null, true],
  ['study', 'STUDY', 'EVENING', '19:30', 8, 'graduation-cap', 'Study block, 45 minutes', '৪৫ মিনিট পড়াশোনা', null, 'STUDENT'],
  ['plan', 'WORK', 'MORNING', '09:00', 5, 'list-checks', 'Plan the top 3 tasks of the day', 'দিনের সেরা ৩টি কাজ ঠিক করুন', null, 'OFFICE'],
  ['accounts', 'WORK', 'EVENING', '20:30', 5, 'calculator', 'Write up today’s sales', 'আজকের বেচাকেনার হিসাব', null, 'BUSINESS'],
  ['expense', 'FINANCE', 'NIGHT', '21:00', 4, 'wallet', 'Note today’s spending', 'আজকের খরচ লিখে রাখুন', null, null, true],
  ['family', 'FAMILY', 'NIGHT', '21:30', 6, 'users', 'Family time, no phone', 'পরিবারের সাথে সময়, ফোন ছাড়া'],
  ['parents', 'FAMILY', 'EVENING', '18:00', 5, 'phone', 'Call your parents', 'বাবা-মাকে ফোন করুন'],
  ['phone', 'PHONE', 'NIGHT', '22:00', 5, 'smartphone', 'Phone away 30 minutes before bed', 'ঘুমের ৩০ মিনিট আগে ফোন দূরে'],
  ['sleep', 'SLEEP', 'NIGHT', '23:00', 6, 'bed', 'Go to bed on time', 'সময়মতো ঘুমাতে যাওয়া'],
];
/** Part K.2: where each template sits in the person's own day. The time column above is only the fallback. */
const ANCHOR: Record<string, [string, number]> = {
  wake: ['WAKE', 0], fajr: ['PRAYER', 0], dhuhr: ['PRAYER', 0], asr: ['PRAYER', 0], maghrib: ['PRAYER', 0], isha: ['PRAYER', 0],
  quran: ['WAKE', 20], puja: ['WAKE', 30], gita: ['DINNER', -30], meditate: ['WAKE', 30], bible: ['WAKE', 30],
  gratitude: ['SLEEP', -90], water: ['WAKE', 0], walk: ['WAKE', 60], stretch: ['WORK_END', 90], breakfast: ['BREAKFAST', 0],
  read: ['LUNCH', 30], study: ['DINNER', -60], plan: ['WORK_START', 0], accounts: ['DINNER', 0], expense: ['SLEEP', -120],
  family: ['SLEEP', -90], parents: ['WORK_END', 60], phone: ['SLEEP', -30], sleep: ['SLEEP', 0],
};
export const taskTemplates = T.map(([id, category, timeOfDay, time, defaultWeight, icon, en, bn, religionCode, professionCode, isCore], i) => ({
  id: `tpl_${id}`, category, timeOfDay, time, defaultWeight, icon, title: l(en, bn), religionCode: religionCode ?? null, professionCode: professionCode ?? null, isCore: !!isCore, sortOrder: i,
  anchor: ANCHOR[id]?.[0] ?? null, offsetMin: ANCHOR[id]?.[1] ?? 0,
}));

type Pg = [slug: string, category: string, image: string, days: number, minutes: number, en: string, bn: string, sen: string, sbn: string, weeks: [string, string, string, string][]];
const P: Pg[] = [
  ['morning-walk', 'FITNESS', 'art-walk', 28, 20, 'Morning walk habit', 'সকালে হাঁটার অভ্যাস', 'A gentle start, then a little more each week.', 'ধীরে শুরু, প্রতি সপ্তাহে একটু করে বেশি।', [
    ['Build the habit', '10 minute walks, light stretch', 'অভ্যাস গড়ুন', '১০ মিনিট হাঁটা, হালকা স্ট্রেচ'], ['A little longer', '15 minute walks, core basics', 'আরেকটু বেশি', '১৫ মিনিট হাঁটা, পেটের সহজ ব্যায়াম'],
    ['Add strength', 'Home workout on 3 days', 'শক্তি বাড়ান', '৩ দিন ঘরে ব্যায়াম'], ['Keep it going', '20 minutes, your choice', 'চালিয়ে যান', '২০ মিনিট, আপনার পছন্দমতো']]],
  ['home-workout', 'FITNESS', 'art-plank', 30, 20, 'Home workout, no equipment', 'ঘরে ব্যায়াম, কোনো যন্ত্র ছাড়া', 'Simple moves for a stronger body in 30 days.', '৩০ দিনে শরীর মজবুত করার সহজ ব্যায়াম।', [
    ['Learn the moves', 'Wall push-ups, chair squats', 'ব্যায়াম শিখুন', 'দেয়ালে পুশ-আপ, চেয়ার স্কোয়াট'], ['Steady sets', '2 sets of each move', 'নিয়মিত সেট', 'প্রতিটি ব্যায়াম ২ সেট'],
    ['More strength', 'Plank and lunges added', 'আরও শক্তি', 'প্ল্যাঙ্ক ও লাঞ্জ যোগ'], ['Full session', '3 sets, 20 minutes', 'পূর্ণ সেশন', '৩ সেট, ২০ মিনিট']]],
  ['water-habit', 'FOOD', 'water', 21, 5, 'Drink enough water', 'পর্যাপ্ত পানি পান', 'Reach 8 glasses a day in three weeks.', 'তিন সপ্তাহে দিনে ৮ গ্লাসে পৌঁছান।', [
    ['Morning glass', 'One glass after waking', 'সকালের গ্লাস', 'ঘুম থেকে উঠে এক গ্লাস'], ['With every meal', 'A glass with each meal', 'প্রতি বেলায়', 'প্রতি বেলা খাবারের সাথে এক গ্লাস'],
    ['Eight a day', 'Carry a bottle with you', 'দিনে আট গ্লাস', 'সাথে একটি বোতল রাখুন'], ['Keep it', 'Make it automatic', 'ধরে রাখুন', 'অভ্যাসে পরিণত করুন']]],
  ['focus-study', 'STUDY', 'art-study', 28, 45, 'Study with focus', 'মনোযোগ দিয়ে পড়াশোনা', 'Short timed blocks that add up.', 'ছোট ছোট সময় ধরে পড়া, যা জমে বড় হয়।', [
    ['One block a day', '25 minutes, phone away', 'দিনে এক ব্লক', '২৫ মিনিট, ফোন দূরে'], ['Two blocks', 'Short break in between', 'দুই ব্লক', 'মাঝে ছোট বিরতি'],
    ['Review days', 'Revise on Friday', 'রিভিশনের দিন', 'শুক্রবার রিভিশন'], ['Your rhythm', 'Plan the week yourself', 'নিজের ছন্দ', 'নিজেই সপ্তাহ সাজান']]],
  ['quran-daily', 'FAITH', 'quran', 30, 10, 'Qur’an every day', 'প্রতিদিন কুরআন', 'Ten quiet minutes after Fajr.', 'ফজরের পর শান্ত ১০ মিনিট।', [
    ['A page a day', 'Read with meaning', 'দিনে এক পাতা', 'অর্থসহ পড়ুন'], ['Same time, same place', 'After Fajr', 'একই সময়, একই জায়গা', 'ফজরের পর'],
    ['Reflect', 'Note one verse that stays with you', 'ভাবুন', 'মনে দাগ কাটা একটি আয়াত লিখে রাখুন'], ['Share', 'Tell someone what you learned', 'ভাগ করুন', 'কাউকে বলুন কী শিখলেন']]],
  ['save-first', 'FINANCE', 'money', 30, 5, 'Save first, spend after', 'আগে সঞ্চয়, পরে খরচ', 'A month of knowing where your money goes.', 'এক মাস, টাকা কোথায় যায় তা জানার।', [
    ['Write it down', 'Note every expense', 'লিখে রাখুন', 'প্রতিটি খরচ লিখুন'], ['Find the leaks', 'Look at your top 3 categories', 'ফাঁক খুঁজুন', 'সবচেয়ে বেশি খরচের ৩টি খাত দেখুন'],
    ['Set a budget', 'Give each taka a job', 'বাজেট করুন', 'প্রতিটি টাকার কাজ ঠিক করুন'], ['Pay yourself first', 'Move savings on day 1', 'আগে নিজেকে দিন', 'মাসের প্রথম দিনেই সঞ্চয় সরান']]],
  ['calm-mind', 'MIND', 'art-calm', 21, 10, 'A calmer mind', 'শান্ত মন', 'Breathing, sleep and a daily check-in.', 'শ্বাসের ব্যায়াম, ঘুম আর প্রতিদিনের মন-খবর।', [
    ['Breathe', '2 minutes, twice a day', 'শ্বাস নিন', '২ মিনিট, দিনে দুবার'], ['Sleep on time', 'Same bedtime all week', 'সময়মতো ঘুম', 'সারা সপ্তাহ একই সময়ে'],
    ['Write it out', 'Three lines each night', 'লিখে ফেলুন', 'প্রতি রাতে তিন লাইন'], ['Keep what works', 'Choose two to continue', 'যা কাজে লাগে রাখুন', 'দুটি বেছে চালিয়ে যান']]],
];
export const programs = P.map(([slug, category, imageKey, durationDays, minutes, en, bn, sen, sbn, weeks], i) => ({
  id: `prg_${slug}`, slug, category, imageKey, durationDays, minutes, title: l(en, bn), summary: l(sen, sbn), sortOrder: i,
  steps: weeks.map(([ten, den, tbn, dbn], w) => ({ id: `prg_${slug}_w${w + 1}`, week: w + 1, title: l(ten, tbn), detail: l(den, dbn), sortOrder: w })),
}));

type E = [slug: string, en: string, bn: string, sen: string, sbn: string, level: string, area: [string, string], seconds: number | null, reps: number | null, image: string, steps: [string, string][]];
const E: E[] = [
  ['wall-push-up', 'Wall push-ups', 'দেয়ালে পুশ-আপ', 'An easy way to build arm and chest strength at home.', 'ঘরে বসে হাত ও বুকের শক্তি বাড়ানোর সহজ উপায়।', 'BEGINNER', ['Chest and arms', 'বুক ও হাত'], null, 12, 'art-plank',
    [['Stand an arm’s length from a wall, feet hip width apart', 'দেয়াল থেকে এক হাত দূরে দাঁড়ান, পা কোমর বরাবর ফাঁক'], ['Place your palms on the wall at shoulder height', 'কাঁধ বরাবর দেয়ালে হাতের তালু রাখুন'], ['Bend your elbows and lean in, body straight', 'কনুই ভাঁজ করে সামনে ঝুঁকুন, শরীর সোজা'], ['Push back to the start, breathing out', 'শ্বাস ছাড়তে ছাড়তে আগের জায়গায় ফিরুন']]],
  ['chair-squat', 'Chair squats', 'চেয়ার স্কোয়াট', 'Strong legs with the safety of a chair behind you.', 'পেছনে চেয়ার রেখে নিরাপদে পায়ের শক্তি।', 'BEGINNER', ['Legs', 'পা'], null, 12, 'art-stretch',
    [['Stand in front of a chair, feet shoulder width apart', 'চেয়ারের সামনে দাঁড়ান, পা কাঁধ বরাবর ফাঁক'], ['Sit back slowly until you touch the seat', 'ধীরে বসুন, যতক্ষণ না চেয়ার ছোঁয়'], ['Stand up again, pushing through your heels', 'গোড়ালিতে ভর দিয়ে আবার দাঁড়ান']]],
  ['plank', 'Plank', 'প্ল্যাঙ্ক', 'Holds your whole core steady.', 'পুরো পেট ও কোমরের শক্তি বাড়ায়।', 'INTERMEDIATE', ['Core', 'পেট ও কোমর'], 30, null, 'art-plank',
    [['Rest on your forearms and toes', 'কনুই থেকে হাত ও পায়ের আঙুলে ভর দিন'], ['Keep a straight line from head to heels', 'মাথা থেকে গোড়ালি এক সরলরেখায় রাখুন'], ['Breathe slowly and hold', 'ধীরে শ্বাস নিন, ধরে রাখুন']]],
  ['side-stretch', 'Standing side stretch', 'দাঁড়িয়ে পাশ-স্ট্রেচ', 'Loosens the back and shoulders after sitting.', 'অনেকক্ষণ বসার পর পিঠ ও কাঁধ হালকা করে।', 'BEGINNER', ['Back and shoulders', 'পিঠ ও কাঁধ'], 20, null, 'art-stretch',
    [['Stand tall, raise both arms', 'সোজা দাঁড়িয়ে দুই হাত উপরে তুলুন'], ['Lean gently to one side and hold', 'ধীরে এক পাশে ঝুঁকে ধরে রাখুন'], ['Come back and change sides', 'ফিরে এসে অন্য পাশে করুন']]],
  ['brisk-walk', 'Brisk walk', 'দ্রুত হাঁটা', 'The simplest exercise there is.', 'সবচেয়ে সহজ ব্যায়াম।', 'BEGINNER', ['Whole body', 'পুরো শরীর'], 600, null, 'art-walk',
    [['Walk fast enough that talking is a little hard', 'এমন গতিতে হাঁটুন যাতে কথা বলতে একটু কষ্ট হয়'], ['Swing your arms, look ahead', 'হাত দোলান, সামনে তাকান'], ['Slow down for the last two minutes', 'শেষ দুই মিনিট ধীরে হাঁটুন']]],
  ['lunge', 'Lunges', 'লাঞ্জ', 'Balance and leg strength together.', 'ভারসাম্য ও পায়ের শক্তি একসাথে।', 'INTERMEDIATE', ['Legs', 'পা'], null, 10, 'art-stretch',
    [['Step one foot forward', 'এক পা সামনে বাড়ান'], ['Lower until both knees bend', 'দুই হাঁটু ভাঁজ না হওয়া পর্যন্ত নামুন'], ['Push back and change legs', 'ফিরে এসে পা বদলান']]],
];
export const exercises = E.map(([slug, en, bn, sen, sbn, level, area, seconds, reps, imageKey, steps], i) => ({
  id: `ex_${slug}`, slug, title: l(en, bn), summary: l(sen, sbn), level, area: l(area[0], area[1]), seconds, reps, imageKey, sortOrder: i, steps: steps.map(([a, b]) => l(a, b)),
}));

/**
 * Starter faith texts for testing. Every row carries its source. Before public launch each one should be checked
 * by a qualified reviewer in the admin dashboard (the reviewer is recorded on publish).
 */
type F = [id: string, religion: string, type: string, en: string, bn: string, ben: string, bbn: string, ref: string, extra?: { thought?: [string, string]; category?: string; steps?: [string, string, string, string][]; imageKey?: string }];
const F: F[] = [
  ['v1', 'ISLAM', 'VERSE', 'Remembering Allah', 'আল্লাহর স্মরণ', '“So remember Me; I will remember you.”', '“অতএব তোমরা আমাকে স্মরণ করো, আমিও তোমাদের স্মরণ করব।”', 'Qur’an 2:152', { thought: ['Take one quiet minute after your next prayer to remember what you are grateful for.', 'পরের নামাজের পর এক মিনিট চুপচাপ বসে কৃতজ্ঞতার কথা ভাবুন।'] }],
  ['v2', 'ISLAM', 'VERSE', 'Ease after hardship', 'কষ্টের পর স্বস্তি', '“For indeed, with hardship comes ease.”', '“নিশ্চয়ই কষ্টের সাথেই রয়েছে স্বস্তি।”', 'Qur’an 94:5', { thought: ['Name one hard thing today, and one small ease that came with it.', 'আজকের একটি কঠিন বিষয় আর তার সাথে আসা একটি ছোট স্বস্তির কথা ভাবুন।'] }],
  ['v3', 'ISLAM', 'VERSE', 'Hearts find rest', 'অন্তরের প্রশান্তি', '“Surely in the remembrance of Allah do hearts find rest.”', '“জেনে রাখো, আল্লাহর স্মরণেই অন্তর প্রশান্ত হয়।”', 'Qur’an 13:28', { thought: ['When you feel restless today, pause for a short dhikr.', 'আজ অস্থির লাগলে একটু থেমে যিকির করুন।'] }],
  ['v4', 'ISLAM', 'VERSE', 'No burden beyond strength', 'সাধ্যের বাইরে নয়', '“Allah does not burden a soul beyond what it can bear.”', '“আল্লাহ কাউকে তার সাধ্যের অতিরিক্ত দায়িত্ব দেন না।”', 'Qur’an 2:286', { thought: ['What you carry today is within your strength. Take the next small step.', 'আজ যা বহন করছেন তা আপনার সাধ্যের মধ্যেই। পরের ছোট পদক্ষেপটি নিন।'] }],
  ['h1', 'ISLAM', 'HADITH', 'Small and steady', 'অল্প কিন্তু নিয়মিত', '“The most beloved deeds to Allah are those done regularly, even if they are few.”', '“আল্লাহর কাছে সবচেয়ে প্রিয় আমল তা-ই, যা নিয়মিত করা হয়, যদিও তা অল্প হয়।”', 'Sahih al-Bukhari 6464', { thought: ['Pick one small good deed and keep it every day this week.', 'একটি ছোট ভালো কাজ বেছে নিন, এই সপ্তাহে প্রতিদিন করুন।'] }],
  ['h2', 'ISLAM', 'HADITH', 'Intentions', 'নিয়ত', '“Actions are judged by intentions.”', '“সকল কাজ নিয়তের উপর নির্ভরশীল।”', 'Sahih al-Bukhari 1', { thought: ['Before your next task, pause and set your intention.', 'পরের কাজটি শুরুর আগে একটু থেমে নিয়ত ঠিক করুন।'] }],
  ['d1', 'ISLAM', 'DUA', 'Dua on waking up', 'ঘুম থেকে ওঠার দোয়া', 'Alhamdu lillahil-ladhi ahyana ba‘da ma amatana wa ilayhin-nushur. All praise is for Allah who gave us life after He had given us death, and to Him is the return.', 'আলহামদু লিল্লাহিল্লাযী আহইয়ানা বা‘দা মা আমাতানা ওয়া ইলাইহিন নুশূর। সকল প্রশংসা আল্লাহর, যিনি আমাদের মৃত্যুর পর জীবিত করলেন এবং তাঁরই কাছে ফিরে যেতে হবে।', 'Sahih al-Bukhari 6312', { category: 'MORNING' }],
  ['d2', 'ISLAM', 'DUA', 'Before eating', 'খাওয়ার আগে', 'Bismillah. In the name of Allah.', 'বিসমিল্লাহ। আল্লাহর নামে।', 'Sunan Abi Dawud 3767', { category: 'FOOD' }],
  ['d3', 'ISLAM', 'DUA', 'Leaving home', 'ঘর থেকে বের হওয়ার দোয়া', 'Bismillahi tawakkaltu ‘alallah, la hawla wa la quwwata illa billah. In the name of Allah, I place my trust in Allah; there is no might and no power except with Allah.', 'বিসমিল্লাহি তাওয়াক্কালতু ‘আলাল্লাহ, লা হাওলা ওয়ালা কুওয়াতা ইল্লা বিল্লাহ। আল্লাহর নামে, আল্লাহর উপর ভরসা করলাম; আল্লাহ ছাড়া কোনো শক্তি ও সামর্থ্য নেই।', 'Sunan Abi Dawud 5095', { category: 'TRAVEL' }],
  ['d4', 'ISLAM', 'DUA', 'Before sleeping', 'ঘুমানোর দোয়া', 'Bismika Allahumma amutu wa ahya. In Your name, O Allah, I die and I live.', 'বিসমিকা আল্লাহুম্মা আমূতু ওয়া আহইয়া। হে আল্লাহ, তোমার নামেই আমি মরি ও বাঁচি।', 'Sahih al-Bukhari 6324', { category: 'SLEEP' }],
  ['g1', 'ISLAM', 'PRAYER_GUIDE', 'How to pray', 'নামাজ পড়ার নিয়ম', 'The steps of one rak‘ah, in order.', 'এক রাকাত নামাজের ধাপগুলো, ক্রমানুসারে।', 'Sahih al-Bukhari 757 (the Prophet’s teaching of the prayer)', { imageKey: 'mosque', steps: [
    ['Intention and Takbir', 'Face the Qibla, make your intention, raise your hands and say Allahu Akbar.', 'নিয়ত ও তাকবির', 'কিবলামুখী হয়ে নিয়ত করুন, হাত তুলে আল্লাহু আকবার বলুন।'],
    ['Standing (Qiyam)', 'Stand calmly and recite Surah al-Fatihah, then another surah.', 'দাঁড়ানো (কিয়াম)', 'শান্তভাবে দাঁড়িয়ে সূরা ফাতিহা, তারপর আরেকটি সূরা পড়ুন।'],
    ['Bowing (Ruku)', 'Bow with your back straight and say Subhana Rabbiyal ‘Azim three times.', 'রুকু', 'পিঠ সোজা রেখে ঝুঁকুন, তিনবার সুবহানা রাব্বিয়াল আযীম বলুন।'],
    ['Rising', 'Stand up straight and say Sami‘allahu liman hamidah, Rabbana lakal hamd.', 'রুকু থেকে ওঠা', 'সোজা হয়ে দাঁড়িয়ে সামি‘আল্লাহু লিমান হামিদাহ, রাব্বানা লাকাল হামদ বলুন।'],
    ['Prostration (Sujud)', 'Prostrate and say Subhana Rabbiyal A‘la three times.', 'সিজদা', 'সিজদায় গিয়ে তিনবার সুবহানা রাব্বিয়াল আ‘লা বলুন।'],
    ['Sitting', 'Sit briefly, then make the second prostration.', 'বসা', 'অল্পক্ষণ বসুন, তারপর দ্বিতীয় সিজদা করুন।'],
    ['Tashahhud and Salam', 'In the last sitting recite the Tashahhud, then turn right and left with Salam.', 'তাশাহহুদ ও সালাম', 'শেষ বৈঠকে তাশাহহুদ পড়ুন, তারপর ডানে ও বামে সালাম ফেরান।']] }],
  ['hv1', 'HINDUISM', 'VERSE', 'Do your duty', 'কর্তব্য পালন', '“You have a right to your actions, but never to the fruits of your actions.”', '“কর্মেই তোমার অধিকার, কর্মফলে কখনো নয়।”', 'Bhagavad Gita 2.47', { thought: ['Do today’s work well, and let go of worrying about the result.', 'আজকের কাজ মন দিয়ে করুন, ফলের চিন্তা ছেড়ে দিন।'] }],
  ['hr1', 'HINDUISM', 'READING', 'Morning prayer', 'সকালের প্রার্থনা', 'Begin the day with a few quiet minutes of prayer.', 'কয়েক মিনিট শান্ত প্রার্থনা দিয়ে দিন শুরু করুন।', 'DayScore editorial'],
  ['bv1', 'BUDDHISM', 'VERSE', 'The mind comes first', 'মনই অগ্রগামী', '“Mind precedes all mental states. Mind is their chief; they are all mind-wrought.”', '“মনই সকল ধর্মের অগ্রগামী, মনই প্রধান, সবই মনোময়।”', 'Dhammapada 1', { thought: ['Notice one thought today before you act on it.', 'আজ কোনো একটি ভাবনা অনুযায়ী কাজ করার আগে সেটি লক্ষ করুন।'] }],
  ['bv2', 'BUDDHISM', 'VERSE', 'Answer anger with calm', 'ক্রোধকে শান্তি দিয়ে জয়', '“Overcome anger by non-anger; overcome evil by good.”', '“অক্রোধ দিয়ে ক্রোধকে জয় করো, সাধুতা দিয়ে অসাধুকে জয় করো।”', 'Dhammapada 223', { thought: ['If someone is harsh today, answer more gently than you feel.', 'আজ কেউ কঠোর হলে, যতটা মনে হয় তার চেয়ে নরমভাবে উত্তর দিন।'] }],
  ['cv1', 'CHRISTIANITY', 'VERSE', 'The golden rule', 'সোনালি নিয়ম', '“So in everything, do to others what you would have them do to you.”', '“অতএব সব বিষয়ে তোমরা অন্যের কাছ থেকে যেমন ব্যবহার চাও, তোমরাও তাদের সাথে তেমন ব্যবহার করো।”', 'Matthew 7:12', { thought: ['Do one kind thing today that you would love to receive.', 'আজ এমন একটি ভালো কাজ করুন, যা নিজে পেলে খুশি হতেন।'] }],
  ['cr1', 'CHRISTIANITY', 'READING', 'Morning prayer and reading', 'সকালের প্রার্থনা ও পাঠ', 'A short prayer and a few verses to begin the day.', 'দিন শুরুর জন্য ছোট একটি প্রার্থনা ও কয়েকটি পদ।', 'DayScore editorial'],
  ['o1', 'OTHER', 'REFLECTION', 'Today’s thought', 'আজকের ভাবনা', '“Be kind, for everyone you meet is carrying something.”', '“সদয় হোন, কারণ যার সাথেই দেখা হয়, সে-ই কিছু না কিছু বয়ে বেড়াচ্ছে।”', 'DayScore editorial', { thought: ['Give one person your full attention today.', 'আজ একজন মানুষকে আপনার পুরো মনোযোগ দিন।'] }],
  ['o2', 'OTHER', 'REFLECTION', 'Today’s thought', 'আজকের ভাবনা', '“Small steps, taken every day, go further than big steps taken once.”', '“প্রতিদিনের ছোট পদক্ষেপ, একদিনের বড় পদক্ষেপের চেয়ে বহুদূর নিয়ে যায়।”', 'DayScore editorial', { thought: ['Choose the smallest version of your goal and do it now.', 'আপনার লক্ষ্যের সবচেয়ে ছোট অংশটি বেছে এখনই করে ফেলুন।'] }],
  ['or1', 'OTHER', 'READING', 'Gratitude', 'কৃতজ্ঞতা', 'Write 3 things you are thankful for.', 'কৃতজ্ঞতার ৩টি কথা লিখুন।', 'DayScore editorial'],
  ['or2', 'OTHER', 'READING', 'Quiet time', 'নীরব সময়', '5 minutes of silence or prayer.', '৫ মিনিট নীরবতা বা প্রার্থনা।', 'DayScore editorial'],
  ['or3', 'OTHER', 'READING', 'Kind act', 'ভালো কাজ', 'One small good thing today.', 'আজ একটি ছোট ভালো কাজ।', 'DayScore editorial'],
];
export const faith = F.map(([id, religionCode, type, en, bn, ben, bbn, reference, x], i) => ({
  id: `faith_${id}`, religionCode, type, title: l(en, bn), body: l(ben, bbn), reference, sortOrder: i, category: x?.category ?? null, imageKey: x?.imageKey ?? '',
  thought: x?.thought ? l(x.thought[0], x.thought[1]) : undefined,
  steps: x?.steps ? x.steps.map(([ten, den, tbn, dbn]) => ({ title: l(ten, tbn), body: l(den, dbn) })) : undefined,
}));

const M: [string, string, string][] = [
  ['MORNING', 'Good morning, {name}. A calm start makes a kinder day. Begin with “{nextTask}”.', 'শুভ সকাল, {name}। শান্ত শুরু দিনটাকে সুন্দর করে। “{nextTask}” দিয়ে শুরু করুন।'],
  ['MORNING', '{name}, you are on a {streak} day run. One small task now keeps it going.', '{name}, টানা {streak} দিন হলো। এখন একটি ছোট কাজই ধারাটা ধরে রাখবে।'],
  ['MORNING', 'A new day, {name}. You do not need to do everything. Just the next thing.', 'নতুন দিন, {name}। সব একসাথে করতে হবে না। শুধু পরের কাজটি।'],
  ['MORNING', 'Start with a glass of water, {name}. Then “{nextTask}”.', '{name}, এক গ্লাস পানি দিয়ে শুরু করুন। তারপর “{nextTask}”।'],
  ['NIGHT', 'You reached {score} today, {name}. Whatever is left can rest until tomorrow.', '{name}, আজ আপনার স্কোর {score}। যা বাকি রইল, কাল পর্যন্ত বিশ্রাম নিক।'],
  ['NIGHT', 'Well done for showing up today, {name}. Close the day and sleep well.', 'আজ চেষ্টা করার জন্য অভিনন্দন, {name}। দিনটি শেষ করে ভালো করে ঘুমান।'],
  ['NIGHT', 'Evening, {name}. One thing still fits today: “{nextTask}”. Only if you have the energy.', 'শুভ সন্ধ্যা, {name}। আজ আর একটি কাজ করা যায়: “{nextTask}”। শক্তি থাকলে তবেই।'],
  ['MISSED_TASK', 'A rest day is part of the plan, {name}. Tomorrow starts fresh.', 'বিশ্রামের দিনও পরিকল্পনার অংশ, {name}। কাল নতুন করে শুরু।'],
  ['STREAK_SAVED', 'Your consistency is what counts, {name}, and it is still strong.', '{name}, ধারাবাহিকতাই আসল, আর সেটা এখনো মজবুত।'],
  ['LOW_MOOD', 'Thank you for telling me how you feel, {name}. Try a 5 minute walk or call someone you trust.', 'মনের কথা জানানোর জন্য ধন্যবাদ, {name}। ৫ মিনিট হেঁটে আসুন বা বিশ্বাসী কাউকে ফোন করুন।'],
  ['UPSELL_LIMIT', 'That was today’s last free message, {name}. I will be here again tomorrow morning.', '{name}, এটাই ছিল আজকের শেষ ফ্রি বার্তা। কাল সকালে আবার আছি।'],
  ['WEEKLY_REVIEW', 'Your week is ready to look back on, {name}. Two minutes is enough.', '{name}, আপনার সপ্তাহের হিসাব তৈরি। দুই মিনিটই যথেষ্ট।'],
];
export const messages = M.map(([moment, en, bn], i) => ({ id: `msg_${i + 1}`, moment, body: l(en, bn), weight: 1 }));

const Ls: [string, string, string, string, string, string, string, string, [string, string][], number][] = [
  ['Health', 'water', 'Start your day with a glass of water', 'এক গ্লাস পানি দিয়ে দিন শুরু করুন', 'After a night’s sleep your body is a little dry. One glass of water before tea helps you feel awake and makes the next habit easier.', 'রাতের ঘুমের পর শরীরে পানির ঘাটতি থাকে। চায়ের আগে এক গ্লাস পানি ঘুম কাটায় এবং পরের অভ্যাসটি সহজ করে।', 'Keep a glass by your bed tonight.', 'আজ রাতে বিছানার পাশে এক গ্লাস পানি রাখুন।', [['Right after something you already do', 'যে কাজটি আগে থেকেই করেন, তার ঠিক পরে'], ['Whenever you remember', 'যখন মনে পড়ে'], ['Late at night', 'গভীর রাতে']], 0],
  ['Mind', 'art-calm', 'Why small habits win', 'ছোট অভ্যাস কেন জেতে', 'A habit that takes two minutes is easy to start, so you repeat it. Repeating is what changes you, not the size of one day’s effort.', 'দুই মিনিটের অভ্যাস শুরু করা সহজ, তাই বারবার করা যায়। একদিনের বড় চেষ্টা নয়, বারবার করাই মানুষকে বদলায়।', 'Shrink one goal to two minutes today.', 'আজ একটি লক্ষ্যকে দুই মিনিটে নামিয়ে আনুন।', [['The one you can repeat every day', 'যেটি প্রতিদিন করা যায়'], ['The hardest one', 'সবচেয়ে কঠিনটি'], ['The one others praise', 'যেটি অন্যরা প্রশংসা করে']], 0],
  ['Money', 'money', 'Note your spending in one minute', 'এক মিনিটে খরচ লিখুন', 'You cannot change what you do not see. Writing each expense takes seconds, and after a week the pattern is clear.', 'যা দেখা যায় না, তা বদলানো যায় না। প্রতিটি খরচ লিখতে কয়েক সেকেন্ড লাগে, আর এক সপ্তাহ পর ছবিটা পরিষ্কার হয়ে যায়।', 'Add today’s expenses before you sleep.', 'ঘুমানোর আগে আজকের খরচগুলো লিখে ফেলুন।', [['To see where money goes', 'টাকা কোথায় যায় তা দেখতে'], ['To feel guilty', 'অপরাধবোধে ভুগতে'], ['To impress others', 'অন্যদের দেখাতে']], 0],
  ['Study', 'art-study', 'A 25 minute study block', '২৫ মিনিটের পড়ার ব্লক', 'Set a timer for 25 minutes, put the phone in another room and work on one thing. Then rest for 5. Short and full attention beats long and distracted.', '২৫ মিনিটের টাইমার দিন, ফোন অন্য ঘরে রাখুন, একটি বিষয় নিয়ে পড়ুন। তারপর ৫ মিনিট বিরতি। অল্প সময়ের পূর্ণ মনোযোগ, দীর্ঘ অমনোযোগী পড়ার চেয়ে ভালো।', 'Do one block today.', 'আজ একটি ব্লক করুন।', [['In another room', 'অন্য ঘরে'], ['On the desk, face up', 'টেবিলে, স্ক্রিন উপরে'], ['In your hand', 'হাতে']], 0],
  ['Sleep', 'art-calm', 'Same bedtime, better mornings', 'একই সময়ে ঘুম, সুন্দর সকাল', 'Your body likes a rhythm. Going to bed at the same time, even on holidays, makes waking up easier within a week.', 'শরীর ছন্দ পছন্দ করে। ছুটির দিনেও একই সময়ে শুতে গেলে এক সপ্তাহের মধ্যেই সকালে ওঠা সহজ হয়।', 'Choose your bedtime and set a reminder.', 'ঘুমের সময় ঠিক করে একটি রিমাইন্ডার দিন।', [['The same time every night', 'প্রতি রাতে একই সময়ে'], ['Only when very tired', 'খুব ক্লান্ত হলেই কেবল'], ['After midnight', 'মধ্যরাতের পর']], 0],
  ['Family', 'breakfast', 'Ten minutes that matter', 'যে দশ মিনিট দামি', 'Ten minutes with your family without a phone is remembered longer than an hour with one. Attention is the gift.', 'ফোন ছাড়া পরিবারের সাথে দশ মিনিট, ফোন হাতে এক ঘণ্টার চেয়ে বেশি মনে থাকে। মনোযোগই আসল উপহার।', 'Put the phone away at dinner tonight.', 'আজ রাতের খাবারের সময় ফোন দূরে রাখুন।', [['Full attention', 'পুরো মনোযোগ'], ['Expensive gifts', 'দামি উপহার'], ['Long speeches', 'লম্বা বক্তৃতা']], 0],
];
export const lessons = Ls.map(([topic, imageKey, en, bn, ben, bbn, ten, tbn, opts, answer], i) => ({
  id: `les_${i + 1}`, day: i + 1, topic, imageKey, title: l(en, bn), body: l(ben, bbn), tip: l(ten, tbn),
  quiz: { question: [l('When is the easiest time to add a new habit?', 'নতুন অভ্যাস যোগ করার সবচেয়ে সহজ সময় কোনটি?'), l('Which habit changes you the most?', 'কোন অভ্যাস সবচেয়ে বেশি বদলায়?'), l('Why write down your spending?', 'খরচ লিখে রাখবেন কেন?'), l('Where should your phone be while studying?', 'পড়ার সময় ফোন কোথায় থাকা উচিত?'), l('What bedtime helps the most?', 'কোন ঘুমের সময় সবচেয়ে উপকারী?'), l('What does your family value most?', 'পরিবার সবচেয়ে বেশি কী চায়?')][i], options: opts.map(([a, b]) => l(a, b)), answer },
}));

const S: [string, string, string, string, [string, string][]][] = [
  ['When do you usually wake up?', 'সাধারণত কখন ঘুম থেকে ওঠেন?', 'TIME', 'Morning task times', []],
  ['How many glasses of water do you drink a day?', 'দিনে কয় গ্লাস পানি পান করেন?', 'NUMBER', 'Water goal', []],
  ['How do you travel to work or study?', 'কাজে বা পড়তে কীভাবে যান?', 'SINGLE', 'Walk suggestions', [['On foot', 'হেঁটে'], ['Rickshaw or bus', 'রিকশা বা বাসে'], ['Own vehicle', 'নিজের গাড়িতে'], ['I stay home', 'বাসায় থাকি']]],
  ['What do you most want to improve?', 'কোন বিষয়ে সবচেয়ে বেশি উন্নতি চান?', 'MULTI', 'Home tiles order', [['Health', 'স্বাস্থ্য'], ['Faith', 'ইবাদত'], ['Study', 'পড়াশোনা'], ['Money', 'টাকা-পয়সা'], ['Family', 'পরিবার'], ['Calm', 'মনের শান্তি']]],
  ['How many hours do you sleep?', 'কয় ঘণ্টা ঘুমান?', 'NUMBER', 'Sleep goal', []],
  ['How often do you exercise now?', 'এখন কতবার ব্যায়াম করেন?', 'SINGLE', 'Program level', [['Never', 'কখনো না'], ['Sometimes', 'মাঝে মাঝে'], ['Most days', 'প্রায় প্রতিদিন']]],
  ['When do you have the most energy?', 'কখন সবচেয়ে বেশি শক্তি পান?', 'SINGLE', 'Task timing', [['Morning', 'সকালে'], ['Afternoon', 'দুপুরে'], ['Night', 'রাতে']]],
  ['Do you keep track of your spending?', 'খরচের হিসাব রাখেন?', 'SINGLE', 'Finance tips', [['Yes, always', 'হ্যাঁ, সবসময়'], ['Sometimes', 'মাঝে মাঝে'], ['Not yet', 'এখনো না']]],
  ['How many people are in your family at home?', 'বাসায় পরিবারের সদস্য কয়জন?', 'NUMBER', 'Meal planner', []],
  ['How much time is your phone taking each day?', 'ফোনে প্রতিদিন কত সময় যায়?', 'SINGLE', 'Phone habit', [['Under 2 hours', '২ ঘণ্টার কম'], ['2 to 4 hours', '২ থেকে ৪ ঘণ্টা'], ['More than 4 hours', '৪ ঘণ্টার বেশি']]],
  ['What usually stops you from finishing tasks?', 'সাধারণত কী কারণে কাজ শেষ হয় না?', 'SINGLE', 'Companion tone', [['No time', 'সময় নেই'], ['I forget', 'ভুলে যাই'], ['Low energy', 'শক্তি কম'], ['Too many tasks', 'কাজ বেশি']]],
  ['Which meal do you skip most often?', 'কোন বেলার খাবার সবচেয়ে বেশি বাদ পড়ে?', 'SINGLE', 'Meal reminders', [['Breakfast', 'সকালের নাশতা'], ['Lunch', 'দুপুরের খাবার'], ['None', 'কোনোটিই না']]],
  ['Who would you like to spend more time with?', 'কার সাথে আরও সময় কাটাতে চান?', 'SINGLE', 'Family tasks', [['Parents', 'বাবা-মা'], ['Spouse', 'জীবনসঙ্গী'], ['Children', 'সন্তান'], ['Friends', 'বন্ধু']]],
  ['How should your companion talk to you?', 'আপনার সঙ্গী কীভাবে কথা বলবে?', 'SINGLE', 'Companion tone', [['Gentle', 'নরমভাবে'], ['Cheerful', 'হাসিখুশি'], ['Short and direct', 'ছোট ও সরাসরি']]],
];
export const survey = S.map(([en, bn, answerType, usedFor, opts], i) => ({ id: `sq_${i + 1}`, day: i + 1, question: l(en, bn), answerType, usedFor, options: opts.map(([a, b]) => l(a, b)) }));

export const finCategories = [
  ['rent', 'Rent and bills', 'বাসা ভাড়া ও বিল', 'home', 35, 'EXPENSE'], ['food', 'Food', 'খাবার', 'utensils', 25, 'EXPENSE'], ['transport', 'Transport', 'যাতায়াত', 'bus', 8, 'EXPENSE'],
  ['education', 'Education', 'শিক্ষা', 'book', 7, 'EXPENSE'], ['health', 'Health', 'স্বাস্থ্য', 'heart-pulse', 4, 'EXPENSE'], ['family', 'Family and giving', 'পরিবার ও দান', 'heart', 6, 'EXPENSE'],
  ['shopping', 'Shopping', 'কেনাকাটা', 'shopping-bag', 0, 'EXPENSE'], ['other', 'Other', 'অন্যান্য', 'circle', 0, 'EXPENSE'], ['savings', 'Savings', 'সঞ্চয়', 'piggy-bank', 15, 'EXPENSE'],
  ['salary', 'Salary', 'বেতন', 'banknote', 0, 'INCOME'], ['income-other', 'Other income', 'অন্যান্য আয়', 'plus', 0, 'INCOME'],
].map(([id, en, bn, icon, share, type], i) => ({ id: `cat_${id}`, name: l(en as string, bn as string), icon: icon as string, share: share as number, type: type as string, sortOrder: i }));

/** H.6 defaults: two sub-categories under Food, and the shopping-list groups. Admin can edit all of them. */
export const finSubCategories = [
  ['food_bazar', 'Bazar', 'বাজার', 'basket', 'cat_food'], ['food_out', 'Eating out', 'বাইরে খাওয়া', 'utensils', 'cat_food'],
].map(([id, en, bn, icon, parentId], i) => ({ id: `cat_${id}`, name: l(en, bn), icon, share: 0, type: 'EXPENSE', sortOrder: 20 + i, kind: 'MONEY', parentId }));
export const bazarCategories = [
  ['rice', 'Rice and lentils', 'চাল-ডাল', 'wheat'], ['veg', 'Vegetables', 'সবজি', 'carrot'], ['fish', 'Fish and meat', 'মাছ-মাংস', 'fish'],
  ['spice', 'Spices', 'মসলা', 'flame'], ['home', 'Household things', 'ঘরের জিনিস', 'home'], ['other', 'Other', 'অন্যান্য', 'circle'],
].map(([id, en, bn, icon], i) => ({ id: `bz_${id}`, name: l(en, bn), icon, share: 0, type: 'EXPENSE', sortOrder: i === 5 ? 99 : i, kind: 'BAZAR' }));

export const flags = [
  ['ai_companion', 'AI chat and streamed replies', 'Everyone', true], ['phone_otp', 'Sign in with a phone code', 'Bangladesh', false], ['store_billing', 'Buy Premium in Google Play or App Store', 'Nobody yet', false],
  ['weather_card', 'Weather mini card on Home', 'Everyone', true], ['meal_planner', 'Weekly meal planner', 'Everyone', true], ['social', 'Community and groups (phase 2)', 'Staff only', false],
  ['dark_mode', 'Dark theme', 'Everyone', true], ['tablet_layout', 'Two pane layout on tablets', 'Everyone', true],
].map(([key, description, audience, enabled]) => ({ key: key as string, description: description as string, audience: audience as string, enabled: enabled as boolean }));

export const plans = [
  { code: 'FREE', title: l('Free', 'ফ্রি'), priceBdt: 0, period: 'FOREVER', features: [l('Daily tasks, score and reminders', 'প্রতিদিনের কাজ, স্কোর ও রিমাইন্ডার'), l('10 companion messages a day', 'দিনে ১০টি সঙ্গী বার্তা'), l('1 budget and 2 savings goals', '১টি বাজেট ও ২টি সঞ্চয় লক্ষ্য')] },
  { code: 'PREMIUM_MONTHLY', title: l('Premium, monthly', 'প্রিমিয়াম, মাসিক'), priceBdt: 299, period: 'MONTH', features: [l('100 companion messages a day', 'দিনে ১০০টি সঙ্গী বার্তা'), l('Deeper weekly review', 'বিস্তারিত সাপ্তাহিক রিভিউ'), l('Unlimited budgets and goals', 'যত খুশি বাজেট ও লক্ষ্য')] },
  { code: 'PREMIUM_YEARLY', title: l('Premium, yearly', 'প্রিমিয়াম, বার্ষিক'), priceBdt: 2999, period: 'YEAR', features: [l('Everything in Premium', 'প্রিমিয়ামের সবকিছু'), l('2 months free', '২ মাস ফ্রি')] },
];

/** Phone numbers stay empty until the owner confirms them; the app only shows a Call button when a number is set. */
export const help = [
  { id: 'help_1', title: l('Kaan Pete Roi', 'কান পেতে রই'), detail: l('Emotional support helpline, Bangladesh', 'মানসিক সহায়তা হেল্পলাইন, বাংলাদেশ'), phone: '', sortOrder: 0 },
  { id: 'help_2', title: l('National emergency', 'জাতীয় জরুরি সেবা'), detail: l('Any time', 'যেকোনো সময়'), phone: '999', sortOrder: 1 },
  { id: 'help_3', title: l('Someone you trust', 'বিশ্বাসী কেউ'), detail: l('Message a friend or family member', 'বন্ধু বা পরিবারের কাউকে বার্তা দিন'), phone: '', sortOrder: 2 },
];

export const achievements = [
  ['FIRST_TASK', 'First step', 'প্রথম পদক্ষেপ', 'check'], ['PERFECT_DAY', 'Full day', 'পূর্ণ দিন', 'sparkles'], ['STREAK_3', '3 days in a row', 'টানা ৩ দিন', 'flame'],
  ['STREAK_7', 'One steady week', 'টানা এক সপ্তাহ', 'flame'], ['STREAK_30', '30 day rhythm', '৩০ দিনের ছন্দ', 'trophy'], ['EARLY_BIRD', 'Early bird', 'ভোরের পাখি', 'sunrise'],
  ['SAVER', 'First savings goal', 'প্রথম সঞ্চয় লক্ষ্য', 'piggy-bank'], ['READER', '100 pages read', '১০০ পৃষ্ঠা পড়া', 'book'], ['HYDRATED', '7 days of water', '৭ দিন পানি', 'droplet'],
].map(([code, en, bn, icon], i) => ({ code, title: l(en, bn), icon, sortOrder: i }));

export const config: Record<string, unknown> = {
  app: { name: 'DayScore', minVersion: '1.0.0', supportEmail: 'support@dayscore.app', defaultLocale: 'bn' },
  theme: { primary: '#7656C9', primarySoft: '#EFE8FC', accentWarm: '#F6C453', accentSage: '#5FA67E' },
  limits: { aiFree: 10, aiPremium: 100, freeBudgets: 1, freeSavingsGoals: 2, billReminderDays: 3, budgetWarnPercent: 80 },
  weather: { sample: true, city: l('Dhaka', 'ঢাকা'), tempC: 24, label: l('Clear', 'পরিষ্কার'), hint: l('Good for a walk', 'হাঁটার জন্য ভালো') },
  texts: {
    'home.rest': l('Light days are rest days.', 'হালকা দিন মানে বিশ্রামের দিন।'),
    'premium.note': l("Cancel any time. Store plans renew until you cancel in Google Play or the App Store; bKash, Nagad and card plans don't renew by themselves.", 'যেকোনো সময় বাতিল করুন। স্টোরের প্ল্যান বাতিল না করা পর্যন্ত নবায়ন হয়; বিকাশ, নগদ ও কার্ডের প্ল্যান নিজে থেকে নবায়ন হয় না।'),
    'comingSoon.body': l('We are still building this part. Community, groups, tours, family sharing and health tools arrive in a later update.', 'এই অংশটি এখনো তৈরি হচ্ছে। কমিউনিটি, গ্রুপ, ট্যুর, পরিবার ও স্বাস্থ্য টুল পরের আপডেটে আসবে।'),
  },
};

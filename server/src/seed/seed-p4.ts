/**
 * Phase 4 content (gap fixes): daily hadith, Islamic articles with check questions, extra prayer tasks, "why" lines,
 * share card types, Ramadan variants for every program. Create-only like the earlier phases (SEED_UPDATE=1 overwrites).
 */
import { l } from '../common';
import { hadith } from './p4/hadith';

const over = () => process.env.SEED_UPDATE === '1';

/** 11.3: the one-tap "why" card. Template lines first, then this per-category fallback. */
export const whyByCategory: Record<string, [string, string]> = {
  FAITH: ['Small, steady worship keeps the heart calm and the day in order.', 'ছোট কিন্তু নিয়মিত ইবাদত মনকে শান্ত রাখে, দিনকে গুছিয়ে দেয়।'],
  FITNESS: ['Moving every day lowers stress and keeps the heart, joints and sleep healthy.', 'প্রতিদিন নড়াচড়া চাপ কমায়, হৃদয়, জোড়া ও ঘুম ভালো রাখে।'],
  FOOD: ['What you eat decides your energy for the next few hours.', 'যা খান, তা-ই ঠিক করে পরের কয়েক ঘণ্টার শক্তি।'],
  SLEEP: ['A fixed sleep time is the easiest way to feel better tomorrow.', 'নির্দিষ্ট সময়ে ঘুম, কাল ভালো থাকার সবচেয়ে সহজ উপায়।'],
  PHONE: ['Less scrolling gives back time and attention for what matters.', 'কম স্ক্রল মানে দরকারি কাজের জন্য বেশি সময় ও মনোযোগ।'],
  STUDY: ['Short daily study beats one long night before the exam.', 'পরীক্ষার আগের এক রাতের চেয়ে প্রতিদিন অল্প পড়া বেশি কাজে দেয়।'],
  WORK: ['Finishing one important thing early makes the rest of the day lighter.', 'দিনের শুরুতে একটা জরুরি কাজ শেষ করলে বাকি দিন হালকা লাগে।'],
  MIND: ['A few quiet minutes help you notice feelings before they grow.', 'কয়েক মিনিটের নীরবতা অনুভূতি বড় হওয়ার আগেই বুঝতে সাহায্য করে।'],
  FAMILY: ['Time with family is what people remember most.', 'পরিবারের সাথে কাটানো সময়ই মানুষ সবচেয়ে বেশি মনে রাখে।'],
  FINANCE: ['Writing money down is the first step to having some left over.', 'টাকার হিসাব লিখে রাখাই সঞ্চয়ের প্রথম ধাপ।'],
  CUSTOM: ['You chose this for yourself. Keeping small promises builds trust in yourself.', 'এটা আপনি নিজেই বেছেছেন। ছোট প্রতিশ্রুতি রাখলে নিজের ওপর আস্থা বাড়ে।'],
};
const templateWhy: Record<string, [string, string]> = {
  tpl_fajr: ['Fajr starts the day with Allah’s protection (Muslim 657) and an early, calm start.', 'ফজর দিয়ে দিন শুরু হয় আল্লাহর জিম্মায় (মুসলিম ৬৫৭), শান্ত ও সকাল সকাল।'],
  tpl_dhuhr: ['A pause in the middle of the day to reset the mind.', 'দিনের মাঝখানে মনকে নতুন করে নেওয়ার একটি বিরতি।'],
  tpl_asr: ['Asr guards the busy afternoon; keep it on time.', 'ব্যস্ত বিকেলে আসর সময়মতো পড়ার চেষ্টা করুন।'],
  tpl_maghrib: ['Maghrib closes the day’s work with gratitude.', 'মাগরিব দিনের কাজ শেষ করে কৃতজ্ঞতা দিয়ে।'],
  tpl_isha: ['Isha before sleep helps you end the day calmly.', 'ঘুমের আগে এশা দিনটাকে শান্তভাবে শেষ করতে সাহায্য করে।'],
  tpl_quran: ['A little Qur’an every day, read with understanding, adds up over a year.', 'প্রতিদিন একটু বুঝে কুরআন পড়া, বছরে অনেক হয়ে যায়।'],
  tpl_tahajjud: ['The last part of the night is a quiet time for dua.', 'রাতের শেষ অংশ দোয়ার এক নিরিবিলি সময়।'],
  tpl_duha: ['Duha is a short prayer of thanks in the morning.', 'দুহা সকালের একটি ছোট শুকরিয়ার নামাজ।'],
  tpl_ishraq: ['Ishraq after sunrise keeps the morning connected to Fajr.', 'সূর্যোদয়ের পর ইশরাক সকালকে ফজরের সাথে যুক্ত রাখে।'],
};
/** 7.1: optional prayers the user can switch on. */
const extraPrayers = [
  { id: 'tpl_tahajjud', title: l('Tahajjud prayer', 'তাহাজ্জুদ নামাজ'), timeOfDay: 'NIGHT', time: '03:45', icon: 'moon-star', sortOrder: 6 },
  { id: 'tpl_ishraq', title: l('Ishraq prayer', 'ইশরাক নামাজ'), timeOfDay: 'MORNING', time: '06:30', icon: 'sunrise', sortOrder: 7 },
  { id: 'tpl_duha', title: l('Duha prayer', 'দুহা নামাজ'), timeOfDay: 'MORNING', time: '09:30', icon: 'sun', sortOrder: 8 },
];

/** 7.18: short curated articles for the Learn tab; each learn routine ends with a check question. */
const articles: [string, string, string, string, string][] = [
  ['isl-salah-focus', 'Finding focus (khushu) in salah', 'নামাজে মনোযোগ (খুশু)', 'Khushu means a calm, present heart in prayer. Start before the prayer: make wudu slowly, put the phone away and stand for a moment before the takbir. Know the meaning of what you recite, even of al-Fatiha alone. Look at the place of sujud. When the mind wanders, gently bring it back without frustration. Pray as if it is your last prayer, as the Prophet ﷺ advised (Ibn Majah 4171). Focus grows with practice, not in one day.', 'খুশু মানে নামাজে শান্ত ও উপস্থিত মন। নামাজের আগেই শুরু করুন: ধীরে ওযু করুন, ফোন দূরে রাখুন, তাকবিরের আগে এক মুহূর্ত দাঁড়ান। যা পড়ছেন তার অর্থ জানুন, অন্তত সূরা ফাতিহার। সিজদার জায়গায় তাকিয়ে থাকুন। মন অন্যদিকে গেলে বিরক্ত না হয়ে আলতো করে ফিরিয়ে আনুন। নবী ﷺ যেমন বলেছেন, শেষ নামাজের মতো করে পড়ুন (ইবনে মাজাহ ৪১৭১)। মনোযোগ একদিনে নয়, অনুশীলনে বাড়ে।'],
  ['isl-wudu-basics', 'Wudu, step by step', 'ধাপে ধাপে ওযু', 'Begin with Bismillah and the intention in the heart. Wash the hands, rinse the mouth and nose, wash the face, then the arms up to the elbows (right first), wipe the head and ears, and wash the feet up to the ankles (right first). The obligatory parts are the face, arms, wiping the head and the feet (al-Ma’idah 5:6). Do not waste water, even at a flowing river. End with the shahada.', 'বিসমিল্লাহ বলে মনে নিয়ত করে শুরু করুন। হাত ধুন, কুলি করুন ও নাকে পানি দিন, মুখ ধুন, তারপর কনুই পর্যন্ত দুই হাত (আগে ডান), মাথা ও কান মাসেহ করুন, শেষে গোড়ালি পর্যন্ত দুই পা ধুন (আগে ডান)। ফরজ অংশ হলো মুখ, হাত, মাথা মাসেহ ও পা (সূরা মায়িদা ৫:৬)। প্রবাহিত নদীতেও পানি অপচয় করবেন না। শেষে কালিমা শাহাদাত পড়ুন।'],
  ['isl-dhikr-daily', 'Easy dhikr for busy days', 'ব্যস্ত দিনের সহজ যিকির', 'Dhikr needs no special place. Say SubhanAllah, Alhamdulillah and Allahu Akbar while walking, waiting or cooking. Two short phrases are “light on the tongue and heavy on the scale”: SubhanAllahi wa bihamdihi, SubhanAllahil Azim (Bukhari 6406). Count on the fingers of the right hand. A few minutes after Fajr and Maghrib for the morning and evening adhkar is a strong habit to start with.', 'যিকিরের জন্য আলাদা জায়গা লাগে না। হাঁটতে, অপেক্ষা করতে বা রান্নার সময় সুবহানাল্লাহ, আলহামদুলিল্লাহ, আল্লাহু আকবার বলুন। দুটি ছোট বাক্য “জিহ্বায় হালকা, পাল্লায় ভারী”: সুবহানাল্লাহি ওয়া বিহামদিহি, সুবহানাল্লাহিল আযীম (বুখারি ৬৪০৬)। ডান হাতের আঙুলে গুনুন। ফজর ও মাগরিবের পর কয়েক মিনিট সকাল-সন্ধ্যার যিকির দিয়ে শুরু করা ভালো অভ্যাস।'],
  ['isl-quran-habit', 'Building a Qur’an habit', 'কুরআনের অভ্যাস গড়া', 'Pick a fixed time, such as after Fajr, and a small amount you can keep every day: one page, or five ayat with meaning. Read the translation of what you recite. Keep a bookmark so you never search for your place. “The most beloved deeds to Allah are the most regular, even if small” (Bukhari 6464). If you miss a day, simply continue the next day.', 'একটা নির্দিষ্ট সময় বেছে নিন, যেমন ফজরের পর, আর প্রতিদিন পারবেন এমন অল্প পরিমাণ: এক পৃষ্ঠা, বা অর্থসহ পাঁচ আয়াত। যা পড়েন তার অনুবাদ পড়ুন। বুকমার্ক রাখুন, যাতে জায়গা খুঁজতে না হয়। “আল্লাহর কাছে প্রিয় আমল তা-ই যা নিয়মিত, যদিও অল্প” (বুখারি ৬৪৬৪)। একদিন বাদ গেলে পরদিন আবার শুরু করুন।'],
  ['isl-health-body', 'Your body has a right over you', 'আপনার ওপর শরীরের হক আছে', 'Islam asks for balance. The Prophet ﷺ told a companion who fasted every day and prayed all night that his body, his eyes and his family had rights over him (Bukhari 5199). Sleep, eat moderately (a third for food, a third for drink, a third for breath, Tirmidhi 2380) and stay active. A strong believer is more beloved to Allah (Muslim 2664). Looking after health is part of worship, not apart from it.', 'ইসলাম ভারসাম্য চায়। যে সাহাবি প্রতিদিন রোজা রাখতেন ও সারারাত নামাজ পড়তেন, নবী ﷺ তাঁকে বলেছিলেন, তোমার শরীর, চোখ ও পরিবারের হক আছে (বুখারি ৫১৯৯)। ঘুমান, পরিমিত খান (এক-তৃতীয়াংশ খাবার, এক-তৃতীয়াংশ পানি, এক-তৃতীয়াংশ শ্বাস, তিরমিজি ২৩৮০) এবং সক্রিয় থাকুন। শক্তিশালী মুমিন আল্লাহর কাছে বেশি প্রিয় (মুসলিম ২৬৬৪)। স্বাস্থ্যের যত্নও ইবাদতের অংশ।'],
  ['isl-ramadan-ready', 'Getting ready for Ramadan', 'রমজানের প্রস্তুতি', 'Start a few weeks early: move your sleep earlier, cut down tea and coffee slowly, and practise a little more Qur’an each day. Plan simple suhur with water, dates, eggs or yogurt and whole grains. Keep exercise light and do it after iftar. Write down your goals for the month: a juz a day, a daily charity, or one habit to leave. Fasting with faith and hope brings forgiveness (Bukhari 38).', 'কয়েক সপ্তাহ আগে থেকে শুরু করুন: ঘুম আগে নিন, চা-কফি ধীরে কমান, প্রতিদিন একটু বেশি কুরআন পড়ুন। সাহরিতে পানি, খেজুর, ডিম বা দই আর লাল চাল/আটা রাখুন। ব্যায়াম হালকা রাখুন, ইফতারের পরে করুন। মাসের লক্ষ্য লিখুন: দিনে এক পারা, প্রতিদিন একটু সদকা, বা একটা অভ্যাস ছাড়া। ঈমান ও সওয়াবের আশায় রোজা রাখলে গুনাহ মাফ হয় (বুখারি ৩৮)।'],
  ['isl-character', 'Good character in small things', 'ছোট কাজে সুন্দর চরিত্র', 'Good character is shown in everyday moments: a smile is charity (Tirmidhi 1956), removing harm from the road is charity (Muslim 1009), and thanking people is part of thanking Allah (Abu Dawud 4811). Speak good or stay silent (Bukhari 6018). Control anger: the strong one is the one who holds himself when angry (Bukhari 6114). Pick one of these to practise this week.', 'সুন্দর চরিত্র দেখা যায় প্রতিদিনের ছোট মুহূর্তে: হাসিমুখ সদকা (তিরমিজি ১৯৫৬), রাস্তা থেকে কষ্টদায়ক জিনিস সরানো সদকা (মুসলিম ১০০৯), মানুষকে ধন্যবাদ দেওয়া আল্লাহর শুকরিয়ার অংশ (আবু দাউদ ৪৮১১)। ভালো বলুন বা চুপ থাকুন (বুখারি ৬০১৮)। রাগ নিয়ন্ত্রণ করুন: রাগের সময় নিজেকে সামলানোই আসল শক্তি (বুখারি ৬১১৪)। এ সপ্তাহে এর একটি অনুশীলন করুন।'],
  ['isl-money-halal', 'Halal earning and spending', 'হালাল আয় ও ব্যয়', 'Earn from honest work, keep promises in trade and avoid interest. Spend in the middle way, neither wasteful nor stingy (al-Furqan 25:67). Give charity even if small: it does not decrease wealth (Muslim 2588). Calculate zakat once a year on savings above the nisab. Write your spending down every day; it shows where your money truly goes.', 'সৎ কাজ থেকে আয় করুন, লেনদেনে কথা রাখুন, সুদ এড়িয়ে চলুন। মধ্যপন্থায় খরচ করুন, অপচয়ও নয়, কৃপণতাও নয় (সূরা ফুরকান ২৫:৬৭)। অল্প হলেও সদকা দিন: সদকা সম্পদ কমায় না (মুসলিম ২৫৮৮)। নিসাবের বেশি সঞ্চয়ে বছরে একবার যাকাত হিসাব করুন। প্রতিদিন খরচ লিখে রাখুন; টাকা আসলে কোথায় যায় তা বোঝা যায়।'],
];

/** Learn routines end with one question so the lesson sticks (7.18). Answer index is 0-based. */
const learnChecks: Record<string, { q: [string, string]; options: [string, string][]; answer: number }[]> = {
  'salah-fajr-learn': [{ q: ['How many fard rak’ahs are in Fajr?', 'ফজরের ফরজ নামাজ কত রাকাত?'], options: [['Two', 'দুই'], ['Three', 'তিন'], ['Four', 'চার']], answer: 0 }],
  'salah-dhuhr-learn': [{ q: ['What do you say in ruku?', 'রুকুতে কী বলবেন?'], options: [['Subhana Rabbiyal Azim', 'সুবহানা রব্বিয়াল আযীম'], ['Subhana Rabbiyal A’la', 'সুবহানা রব্বিয়াল আলা'], ['Allahu Akbar only', 'শুধু আল্লাহু আকবার']], answer: 0 }],
  'salah-asr-learn': [{ q: ['How many fard rak’ahs are in Asr?', 'আসরের ফরজ নামাজ কত রাকাত?'], options: [['Two', 'দুই'], ['Four', 'চার'], ['Three', 'তিন']], answer: 1 }],
  'salah-maghrib-learn': [{ q: ['How many fard rak’ahs are in Maghrib?', 'মাগরিবের ফরজ নামাজ কত রাকাত?'], options: [['Two', 'দুই'], ['Three', 'তিন'], ['Four', 'চার']], answer: 1 }],
  'salah-isha-learn': [{ q: ['What do you say in sujud?', 'সিজদায় কী বলবেন?'], options: [['Subhana Rabbiyal A’la', 'সুবহানা রব্বিয়াল আলা'], ['Sami Allahu liman hamidah', 'সামিআল্লাহু লিমান হামিদাহ'], ['Assalamu alaikum', 'আসসালামু আলাইকুম']], answer: 0 }],
  // Article check questions (7.18), keyed by article id.
  'isl-salah-focus': [{ q: ['Where should you look during salah?', 'নামাজে কোথায় তাকাবেন?'], options: [['At the place of sujud', 'সিজদার জায়গায়'], ['At the ceiling', 'ছাদের দিকে'], ['Around the room', 'চারদিকে']], answer: 0 }],
  'isl-wudu-basics': [{ q: ['Which is an obligatory part of wudu?', 'ওযুর ফরজ অংশ কোনটি?'], options: [['Rinsing the nose', 'নাকে পানি দেওয়া'], ['Washing the face', 'মুখ ধোয়া'], ['Saying the shahada after', 'পরে কালিমা পড়া']], answer: 1 }],
  'isl-dhikr-daily': [{ q: ['Which phrases are “light on the tongue, heavy on the scale”?', 'কোন বাক্য “জিহ্বায় হালকা, পাল্লায় ভারী”?'], options: [['SubhanAllahi wa bihamdihi, SubhanAllahil Azim', 'সুবহানাল্লাহি ওয়া বিহামদিহি, সুবহানাল্লাহিল আযীম'], ['Bismillah only', 'শুধু বিসমিল্লাহ'], ['Assalamu alaikum', 'আসসালামু আলাইকুম']], answer: 0 }],
  'isl-quran-habit': [{ q: ['Which deeds are most beloved to Allah?', 'আল্লাহর কাছে সবচেয়ে প্রিয় আমল কোনটি?'], options: [['The biggest ones', 'সবচেয়ে বড়গুলো'], ['The most regular, even if small', 'নিয়মিত, যদিও অল্প'], ['Only those in Ramadan', 'শুধু রমজানেরগুলো']], answer: 1 }],
  'isl-health-body': [{ q: ['What did the Prophet ﷺ say about the body?', 'শরীর নিয়ে নবী ﷺ কী বলেছেন?'], options: [['It has a right over you', 'তোমার ওপর এর হক আছে'], ['It does not matter', 'এটা গুরুত্বহীন'], ['Only the soul counts', 'শুধু আত্মাই গুরুত্বপূর্ণ']], answer: 0 }],
  'isl-ramadan-ready': [{ q: ['When is it better to exercise in Ramadan?', 'রমজানে কখন ব্যায়াম করা ভালো?'], options: [['Just before iftar, hard', 'ইফতারের ঠিক আগে, কঠিন'], ['Lightly, after iftar', 'হালকা, ইফতারের পরে'], ['Never', 'কখনো না']], answer: 1 }],
  'isl-character': [{ q: ['Who is truly strong?', 'আসল শক্তিশালী কে?'], options: [['The one who wins fights', 'যে লড়াইয়ে জেতে'], ['The one who controls himself when angry', 'যে রাগের সময় নিজেকে সামলায়'], ['The richest one', 'যে সবচেয়ে ধনী']], answer: 1 }],
  'isl-money-halal': [{ q: ['What does charity do to wealth?', 'সদকা সম্পদে কী করে?'], options: [['It does not decrease it', 'কমায় না'], ['It halves it', 'অর্ধেক করে'], ['Nothing is said', 'কিছু বলা নেই']], answer: 0 }],
};

/** 7.2: adhan sounds bundled in the app; the user picks one per prayer, or vibrate, or silent. */
const prayerAlerts = {
  sounds: [{ id: 'adhan', title: l('Adhan', 'আযান') }, { id: 'adhan_fajr', title: l('Adhan (Fajr)', 'আযান (ফজর)') }, { id: 'chime', title: l('Soft chime', 'হালকা ঘণ্টা') }],
  modes: ['SOUND', 'VIBRATE', 'SILENT'],
  defaults: { fajr: { mode: 'SOUND', sound: 'adhan_fajr', offset: 0 }, dhuhr: { mode: 'SOUND', sound: 'adhan', offset: 0 }, asr: { mode: 'SOUND', sound: 'adhan', offset: 0 }, maghrib: { mode: 'SOUND', sound: 'adhan', offset: 0 }, isha: { mode: 'SOUND', sound: 'adhan', offset: 0 } },
  offsets: [-15, -10, -5, 0, 5, 10, 15, 20, 30],
};

export async function phase4Content(db: any) {
  for (const [i, h] of hadith.entries()) {
    const [collection, number, grade, topic, narrator, en, bn] = h;
    const id = `hd_${collection.toLowerCase().replace(/\s+/g, '')}_${number}`;
    const data = { collection, number, grade, topic, narrator: l(narrator[0], narrator[1]), text: l(en, bn), sortOrder: i };
    if (!(await db.hadith.findUnique({ where: { id } }))) await db.hadith.create({ data: { id, ...data, status: 'REVIEW' } });
    else if (over()) await db.hadith.update({ where: { id }, data });
  }
  for (const [i, [id, en, bn, ben, bbn]] of articles.entries()) {
    const data = { area: 'ISLAM', title: l(en, bn), body: l(ben, bbn), minutes: 2, sources: [], sortOrder: 500 + i };
    // Faith texts wait for a reviewer; the app shows them with a "pending review" note via the review queue.
    if (!(await db.selfCareArticle.findUnique({ where: { id } }))) await db.selfCareArticle.create({ data: { id, ...data, status: 'REVIEW' } });
    else if (over()) await db.selfCareArticle.update({ where: { id }, data });
  }
  for (const t of extraPrayers) {
    if (!(await db.taskTemplate.findUnique({ where: { id: t.id } }))) await db.taskTemplate.create({ data: { ...t, category: 'FAITH', defaultWeight: 3, religionCode: 'ISLAM', isCore: false, isPublished: false } });
  }
  for (const [id, [en, bn]] of Object.entries(templateWhy)) {
    const row = await db.taskTemplate.findUnique({ where: { id } });
    if (row && (!row.why || over())) await db.taskTemplate.update({ where: { id }, data: { why: l(en, bn) } });
  }
  const cfg = async (key: string, value: unknown) => {
    const row = await db.appConfig.findUnique({ where: { key } });
    if (!row) await db.appConfig.create({ data: { key, value } });
    else if (over()) await db.appConfig.update({ where: { key }, data: { value } });
  };
  await cfg('whyByCategory', Object.fromEntries(Object.entries(whyByCategory).map(([k, [en, bn]]) => [k, l(en, bn)])));
  const checks = Object.fromEntries(Object.entries(learnChecks).map(([k, qs]) => [k, qs.map((q) => ({ q: l(...q.q), options: q.options.map((o) => l(...o)), answer: q.answer }))]));
  const oldChecks = await db.appConfig.findUnique({ where: { key: 'learnChecks' } });
  // New keys are added to an existing config without touching what the admin edited.
  if (oldChecks && !over()) await db.appConfig.update({ where: { key: 'learnChecks' }, data: { value: { ...checks, ...(oldChecks.value as object) } } });
  else await cfg('learnChecks', checks);
  await cfg('prayerAlerts', prayerAlerts);
  // 21.1: six card types. MILESTONE and BADGE join the four from Phase 2, each with three headline variants (21.6).
  for (const [type, hs] of [
    ['MILESTONE', [['Milestone reached: {milestone}', 'মাইলফলক ছুঁয়েছি: {milestone}'], ['One more step done', 'আরও এক ধাপ এগোলাম'], ['Small steps, real progress', 'ছোট ধাপ, সত্যিকারের অগ্রগতি']]],
    ['BADGE', [['New badge: {badge}', 'নতুন ব্যাজ: {badge}'], ['Earned it', 'অর্জন করলাম'], ['Showing up pays off', 'নিয়মিত থাকার ফল']]],
  ] as [string, [string, string][]][]) {
    const id = `sct_${type.toLowerCase()}`;
    if (!(await db.shareCardTemplate.findUnique({ where: { id } }))) await db.shareCardTemplate.create({ data: { id, type, headlines: hs.map(([en, bn]) => l(en, bn)), active: true } });
  }
  // 6.12: a Ramadan variant of every program: shorter sessions, after iftar.
  const programs = await db.program.findMany({ where: { variantOf: null }, include: { steps: true } });
  const have = new Set((await db.program.findMany({ where: { variantOf: { not: null } }, select: { variantOf: true } })).map((p: any) => p.variantOf));
  for (const p of programs) {
    if (have.has(p.id) || p.slug.endsWith('-ramadan')) continue;
    const title = p.title as { en: string; bn: string };
    const summary = p.summary as { en: string; bn: string };
    await db.program.create({ data: {
      slug: `${p.slug}-ramadan`, category: p.category, title: l(`${title.en} (Ramadan)`, `${title.bn} (রমজান)`),
      summary: l(`${summary.en} Ramadan version: shorter and gentler, best after iftar.`, `${summary.bn} রমজান সংস্করণ: ছোট ও হালকা, ইফতারের পরে করুন।`),
      durationDays: p.durationDays, minutes: Math.max(5, Math.round(p.minutes * 0.7)), level: p.level, imageKey: p.imageKey, status: p.status, sortOrder: p.sortOrder + 1000,
      areaId: p.areaId, schedule: p.schedule, variantOf: p.id, audience: p.audience,
      steps: { create: p.steps.map((s: any) => ({ week: s.week, title: s.title, ...Object.fromEntries(Object.entries(s).filter(([k]) => !['id', 'programId', 'week', 'title'].includes(k))) })) },
    } });
  }
}

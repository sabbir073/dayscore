/**
 * M30 content pack: symptom chips, red flags, 40 cycle rules (4 phases x 10) and 60 coach lines (4 phases x 3 styles x 5),
 * plus the gentle period-day routine. Rules start as REVIEW until a medical reviewer approves them (shown with a note).
 * Wellness guidance only: nothing here treats pain, PMS or PCOS.
 */
const bi = (s: string) => { const [en, bn] = s.split('~'); return { en: en.trim(), bn: (bn ?? en).trim() }; };

const NHS_PERIODS = { name: 'NHS: Periods', url: 'https://www.nhs.uk/conditions/periods/' };
const NHS_PAIN = { name: 'NHS: Period pain', url: 'https://www.nhs.uk/conditions/period-pain/' };
const NHS_PMS = { name: 'NHS: PMS (premenstrual syndrome)', url: 'https://www.nhs.uk/conditions/pre-menstrual-syndrome/' };
const NHS_HEAVY = { name: 'NHS: Heavy periods', url: 'https://www.nhs.uk/conditions/heavy-periods/' };
const NHS_MISSED = { name: 'NHS: Stopped or missed periods', url: 'https://www.nhs.uk/conditions/stopped-or-missed-periods/' };
const WHO_ANAEMIA = { name: 'WHO: Anaemia', url: 'https://www.who.int/news-room/fact-sheets/detail/anaemia' };
const WHO_PA = { name: 'WHO: Physical activity', url: 'https://www.who.int/news-room/fact-sheets/detail/physical-activity' };

export const cycleSymptoms = [
  ['CRAMPS', 'SYMPTOM', 'Cramps~পেট ব্যথা', 'activity'],
  ['HEADACHE', 'SYMPTOM', 'Headache~মাথা ব্যথা', 'brain'],
  ['FATIGUE', 'SYMPTOM', 'Tired~ক্লান্তি', 'battery-low'],
  ['MOOD', 'SYMPTOM', 'Low mood~মুড খারাপ', 'cloud'],
  ['BLOATING', 'SYMPTOM', 'Bloating~ফোলা ভাব', 'circle'],
  ['BACK_PAIN', 'SYMPTOM', 'Back pain~কোমর ব্যথা', 'activity'],
  ['CRAVINGS', 'SYMPTOM', 'Cravings~খাবারের ইচ্ছা', 'cookie'],
  ['ACNE', 'SYMPTOM', 'Spots~ব্রণ', 'circle-dot'],
  ['SLEEP_TROUBLE', 'SYMPTOM', 'Poor sleep~ঘুমের সমস্যা', 'moon'],
  ['TENDER_BREASTS', 'SYMPTOM', 'Tender breasts~স্তনে ব্যথা', 'heart'],
  ['VERY_HEAVY', 'RED_FLAG', 'Very heavy bleeding~খুব বেশি রক্তপাত', 'droplets', 'Soaking a pad or tampon every 1-2 hours, or large clots. Please see a doctor soon.~১-২ ঘণ্টায় প্যাড ভিজে যাচ্ছে বা বড় জমাট রক্ত। দ্রুত ডাক্তার দেখান।'],
  ['SEVERE_PAIN', 'RED_FLAG', 'Severe pain~তীব্র ব্যথা', 'zap', 'Pain that stops you doing normal things, or pain with fever. Please see a doctor.~যে ব্যথায় স্বাভাবিক কাজ করা যায় না, বা ব্যথার সাথে জ্বর। ডাক্তার দেখান।'],
  ['DIZZY_FAINT', 'RED_FLAG', 'Dizzy or faint~মাথা ঘোরা বা অজ্ঞান ভাব', 'circle-alert', 'Feeling faint or very breathless can mean low iron. Please see a doctor; if you faint, get help now.~অজ্ঞান ভাব বা খুব শ্বাসকষ্ট রক্তস্বল্পতার লক্ষণ হতে পারে। ডাক্তার দেখান; অজ্ঞান হলে এখনই সাহায্য নিন।'],
  ['BLEED_AFTER_MENOPAUSE', 'RED_FLAG', 'Bleeding after menopause~মেনোপজের পরে রক্তপাত', 'circle-alert', 'Any bleeding a year or more after your periods stopped needs a doctor’s check.~মাসিক বন্ধের এক বছর বা তার পরে যেকোনো রক্তপাতে ডাক্তারের পরীক্ষা দরকার।'],
  ['LONG_BLEED', 'RED_FLAG_AUTO', 'Bleeding for more than 7 days~৭ দিনের বেশি রক্তপাত', 'calendar', 'A period that lasts more than 7 days is worth checking with a doctor.~৭ দিনের বেশি স্থায়ী মাসিক হলে ডাক্তারের সাথে কথা বলুন।'],
  ['NO_PERIOD_90', 'RED_FLAG_AUTO', 'No period for 90 days~৯০ দিন মাসিক হয়নি', 'calendar-x', 'No period for 3 months (and not pregnant) is worth a doctor’s check.~৩ মাস মাসিক না হলে (গর্ভবতী না হলে) ডাক্তার দেখান।'],
].map(([code, kind, name, icon, help], i) => ({ code, kind, name: bi(name), icon, help: help ? bi(help) : null, sortOrder: i, isActive: true }));

type R = [string, string, string, string, Record<string, unknown>, object[]];
const RULES: R[] = [
  // ---- PERIOD days
  ['PERIOD', 'FITNESS', 'High-impact moves and inversions swap for walking, gentle yoga and stretching; about 30% less. You can switch back.~লাফ-ঝাঁপ ও উল্টো ভঙ্গির বদলে হাঁটা, হালকা যোগ ও স্ট্রেচ; প্রায় ৩০% কম। চাইলে আগেরটায় ফিরতে পারেন।', 'Many women feel heavier and more tired on period days; gentle movement often eases cramps.~পিরিয়ডের দিনে অনেকে ভারী ও ক্লান্ত বোধ করেন; হালকা নড়াচড়া অনেক সময় পেটব্যথা কমায়।', { swap: true, dose: 0.7, routine: 'cycle-gentle' }, [NHS_PAIN, WHO_PA]],
  ['PERIOD', 'FITNESS', 'A 10-minute easy walk counts as today’s exercise.~১০ মিনিট আস্তে হাঁটাই আজকের ব্যায়াম হিসেবে ধরা হবে।', 'Light activity keeps you moving without pushing.~হালকা নড়াচড়ায় শরীর সচল থাকে, চাপ পড়ে না।', { routine: 'walk-20' }, [NHS_PAIN]],
  ['PERIOD', 'FITNESS', 'Rest is a full task today. If you skip exercise, mark it as rest: your score stays whole.~আজ বিশ্রামও পুরো একটি কাজ। ব্যায়াম না করলে "বিশ্রাম" দিন: স্কোর কমবে না।', 'Rest is part of training.~বিশ্রামও অনুশীলনের অংশ।', { restTask: true }, [NHS_PERIODS]],
  ['PERIOD', 'FOOD', 'Add iron: dal, leafy greens (শাক), eggs or small fish today.~আয়রন যোগ করুন: আজ ডাল, শাক, ডিম বা ছোট মাছ।', 'You lose some iron with bleeding; iron-rich food helps refill it.~রক্তপাতে কিছু আয়রন কমে; আয়রনসমৃদ্ধ খাবার তা পূরণে সাহায্য করে।', { foodTags: ['IRON'] }, [WHO_ANAEMIA]],
  ['PERIOD', 'FOOD', 'Have greens with lemon or a guava; keep tea an hour away from meals.~শাকের সাথে লেবু বা পেয়ারা খান; খাবারের এক ঘণ্টা আগে-পরে চা নয়।', 'Vitamin C helps iron absorb; tea with meals reduces it.~ভিটামিন সি আয়রন শোষণে সাহায্য করে; খাবারের সাথে চা তা কমায়।', { foodTags: ['VITAMIN_C'] }, [WHO_ANAEMIA]],
  ['PERIOD', 'FOOD', 'Warm, simple food: khichuri, soup, warm water.~গরম, সহজ খাবার: খিচুড়ি, স্যুপ, কুসুম গরম পানি।', 'Warm food and drinks feel comforting for many with cramps.~পেটব্যথায় গরম খাবার ও পানীয় অনেকের আরাম দেয়।', { foodTags: ['WARM'] }, [NHS_PAIN]],
  ['PERIOD', 'MIND', 'Your coach speaks softer today. A heat pad and a few slow breaths can help.~আজ কোচ আরও নরম ভাবে কথা বলবে। গরম সেঁক আর কয়েকটা ধীর শ্বাস সাহায্য করতে পারে।', 'Heat on the tummy and relaxation are common self-care for period pain.~পেটে গরম সেঁক ও রিল্যাক্সেশন পেটব্যথার প্রচলিত যত্ন।', { coachTone: 'GENTLE', routine: 'calm-breathing' }, [NHS_PAIN]],
  ['PERIOD', 'MIND', 'Plan a lighter day if you can; move one non-urgent task to tomorrow.~পারলে দিনটা হালকা রাখুন; জরুরি নয় এমন একটা কাজ কালকে সরান।', 'Less pressure on low-energy days.~কম শক্তির দিনে চাপ কম রাখা ভালো।', { lighterDay: true }, [NHS_PERIODS]],
  ['PERIOD', 'SLEEP', 'Sleep reminder 30 minutes earlier tonight.~আজ রাতে ঘুমের রিমাইন্ডার ৩০ মিনিট আগে।', 'Extra rest helps when you feel tired.~ক্লান্ত লাগলে বাড়তি ঘুম সাহায্য করে।', { sleepShiftMin: -30 }, [NHS_PMS]],
  ['PERIOD', 'WATER', 'One extra glass of water today.~আজ এক গ্লাস বেশি পানি।', 'Staying hydrated can ease headaches and tiredness.~পর্যাপ্ত পানি মাথাব্যথা ও ক্লান্তি কমাতে পারে।', { waterDelta: 1 }, [NHS_PERIODS]],
  // ---- After the period (follicular)
  ['FOLLICULAR', 'FITNESS', 'Your normal plan is back. Many feel stronger now: a good week for a strength session.~স্বাভাবিক পরিকল্পনা ফিরে এসেছে। এখন অনেকে বেশি শক্তি পান: শক্তির ব্যায়ামের ভালো সপ্তাহ।', 'Energy often rises after the period.~মাসিকের পরে প্রায়ই শক্তি বাড়ে।', { strengthOffer: true, routine: 'full-body-7-beginner' }, [WHO_PA]],
  ['FOLLICULAR', 'FITNESS', 'Try one step up on your journey if your last week felt easy.~গত সপ্তাহ সহজ লাগলে যাত্রায় এক ধাপ এগোতে পারেন।', 'Progress when it feels right, never through pain.~ঠিক লাগলে এগোন, ব্যথা নিয়ে কখনো নয়।', {}, [WHO_PA]],
  ['FOLLICULAR', 'FITNESS', 'A brisk walk or a short run fits well this week.~এ সপ্তাহে দ্রুত হাঁটা বা ছোট দৌড় ভালো মানায়।', 'Regular moderate activity is good for heart and mood.~নিয়মিত মাঝারি ব্যায়াম হৃদয় ও মনের জন্য ভালো।', {}, [WHO_PA]],
  ['FOLLICULAR', 'FOOD', 'Normal plan: keep protein in each meal (dal, egg, fish).~স্বাভাবিক পরিকল্পনা: প্রতিবেলায় প্রোটিন রাখুন (ডাল, ডিম, মাছ)।', 'Protein helps muscles recover.~প্রোটিন পেশি সারাতে সাহায্য করে।', { foodTags: ['LEAN_PROTEIN'] }, [WHO_PA]],
  ['FOLLICULAR', 'FOOD', 'Keep the iron going a few more days after bleeding.~রক্তপাতের পরেও কয়েকদিন আয়রনসমৃদ্ধ খাবার চালিয়ে যান।', 'Refills iron lost during the period.~মাসিকে কমে যাওয়া আয়রন পূরণ হয়।', { foodTags: ['IRON'] }, [WHO_ANAEMIA]],
  ['FOLLICULAR', 'FOOD', 'Colourful vegetables at lunch and dinner.~দুপুর ও রাতে রঙিন সবজি।', 'Fibre and vitamins support steady energy.~আঁশ ও ভিটামিন স্থির শক্তি দেয়।', { foodTags: ['HIGH_FIBRE'] }, [WHO_PA]],
  ['FOLLICULAR', 'MIND', 'A good week to start something new or tackle a hard task.~নতুন কিছু শুরু বা কঠিন কাজ ধরার ভালো সপ্তাহ।', 'Use the days you feel best.~যে দিনগুলো ভালো লাগে, সেগুলো কাজে লাগান।', {}, [NHS_PERIODS]],
  ['FOLLICULAR', 'MIND', 'Normal coach tone.~কোচের স্বাভাবিক সুর।', 'No change needed.~কোনো পরিবর্তন দরকার নেই।', {}, [NHS_PERIODS]],
  ['FOLLICULAR', 'SLEEP', 'Normal sleep time.~স্বাভাবিক ঘুমের সময়।', 'Keep your usual routine.~নিয়মিত রুটিন রাখুন।', {}, [NHS_PERIODS]],
  ['FOLLICULAR', 'WATER', 'Your usual water goal.~স্বাভাবিক পানির লক্ষ্য।', 'No change needed.~কোনো পরিবর্তন দরকার নেই।', {}, [NHS_PERIODS]],
  // ---- Mid-cycle
  ['MID', 'FITNESS', 'Normal plan.~স্বাভাবিক পরিকল্পনা।', 'Most women can train as usual mid-cycle.~মাঝামাঝি সময়ে অধিকাংশই স্বাভাবিকভাবে ব্যায়াম করতে পারেন।', {}, [WHO_PA]],
  ['MID', 'FITNESS', 'Warm up well before strength work; take care with knees on jumps.~শক্তির ব্যায়ামের আগে ভালো করে ওয়ার্মআপ; লাফের সময় হাঁটুর যত্ন নিন।', 'A good warm-up lowers injury risk at any time.~ভালো ওয়ার্মআপ যেকোনো সময় আঘাতের ঝুঁকি কমায়।', { routine: 'warmup-3' }, [WHO_PA]],
  ['MID', 'FITNESS', 'If you feel a one-sided twinge, slow down; it usually passes.~একপাশে হালকা টান লাগলে ধীর হন; সাধারণত চলে যায়।', 'Some feel brief mid-cycle discomfort; pain that stays needs a doctor.~কেউ কেউ মাঝামাঝি সময়ে অল্প অস্বস্তি বোধ করেন; ব্যথা থেকে গেলে ডাক্তার দেখান।', {}, [NHS_PERIODS]],
  ['MID', 'FOOD', 'Normal plan.~স্বাভাবিক পরিকল্পনা।', 'No change needed.~কোনো পরিবর্তন দরকার নেই।', {}, [NHS_PERIODS]],
  ['MID', 'FOOD', 'Calcium foods: milk, yoghurt (doi), small fish with bones.~ক্যালসিয়াম: দুধ, দই, কাঁটাসহ ছোট মাছ।', 'Calcium matters for bones at every age.~সব বয়সে হাড়ের জন্য ক্যালসিয়াম দরকার।', { foodTags: ['CALCIUM'] }, [WHO_PA]],
  ['MID', 'FOOD', 'Fruit for a snack instead of sweets.~মিষ্টির বদলে নাশতায় ফল।', 'Steadier energy through the day.~সারাদিন স্থির শক্তি।', { foodTags: ['FRUIT'] }, [WHO_PA]],
  ['MID', 'MIND', 'Normal coach tone.~কোচের স্বাভাবিক সুর।', 'No change needed.~কোনো পরিবর্তন দরকার নেই।', {}, [NHS_PERIODS]],
  ['MID', 'MIND', 'Note how you feel this week; it helps the app learn your pattern.~এ সপ্তাহে কেমন লাগছে লিখে রাখুন; অ্যাপ আপনার ধরন শিখবে।', 'Your own notes are the best guide.~আপনার নিজের নোটই সেরা দিশা।', {}, [NHS_PMS]],
  ['MID', 'SLEEP', 'Normal sleep time.~স্বাভাবিক ঘুমের সময়।', 'Keep your usual routine.~নিয়মিত রুটিন রাখুন।', {}, [NHS_PERIODS]],
  ['MID', 'WATER', 'Your usual water goal.~স্বাভাবিক পানির লক্ষ্য।', 'No change needed.~কোনো পরিবর্তন দরকার নেই।', {}, [NHS_PERIODS]],
  // ---- Before the period (luteal)
  ['LUTEAL', 'FITNESS', 'Moderate effort this week: same moves, a little less; more stretching at the end.~এ সপ্তাহে মাঝারি চেষ্টা: একই ব্যায়াম, একটু কম; শেষে বেশি স্ট্রেচ।', 'Many feel heavier and more tired before the period.~মাসিকের আগে অনেকে ভারী ও ক্লান্ত বোধ করেন।', { dose: 0.85, routine: 'cooldown-3' }, [NHS_PMS]],
  ['LUTEAL', 'FITNESS', 'Walking and stretching help with bloating and mood.~হাঁটা ও স্ট্রেচ ফোলা ভাব ও মুডে সাহায্য করে।', 'Regular exercise is a common self-care for PMS.~নিয়মিত ব্যায়াম PMS-এর প্রচলিত যত্ন।', { routine: 'morning-mobility' }, [NHS_PMS]],
  ['LUTEAL', 'FITNESS', 'Skip a max test this week; save it for after your period.~এ সপ্তাহে সর্বোচ্চ পরীক্ষা নয়; মাসিকের পরে করুন।', 'Tests are fairer on your stronger days.~শক্তিশালী দিনে পরীক্ষা বেশি ঠিক হয়।', { noMaxTest: true }, [WHO_PA]],
  ['LUTEAL', 'FOOD', 'Less salt and fewer chips or pickles; more fibre (fruit, vegetables, whole grains).~লবণ, চিপস, আচার কম; আঁশ বেশি (ফল, সবজি, লাল চাল/আটা)।', 'Less salt and more fibre can ease bloating.~কম লবণ ও বেশি আঁশ ফোলা ভাব কমাতে পারে।', { foodTags: ['LOW_SODIUM', 'HIGH_FIBRE'] }, [NHS_PMS]],
  ['LUTEAL', 'FOOD', 'Small regular meals; a banana or dates when cravings hit.~অল্প অল্প নিয়মিত খাবার; খিদে বা মিষ্টির ইচ্ছায় কলা বা খেজুর।', 'Regular meals keep energy and mood steadier.~নিয়মিত খাবারে শক্তি ও মুড স্থির থাকে।', { foodTags: ['FRUIT'] }, [NHS_PMS]],
  ['LUTEAL', 'FOOD', 'Go easy on tea, coffee and cola in the evening.~সন্ধ্যায় চা, কফি, কোলা কম।', 'Caffeine can worsen sleep and irritability.~ক্যাফেইন ঘুম ও খিটখিটে ভাব বাড়াতে পারে।', { foodTags: ['LOW_CAFFEINE'] }, [NHS_PMS]],
  ['LUTEAL', 'MIND', 'A short mood check-in once a day; a 3-minute breathing routine is ready.~দিনে একবার মুড চেক-ইন; ৩ মিনিটের শ্বাসের রুটিন তৈরি।', 'Noticing your mood helps you plan kindly.~নিজের মুড খেয়াল করলে দিনটা সহজ করে সাজানো যায়।', { moodCheck: true, routine: 'calm-breathing' }, [NHS_PMS]],
  ['LUTEAL', 'MIND', 'If you feel low or irritable, it is not your fault; be gentle with yourself and others.~মন খারাপ বা খিটখিটে লাগলে এটা আপনার দোষ নয়; নিজের ও অন্যদের প্রতি নরম থাকুন।', 'Mood changes before a period are common.~মাসিকের আগে মুড বদলানো সাধারণ ব্যাপার।', {}, [NHS_PMS]],
  ['LUTEAL', 'SLEEP', 'Keep a regular bedtime; screens off 30 minutes earlier.~নিয়মিত ঘুমের সময়; ৩০ মিনিট আগে স্ক্রিন বন্ধ।', 'Good sleep eases PMS tiredness.~ভালো ঘুম PMS-এর ক্লান্তি কমায়।', { sleepShiftMin: -15 }, [NHS_PMS]],
  ['LUTEAL', 'WATER', 'Water through the day helps with bloating.~সারাদিন পানি পান ফোলা ভাবে সাহায্য করে।', 'Hydration can reduce water retention feelings.~পর্যাপ্ত পানি শরীরে পানি জমার অনুভূতি কমাতে পারে।', {}, [NHS_PMS]],
];
export const cycleRules = RULES.map(([phase, domain, action, reason, extra, sources], i) => ({
  id: `cyc_${phase.toLowerCase()}_${domain.toLowerCase()}_${i + 1}`, phase, domain, action: { text: bi(action), ...extra }, reason: bi(reason), sources, status: 'REVIEW', sortOrder: i,
}));

// Coach lines: GENTLE, DIRECT, FIRM for each phase, 5 each (60).
const COACH: [string, string, string, string][] = [
  ['CYCLE_PERIOD', 'Go easy today. Rest is part of the plan.~আজ আস্তে চলুন। বিশ্রামও পরিকল্পনার অংশ।', 'Light day. A short walk, warm food, early sleep.~হালকা দিন। ছোট হাঁটা, গরম খাবার, আগে ঘুম।', 'Lighter, not zero: one gentle routine and done.~হালকা, শূন্য নয়: একটা হালকা রুটিন, ব্যস।'],
  ['CYCLE_PERIOD', 'Your body is working hard. Be kind to it.~আপনার শরীর আজ অনেক পরিশ্রম করছে। ওর প্রতি দয়া রাখুন।', 'Swap the hard workout for stretching today.~আজ কঠিন ব্যায়ামের বদলে স্ট্রেচ।', 'Keep the habit alive with ten easy minutes.~দশ মিনিট সহজ নড়াচড়ায় অভ্যাসটা বাঁচিয়ে রাখুন।'],
  ['CYCLE_PERIOD', 'A warm drink and a slow breath. You are doing well.~একটা গরম পানীয় আর ধীর শ্বাস। আপনি ভালো করছেন।', 'Iron today: dal, greens, egg.~আজ আয়রন: ডাল, শাক, ডিম।', 'Eat well today; it shows tomorrow.~আজ ভালো খান; কাল বোঝা যাবে।'],
  ['CYCLE_PERIOD', 'Nothing to prove today. Small is enough.~আজ কিছু প্রমাণ করার নেই। অল্পই যথেষ্ট।', 'Mark rest if you skip exercise. Your score is safe.~ব্যায়াম না করলে বিশ্রাম দিন। স্কোর ঠিক থাকবে।', 'Rest on purpose, not by accident. Mark it.~ইচ্ছে করে বিশ্রাম নিন, ভুলে নয়। চিহ্ন দিন।'],
  ['CYCLE_PERIOD', 'Listen to your body. It knows.~শরীরের কথা শুনুন। সে জানে।', 'Sleep 30 minutes earlier tonight.~আজ রাতে ৩০ মিনিট আগে ঘুম।', 'Bed early tonight. Non-negotiable.~আজ আগে ঘুম। এটা নিশ্চিত করুন।'],
  ['CYCLE_FOLLICULAR', 'Energy is coming back. Enjoy it.~শক্তি ফিরছে। উপভোগ করুন।', 'Good week for strength. Book a session.~শক্তির ব্যায়ামের ভালো সপ্তাহ। একটা সেশন ঠিক করুন।', 'Strong days ahead. Use them.~সামনে শক্তির দিন। কাজে লাগান।'],
  ['CYCLE_FOLLICULAR', 'Try something new this week, gently.~এ সপ্তাহে নতুন কিছু চেষ্টা করুন, আস্তে।', 'Step up one level if last week felt easy.~গত সপ্তাহ সহজ লাগলে এক ধাপ উঠুন।', 'Time to push a little. One level up.~একটু ঠেলার সময়। এক ধাপ উপরে।'],
  ['CYCLE_FOLLICULAR', 'You are back to your usual self. Welcome back.~আপনি আবার আগের মতো। স্বাগতম।', 'Normal plan resumes today.~আজ থেকে স্বাভাবিক পরিকল্পনা।', 'Back on plan. Full effort today.~পরিকল্পনায় ফিরুন। আজ পূর্ণ চেষ্টা।'],
  ['CYCLE_FOLLICULAR', 'Protein at each meal helps you feel strong.~প্রতিবেলায় প্রোটিন শক্তি দেয়।', 'Add an egg or dal to every meal.~প্রতিবেলায় একটা ডিম বা ডাল।', 'Fuel the work: protein every meal.~কাজের জ্বালানি: প্রতিবেলায় প্রোটিন।'],
  ['CYCLE_FOLLICULAR', 'A brisk walk would feel lovely today.~আজ দ্রুত হাঁটা দারুণ লাগবে।', 'Walk fast for 20 minutes today.~আজ ২০ মিনিট দ্রুত হাঁটুন।', '20 minutes, brisk. Go.~২০ মিনিট, দ্রুত। চলুন।'],
  ['CYCLE_MID', 'Steady and well. Keep your rhythm.~স্থির ও ভালো। ছন্দ ধরে রাখুন।', 'Normal plan today.~আজ স্বাভাবিক পরিকল্পনা।', 'On plan. Keep going.~পরিকল্পনামতো। চালিয়ে যান।'],
  ['CYCLE_MID', 'Warm up well before you start.~শুরুর আগে ভালো করে ওয়ার্মআপ।', 'Three minutes of warm-up first.~আগে তিন মিনিট ওয়ার্মআপ।', 'Warm-up first, always.~আগে ওয়ার্মআপ, সবসময়।'],
  ['CYCLE_MID', 'Note how you feel; it helps you plan.~কেমন লাগছে লিখে রাখুন; পরিকল্পনায় কাজে আসবে।', 'One line in your log today.~আজ লগে এক লাইন।', 'Log it. Data helps you.~লিখে রাখুন। তথ্য আপনাকে সাহায্য করে।'],
  ['CYCLE_MID', 'Fruit instead of sweets would be kind to you.~মিষ্টির বদলে ফল আপনার জন্য ভালো।', 'Fruit for the snack today.~আজ নাশতায় ফল।', 'Swap the sweet for fruit.~মিষ্টি বাদ, ফল নিন।'],
  ['CYCLE_MID', 'You are doing lovely work. Keep at it.~আপনি চমৎকার করছেন। চালিয়ে যান।', 'Keep the streak going.~ধারাবাহিকতা বজায় রাখুন।', 'Do not break the chain.~ধারাটা ভাঙবেন না।'],
  ['CYCLE_LUTEAL', 'If today feels heavy, that is okay. Go a little slower.~আজ ভারী লাগলে ঠিক আছে। একটু ধীরে চলুন।', 'Moderate effort this week; stretch at the end.~এ সপ্তাহে মাঝারি চেষ্টা; শেষে স্ট্রেচ।', 'Keep moving, lighter. No skipping.~চলতে থাকুন, হালকা করে। বাদ নয়।'],
  ['CYCLE_LUTEAL', 'Be gentle with yourself; moods come and go.~নিজের প্রতি নরম থাকুন; মুড আসে যায়।', 'Three slow breaths when you feel tense.~টান লাগলে তিনটা ধীর শ্বাস।', 'Feel it, breathe, then carry on.~অনুভব করুন, শ্বাস নিন, তারপর চালিয়ে যান।'],
  ['CYCLE_LUTEAL', 'Less salt may ease the bloating.~লবণ কম খেলে ফোলা ভাব কমতে পারে।', 'Skip chips and pickles this week.~এ সপ্তাহে চিপস ও আচার বাদ।', 'Cut the salt this week.~এ সপ্তাহে লবণ কমান।'],
  ['CYCLE_LUTEAL', 'A banana or dates can calm a craving.~কলা বা খেজুরে খাওয়ার ইচ্ছা শান্ত হয়।', 'Small meals, regular times.~অল্প খাবার, নিয়মিত সময়ে।', 'Plan your snacks before cravings plan them.~ইচ্ছা আসার আগেই নাশতা ঠিক করুন।'],
  ['CYCLE_LUTEAL', 'Sleep is your friend this week.~এ সপ্তাহে ঘুম আপনার বন্ধু।', 'Screens off 30 minutes earlier.~৩০ মিনিট আগে স্ক্রিন বন্ধ।', 'Lights out on time tonight.~আজ সময়মতো বাতি নিভিয়ে দিন।'],
];
export const cycleCoach = COACH.flatMap(([moment, g, d, f], i) => [['GENTLE', g], ['DIRECT', d], ['FIRM', f]].map(([tone, s]) => ({ id: `cyc_coach_${i + 1}_${tone.toLowerCase()}`, moment, tone, body: bi(s), weight: 1, isActive: true })));

export const cycleGentleRoutine = {
  r: {
    slug: 'cycle-gentle', type: 'EXERCISE', title: bi('Gentle period-day movement~পিরিয়ডের দিনের হালকা নড়াচড়া'),
    summary: bi('Slow walking, gentle yoga and stretching. No jumping, no upside-down poses.~ধীর হাঁটা, হালকা যোগ ও স্ট্রেচ। কোনো লাফ বা উল্টো ভঙ্গি নেই।'),
    durationMin: 12, difficulty: 'BEGINNER', equipment: [], targetAreas: ['LOW_IMPACT', 'STRETCH'], audience: 'ALL', contraindications: [], coverKey: 'stretch', status: 'PUBLISHED', sortOrder: 90,
  },
  steps: [
    { itemSlug: 'belly-breathing', durationSec: 60 },
    { itemSlug: 'gentle-walk', durationSec: 240 },
    { itemSlug: 'cat-cow', durationSec: 45 },
    { itemSlug: 'hip-circles', reps: 8 },
    { itemSlug: 'pelvic-tilt', reps: 8 },
    { itemSlug: 'child-pose', durationSec: 45 },
    { itemSlug: 'spinal-twist', durationSec: 40 },
    { itemSlug: 'sit-and-breathe', durationSec: 60 },
  ],
};

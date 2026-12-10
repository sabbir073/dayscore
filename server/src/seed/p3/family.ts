/** M31 content pack: family budget categories, 6 family templates, allowance presets, 60 coach lines (Phase 3 Part 5, 8.5). */
type L = { en: string; bn: string };
const bi = (s: string): L => { const [en, bn] = s.split('~'); return { en, bn }; };

export const familyCategories = [
  { id: 'bazar', name: bi('Bazar~বাজার'), icon: 'shopping-basket' },
  { id: 'rent', name: bi('House rent~বাড়ি ভাড়া'), icon: 'home' },
  { id: 'utility', name: bi('Electricity, gas, water~বিদ্যুৎ-গ্যাস-পানি'), icon: 'zap' },
  { id: 'school', name: bi('School and tuition~স্কুল ও টিউশন'), icon: 'graduation-cap' },
  { id: 'health', name: bi('Health and medicine~চিকিৎসা ও ওষুধ'), icon: 'heart-pulse' },
  { id: 'transport', name: bi('Transport~যাতায়াত'), icon: 'bus' },
  { id: 'eid', name: bi('Eid and festivals~ঈদ ও উৎসব'), icon: 'moon-star' },
  { id: 'gift', name: bi('Gifts and relatives~উপহার ও আত্মীয়'), icon: 'gift' },
  { id: 'home', name: bi('Home and repairs~ঘর ও মেরামত'), icon: 'wrench' },
  { id: 'pocket', name: bi('Pocket money~হাতখরচ'), icon: 'wallet' },
  { id: 'savings', name: bi('Savings~সঞ্চয়'), icon: 'piggy-bank' },
  { id: 'other', name: bi('Other~অন্যান্য'), icon: 'circle-dot' },
];

export const allowancePresets = [
  { id: 'age6', label: bi('Age 6-9~৬-৯ বছর'), amount: 50, period: 'WEEKLY' },
  { id: 'age10', label: bi('Age 10-12~১০-১২ বছর'), amount: 100, period: 'WEEKLY' },
  { id: 'age13', label: bi('Age 13-15~১৩-১৫ বছর'), amount: 200, period: 'WEEKLY' },
  { id: 'age16', label: bi('Age 16-17~১৬-১৭ বছর'), amount: 400, period: 'WEEKLY' },
  { id: 'month16', label: bi('Age 16-17, monthly~১৬-১৭ বছর, মাসিক'), amount: 1500, period: 'MONTHLY' },
];

const chore = (s: string, icon: string, days: number[] = [], reward = 0) => ({ title: bi(s), icon, days, reward });
const COMMON_CHORES = [
  chore('Wash the dishes after dinner~রাতের খাবারের পর থালা-বাসন ধোয়া', 'utensils', [], 10),
  chore('Sweep and mop the floor~ঘর ঝাড়ু ও মোছা', 'sparkles', [0, 2, 4], 15),
  chore('Take out the rubbish~ময়লা ফেলা', 'trash-2', [1, 3, 5], 5),
  chore('Fold and put away clothes~কাপড় ভাঁজ করে রাখা', 'shirt', [6], 10),
  chore('Water the plants~গাছে পানি দেওয়া', 'sprout', [], 5),
];

export const familyTemplates = [
  {
    id: 'nuclear', emoji: '🏡', sortOrder: 0,
    name: bi('Nuclear family~একক পরিবার'), summary: bi('Parents and children under one roof.~এক ছাদের নিচে বাবা-মা ও সন্তান।'),
    budget: [['bazar', 30], ['rent', 25], ['utility', 8], ['school', 10], ['health', 5], ['transport', 7], ['savings', 10], ['other', 5]].map(([cat, share]) => ({ cat, share })),
    wallets: [{ name: 'পরিবারের ক্যাশবাক্স', kind: 'CASH' }, { name: 'যৌথ ব্যাংক', kind: 'BANK' }, { name: 'পরিবারের বিকাশ', kind: 'MFS' }],
    bills: [{ title: 'বাসা ভাড়া', kind: 'RENT', category: 'rent', dueDay: 5, amount: 15000 }, { title: 'বিদ্যুৎ বিল', kind: 'UTILITY', category: 'utility', dueDay: 10, amount: 1500 }, { title: 'গ্যাস বিল', kind: 'UTILITY', category: 'utility', dueDay: 10, amount: 1080 }, { title: 'ইন্টারনেট', kind: 'BILL', category: 'utility', dueDay: 7, amount: 800 }, { title: 'স্কুলের বেতন', kind: 'SCHOOL', category: 'school', dueDay: 10, amount: 3000 }],
    chores: COMMON_CHORES,
    goals: [{ title: 'ঈদের খরচ', icon: 'moon-star', target: 20000 }, { title: 'জরুরি তহবিল', icon: 'shield', target: 50000 }],
  },
  {
    id: 'joint', emoji: '🏘️', sortOrder: 1,
    name: bi('Joint family~যৌথ পরিবার'), summary: bi('Grandparents, parents, uncles and aunts together.~দাদা-দাদি, বাবা-মা, চাচা-চাচিরা একসাথে।'),
    budget: [['bazar', 35], ['rent', 15], ['utility', 10], ['health', 10], ['school', 8], ['eid', 5], ['savings', 10], ['other', 7]].map(([cat, share]) => ({ cat, share })),
    wallets: [{ name: 'সংসারের ক্যাশ', kind: 'CASH' }, { name: 'যৌথ ব্যাংক', kind: 'BANK' }],
    bills: [{ title: 'বাসা ভাড়া', kind: 'RENT', category: 'rent', dueDay: 5, amount: 20000 }, { title: 'বিদ্যুৎ বিল', kind: 'UTILITY', category: 'utility', dueDay: 10, amount: 3000 }, { title: 'গ্যাস বিল', kind: 'UTILITY', category: 'utility', dueDay: 10, amount: 1080 }, { title: 'দাদা-দাদির ওষুধ', kind: 'BILL', category: 'health', dueDay: 1, amount: 2500 }, { title: 'কাজের সহকারীর বেতন', kind: 'BILL', category: 'home', dueDay: 1, amount: 5000 }],
    chores: [...COMMON_CHORES, chore('Give grandparents their evening medicine~দাদা-দাদিকে সন্ধ্যার ওষুধ দেওয়া', 'pill')],
    goals: [{ title: 'বাবা-মায়ের হজ', icon: 'landmark', target: 700000 }, { title: 'ঈদের খরচ', icon: 'moon-star', target: 40000 }],
  },
  {
    id: 'expat', emoji: '✈️', sortOrder: 2,
    name: bi('Supported from abroad~প্রবাসী-সমর্থিত পরিবার'), summary: bi('A family member abroad sends money home.~পরিবারের কেউ বিদেশ থেকে টাকা পাঠান।'),
    budget: [['bazar', 30], ['rent', 20], ['school', 12], ['health', 8], ['utility', 7], ['savings', 15], ['other', 8]].map(([cat, share]) => ({ cat, share })),
    wallets: [{ name: 'পরিবারের বিকাশ', kind: 'MFS' }, { name: 'রেমিট্যান্স ব্যাংক', kind: 'BANK' }, { name: 'ঘরের ক্যাশ', kind: 'CASH' }],
    bills: [{ title: 'বাসা ভাড়া', kind: 'RENT', category: 'rent', dueDay: 5, amount: 12000 }, { title: 'বিদ্যুৎ বিল', kind: 'UTILITY', category: 'utility', dueDay: 10, amount: 1200 }, { title: 'স্কুলের বেতন', kind: 'SCHOOL', category: 'school', dueDay: 10, amount: 2500 }],
    chores: COMMON_CHORES.slice(0, 4),
    goals: [{ title: 'বাড়ি বানানো', icon: 'home', target: 1500000 }, { title: 'সন্তানের পড়াশোনা', icon: 'graduation-cap', target: 300000 }],
  },
  {
    id: 'newlyweds', emoji: '💞', sortOrder: 3,
    name: bi('Newly married~নবদম্পতি'), summary: bi('Two adults starting a home together.~দুজন মিলে নতুন সংসার।'),
    budget: [['rent', 30], ['bazar', 25], ['utility', 8], ['transport', 10], ['savings', 15], ['gift', 5], ['other', 7]].map(([cat, share]) => ({ cat, share })),
    wallets: [{ name: 'যৌথ ক্যাশ', kind: 'CASH' }, { name: 'যৌথ ব্যাংক', kind: 'BANK' }],
    bills: [{ title: 'বাসা ভাড়া', kind: 'RENT', category: 'rent', dueDay: 5, amount: 14000 }, { title: 'বিদ্যুৎ বিল', kind: 'UTILITY', category: 'utility', dueDay: 10, amount: 900 }, { title: 'ইন্টারনেট', kind: 'BILL', category: 'utility', dueDay: 7, amount: 700 }],
    chores: COMMON_CHORES.slice(0, 3),
    goals: [{ title: 'উমরাহ', icon: 'landmark', target: 350000 }, { title: 'জরুরি তহবিল', icon: 'shield', target: 60000 }],
  },
  {
    id: 'single-parent', emoji: '🤲', sortOrder: 4,
    name: bi('Single parent~একক অভিভাবক'), summary: bi('One parent running the home with the children.~একজন অভিভাবক সন্তানদের নিয়ে সংসার চালান।'),
    budget: [['bazar', 30], ['rent', 25], ['school', 15], ['health', 7], ['utility', 8], ['savings', 8], ['other', 7]].map(([cat, share]) => ({ cat, share })),
    wallets: [{ name: 'সংসারের ক্যাশ', kind: 'CASH' }],
    bills: [{ title: 'বাসা ভাড়া', kind: 'RENT', category: 'rent', dueDay: 5, amount: 10000 }, { title: 'বিদ্যুৎ বিল', kind: 'UTILITY', category: 'utility', dueDay: 10, amount: 1000 }, { title: 'স্কুলের বেতন', kind: 'SCHOOL', category: 'school', dueDay: 10, amount: 2500 }],
    chores: COMMON_CHORES,
    goals: [{ title: 'সন্তানের পড়াশোনা', icon: 'graduation-cap', target: 200000 }, { title: 'জরুরি তহবিল', icon: 'shield', target: 30000 }],
  },
  {
    id: 'elder-care', emoji: '🫶', sortOrder: 5,
    name: bi('Caring for elderly parents~বয়স্ক বাবা-মায়ের যত্ন'), summary: bi('Adult children share the care of their parents.~সন্তানেরা মিলে বাবা-মায়ের দেখাশোনা।'),
    budget: [['health', 20], ['bazar', 30], ['utility', 10], ['rent', 15], ['savings', 10], ['gift', 5], ['other', 10]].map(([cat, share]) => ({ cat, share })),
    wallets: [{ name: 'বাবা-মায়ের খরচের তহবিল', kind: 'BANK' }, { name: 'ঘরের ক্যাশ', kind: 'CASH' }],
    bills: [{ title: 'বাবা-মায়ের ওষুধ', kind: 'BILL', category: 'health', dueDay: 1, amount: 4000 }, { title: 'ডাক্তার দেখানো', kind: 'BILL', category: 'health', dueDay: 15, amount: 1500 }, { title: 'বিদ্যুৎ বিল', kind: 'UTILITY', category: 'utility', dueDay: 10, amount: 1200 }],
    chores: [chore('Call parents in the evening~সন্ধ্যায় বাবা-মাকে ফোন', 'phone'), chore('Refill the medicine box~ওষুধের বাক্স ভরা', 'pill', [5])],
    goals: [{ title: 'বাবা-মায়ের হজ', icon: 'landmark', target: 700000 }, { title: 'চিকিৎসা তহবিল', icon: 'heart-pulse', target: 100000 }],
  },
];

/** [moment, gentle, direct, firm]: two lines per moment, three coach styles = 60 lines. No names, no blame. */
const LINES: [string, string, string, string][] = [
  ['FAMILY_HUB', 'Every taka you write down helps the whole family.~প্রতিটি টাকা লিখে রাখলে পুরো পরিবার উপকৃত হয়।', 'Log today\'s family spending before bed.~ঘুমানোর আগে আজকের সংসারের খরচ লিখুন।', 'Unwritten spending is a leak. Write it now.~না-লেখা খরচ মানে ফুটো। এখনই লিখুন।'],
  ['FAMILY_HUB', 'A calm home starts with a clear budget.~পরিষ্কার বাজেটেই শান্ত সংসার।', 'Check the budget ring once today.~আজ একবার বাজেটের রিং দেখে নিন।', 'Look at the numbers. Decide together.~হিসাব দেখুন। একসাথে সিদ্ধান্ত নিন।'],
  ['FAMILY_TEEN', 'Spending a little and saving a little is a real skill.~একটু খরচ, একটু জমানো — এটা আসল দক্ষতা।', 'Write down what you spent today.~আজ কত খরচ করলে লিখে রাখো।', 'Know where every taka went today.~আজ প্রতিটা টাকা কোথায় গেল জেনে রাখো।'],
  ['FAMILY_TEEN', 'Your saving goal grows one coin at a time.~তোমার জমানোর লক্ষ্য এক টাকা করে বাড়ে।', 'Put ten taka in your goal this week.~এ সপ্তাহে লক্ষ্যে দশ টাকা রাখো।', 'Save first, spend after.~আগে জমাও, পরে খরচ।'],
  ['FAMILY_BUDGET_80', 'Most of the {cat} budget is used. A little care keeps the month calm.~{cat}-এর বাজেটের বেশিরভাগ খরচ হয়েছে। একটু সাবধানে চললে মাসটা শান্ত থাকবে।', '{cat} is at 80%. Plan the rest of the month together.~{cat} ৮০%-এ। বাকি মাস একসাথে পরিকল্পনা করুন।', '{cat} at 80%. Slow down now, not later.~{cat} ৮০%। এখনই কমান, পরে নয়।'],
  ['FAMILY_BUDGET_80', 'Time for a gentle family check-in on {cat}.~{cat} নিয়ে পরিবারের সাথে একটু কথা বলার সময়।', 'Check the {cat} list before the next purchase.~পরের কেনাকাটার আগে {cat}-এর তালিকা দেখুন।', 'Only essentials in {cat} from here.~এখন থেকে {cat}-এ শুধু জরুরি জিনিস।'],
  ['FAMILY_BUDGET_100', 'The {cat} budget is used up. It happens; let\'s plan next month together.~{cat}-এর বাজেট শেষ। এমন হয়; চলুন পরের মাস একসাথে ঠিক করি।', '{cat} budget is used up. Move money from another line or pause.~{cat}-এর বাজেট শেষ। অন্য খাত থেকে সরান বা থামুন।', '{cat} is over. Decide today: cut or move money.~{cat} শেষ। আজই ঠিক করুন: কমাবেন না সরাবেন।'],
  ['FAMILY_BUDGET_100', 'No blame, just a new plan. Talk at the family meeting.~কাউকে দোষ নয়, শুধু নতুন পরিকল্পনা। পারিবারিক বৈঠকে কথা বলুন।', 'Add this to Friday\'s family meeting.~শুক্রবারের পারিবারিক বৈঠকে এটা তুলুন।', 'Fix it this week, together.~এ সপ্তাহেই একসাথে ঠিক করুন।'],
  ['FAMILY_ALLOWANCE', 'Your pocket money of ৳{amount} has arrived. Spend wisely, save a little.~তোমার ৳{amount} হাতখরচ এসেছে। বুঝে খরচ করো, একটু জমাও।', '৳{amount} is in your pocket. Plan the week.~৳{amount} এসেছে। সপ্তাহের পরিকল্পনা করো।', '৳{amount} in. Save some first.~৳{amount} এসেছে। আগে কিছু জমাও।'],
  ['FAMILY_ALLOWANCE', 'A new week, a fresh pocket. You\'ve got this.~নতুন সপ্তাহ, নতুন হাতখরচ। তুমি পারবে।', 'Write each spend this week.~এ সপ্তাহে প্রতিটা খরচ লিখো।', 'Make it last the whole week.~পুরো সপ্তাহ চালাও।'],
  ['FAMILY_BILL', '{title} is due soon. A small reminder so nothing is late.~{title} শিগগির দিতে হবে। দেরি না হয়, তাই মনে করিয়ে দিলাম।', 'Pay {title} in the next three days.~আগামী তিন দিনে {title} পরিশোধ করুন।', '{title}: pay it today and tick it.~{title}: আজই দিন, টিক দিন।'],
  ['FAMILY_BILL', 'Paying on time keeps the home peaceful.~সময়মতো বিল দিলে ঘরে শান্তি থাকে।', 'Mark the bill paid once done.~দেওয়া হলে বিলটা পরিশোধিত চিহ্ন দিন।', 'Late fees are wasted money. Pay now.~দেরির জরিমানা মানে টাকা নষ্ট। এখনই দিন।'],
  ['FAMILY_GOAL', 'Your family reached "{title}". What a team!~আপনার পরিবার "{title}" লক্ষ্যে পৌঁছেছে। দারুণ দল!', '"{title}" is done. Pick the next goal.~"{title}" পূর্ণ। পরের লক্ষ্য ঠিক করুন।', '"{title}" reached. Set the next one now.~"{title}" হয়েছে। এখনই পরেরটা ঠিক করুন।'],
  ['FAMILY_GOAL', 'Every small deposit counted. Alhamdulillah.~প্রতিটি ছোট জমাই কাজে লেগেছে। আলহামদুলিল্লাহ।', 'Thank everyone who added to it.~যারা জমা দিয়েছেন সবাইকে ধন্যবাদ দিন।', 'Proof that saving together works.~একসাথে জমালে হয় — এটাই প্রমাণ।'],
  ['FAMILY_MEETING', 'Five minutes together: this week\'s spending, next week\'s bazar, who needs what.~একসাথে পাঁচ মিনিট: এ সপ্তাহের খরচ, পরের সপ্তাহের বাজার, কার কী দরকার।', 'Hold the 5-minute family meeting today.~আজ ৫ মিনিটের পারিবারিক বৈঠক করুন।', 'Five minutes. Phones down. Plan the week.~পাঁচ মিনিট। ফোন রাখুন। সপ্তাহ ঠিক করুন।'],
  ['FAMILY_MEETING', 'Listen to the children too; they notice a lot.~বাচ্চাদের কথাও শুনুন; ওরা অনেক কিছু খেয়াল করে।', 'Ask each person one thing they need.~প্রত্যেককে একটা দরকারের কথা জিজ্ঞেস করুন।', 'Decide the bazar list before you stand up.~ওঠার আগেই বাজারের তালিকা ঠিক করুন।'],
  ['FAMILY_REQUEST_OK', 'Your request was approved. Use it well.~তোমার অনুরোধ মঞ্জুর হয়েছে। ভালোভাবে কাজে লাগাও।', 'Approved. Write the spend when you use it.~মঞ্জুর। খরচ করলে লিখে রাখো।', 'Approved. Keep the receipt.~মঞ্জুর। রসিদ রেখে দিও।'],
  ['FAMILY_REQUEST_OK', 'The family trusts you with this.~পরিবার এ বিষয়ে তোমাকে ভরসা করে।', 'The money is in. Spend only on what you asked for.~টাকা এসেছে। যা চেয়েছিলে শুধু তাতেই খরচ করো।', 'Do what you said you would.~যা বলেছিলে তাই করো।'],
  ['FAMILY_REQUEST_NO', 'Not this time. You can talk about it at the family meeting.~এবার হলো না। পারিবারিক বৈঠকে কথা বলতে পারো।', 'Not approved now. Try saving for it in your goal.~এখন মঞ্জুর হয়নি। লক্ষ্যে জমিয়ে দেখো।', 'Not now. Save for it yourself.~এখন নয়। নিজে জমিয়ে নাও।'],
  ['FAMILY_REQUEST_NO', 'A "no" today can be a "yes" later with a plan.~আজকের "না" পরিকল্পনা করলে পরে "হ্যাঁ" হতে পারে।', 'Ask again with a clear reason and amount.~পরিষ্কার কারণ ও টাকার অংক দিয়ে আবার চাও।', 'Make a plan, then ask again.~পরিকল্পনা করো, তারপর আবার চাও।'],
];
export const familyCoach = LINES.flatMap(([moment, g, d, f], i) => [['GENTLE', g], ['DIRECT', d], ['FIRM', f]].map(([tone, s]) => ({ id: `fam_coach_${i + 1}_${tone.toLowerCase()}`, moment, tone, body: bi(s), weight: 1, isActive: true })));

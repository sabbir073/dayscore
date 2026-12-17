/** Life OS, social and motivation content packs (Phase 2 PRD Parts 2, 3, 5, 8, 11, 20, 21). */
import { TEMPLATES } from './lifepack-templates';
import { moreQuotes, moreIdentity, moreCoach } from './lifepack-motivation';
import { longArticles } from './articlepack';
import { l } from '../../common';

type P = [string, string];

export const areas = [
  ['FAITH', 'Faith', 'ইবাদত', 'moon'], ['HEALTH', 'Health', 'স্বাস্থ্য', 'heart-pulse'], ['FITNESS', 'Fitness', 'ফিটনেস', 'dumbbell'], ['FOOD', 'Food', 'খাবার', 'utensils'],
  ['MONEY', 'Money', 'টাকা', 'wallet'], ['MIND', 'Mind', 'মন', 'heart'], ['PEOPLE', 'People', 'সম্পর্ক', 'users'], ['WORK', 'Work & Study', 'কাজ-পড়া', 'briefcase'], ['HOME', 'Home & Travel', 'ঘর ও ভ্রমণ', 'home'],
].map(([code, en, bn, icon], i) => ({ code, name: l(en, bn), icon, sortOrder: i }));

/** Phase 1 category -> life area (used by the area backfill and for tasks without an area). */
export const CATEGORY_AREA: Record<string, string> = {
  FAITH: 'FAITH', FITNESS: 'FITNESS', FOOD: 'FOOD', SLEEP: 'HEALTH', PHONE: 'MIND', STUDY: 'WORK', WORK: 'WORK', MIND: 'MIND', FAMILY: 'PEOPLE', FINANCE: 'MONEY', CUSTOM: 'HOME',
};

// ---- Personas (20.3) ------------------------------------------------------------------------------------------------
type Sk = [string, string, string, string, number, string, string]; // time, en, bn, category, weight, icon, area
const sk = (rows: Sk[]) => rows.map(([time, en, bn, category, weight, icon, area]) => ({ time, title: l(en, bn), category, weight, icon, area }));
export const personas = [
  {
    code: 'HOMEMAKER', name: l('Homemaker / mother', 'গৃহিণী / মা'), icon: 'home', summary: l('Family, kitchen and home first.', 'পরিবার, রান্নাঘর আর ঘর আগে।'),
    areas: ['FAITH', 'FOOD', 'HOME', 'PEOPLE', 'HEALTH'],
    skeleton: sk([['07:00', 'Breakfast prep', 'নাশতা তৈরি', 'FOOD', 4, 'utensils', 'FOOD'], ['08:00', 'Kids to school', 'বাচ্চাদের স্কুলে পাঠানো', 'FAMILY', 5, 'school', 'PEOPLE'], ['10:00', 'House block: clean and tidy', 'ঘরের কাজ: গোছানো ও পরিষ্কার', 'CUSTOM', 4, 'home', 'HOME'], ['15:00', 'Rest for 20 minutes', '২০ মিনিট বিশ্রাম', 'MIND', 4, 'bed', 'MIND'], ['17:30', '10-minute home workout', '১০ মিনিট ঘরে ব্যায়াম', 'FITNESS', 6, 'dumbbell', 'FITNESS'], ['20:30', 'Plan tomorrow’s meals', 'কালকের রান্নার পরিকল্পনা', 'FOOD', 3, 'list-checks', 'FOOD']]),
    starter: { programs: ['full-body-7-beginner'], budgetPreset: 'FAMILY', bazar: true, reminders: ['WATER', 'MEDICINE'], people: [{ name: 'Mother', relation: 'PARENT', callEvery: 7 }], readingPlan: 'quran-page-a-day' },
    coachScript: [l('Day 1: Just tick what you already do. That is a full day.', 'দিন ১: যা এমনিতেই করেন শুধু টিক দিন। সেটাই পুরো দিন।'), l('Day 2: Try the bazar list. It learns from you.', 'দিন ২: বাজার লিস্টটা দেখুন। এটা আপনার থেকে শেখে।'), l('Day 3: Ten minutes for yourself today.', 'দিন ৩: আজ নিজের জন্য দশ মিনিট।')],
  },
  {
    code: 'BACHELOR', name: l('Bachelor / mess', 'ব্যাচেলর / মেস'), icon: 'users', summary: l('Cheap, healthy, organised.', 'কম খরচে, স্বাস্থ্যকর, গোছানো।'),
    areas: ['FAITH', 'FOOD', 'MONEY', 'FITNESS', 'WORK'],
    skeleton: sk([['07:30', 'Breakfast, not just tea', 'শুধু চা নয়, নাশতা', 'FOOD', 4, 'utensils', 'FOOD'], ['18:30', '20-minute bodyweight routine', '২০ মিনিট ব্যায়াম', 'FITNESS', 6, 'dumbbell', 'FITNESS'], ['21:00', 'Note today’s spending', 'আজকের খরচ লিখুন', 'FINANCE', 4, 'wallet', 'MONEY'], ['22:00', 'Laundry or cleaning rota', 'কাপড় ধোয়া বা পরিষ্কারের পালা', 'CUSTOM', 3, 'home', 'HOME']]),
    starter: { programs: ['full-body-7-intermediate'], budgetPreset: 'BACHELOR', dailyCap: 300, savings: { title: 'Emergency fund', target: 20000 }, people: [{ name: 'Family', relation: 'FAMILY', callEvery: 7 }] },
    coachScript: [l('Day 1: Set a daily spending cap. Small is fine.', 'দিন ১: দৈনিক খরচের সীমা ঠিক করুন। ছোট হলেও চলবে।'), l('Day 2: Try one home-cooked meal with your messmates.', 'দিন ২: মেসের সবাই মিলে একবেলা রান্না করুন।')],
  },
  {
    code: 'STUDENT', name: l('Student', 'ছাত্র / ছাত্রী'), icon: 'graduation-cap', summary: l('Study blocks, sleep and focus.', 'পড়ার সময়, ঘুম আর মনোযোগ।'),
    areas: ['FAITH', 'WORK', 'MIND', 'FITNESS', 'MONEY'],
    skeleton: sk([['16:00', 'Study block 1 (Pomodoro)', 'পড়া ১ (পোমোডোরো)', 'STUDY', 8, 'graduation-cap', 'WORK'], ['19:30', 'Study block 2', 'পড়া ২', 'STUDY', 8, 'graduation-cap', 'WORK'], ['17:30', '15-minute exercise', '১৫ মিনিট ব্যায়াম', 'FITNESS', 5, 'dumbbell', 'FITNESS'], ['22:00', 'Phone away, screen-time pledge', 'ফোন দূরে, স্ক্রিন-টাইম প্রতিজ্ঞা', 'PHONE', 5, 'phone', 'MIND'], ['23:00', 'Sleep on time', 'সময়মতো ঘুম', 'SLEEP', 6, 'bed', 'HEALTH']]),
    starter: { programs: ['posture-4-weeks'], budgetPreset: 'POCKET', occasion: 'EXAM' },
    coachScript: [l('Day 1: Two study blocks. That is all.', 'দিন ১: দুইবার পড়া। এটুকুই।'), l('Day 2: Sleep is study too. Protect it.', 'দিন ২: ঘুমও পড়ার অংশ। রক্ষা করুন।')],
  },
  {
    code: 'OFFICE', name: l('Office worker', 'চাকুরিজীবী'), icon: 'briefcase', summary: l('Commute, desk, family evening.', 'যাতায়াত, অফিস, পরিবারের সন্ধ্যা।'),
    areas: ['FAITH', 'HEALTH', 'MONEY', 'PEOPLE', 'FITNESS'],
    skeleton: sk([['09:00', 'Plan the top 3 tasks', 'দিনের সেরা ৩টি কাজ ঠিক করুন', 'WORK', 5, 'list-checks', 'WORK'], ['11:00', 'Desk stretch break', 'ডেস্কে স্ট্রেচ বিরতি', 'FITNESS', 3, 'dumbbell', 'FITNESS'], ['13:30', 'Lunch from the plan', 'পরিকল্পনামতো দুপুরের খাবার', 'FOOD', 4, 'utensils', 'FOOD'], ['15:30', 'Desk stretch break', 'ডেস্কে স্ট্রেচ বিরতি', 'FITNESS', 3, 'dumbbell', 'FITNESS'], ['20:00', 'Family time, no phone', 'পরিবারের সাথে সময়, ফোন ছাড়া', 'FAMILY', 6, 'users', 'PEOPLE'], ['23:00', '7 hours of sleep', '৭ ঘণ্টা ঘুম', 'SLEEP', 6, 'bed', 'HEALTH']]),
    starter: { programs: ['posture-4-weeks'], budgetPreset: 'FAMILY', recurring: [{ title: 'Salary', type: 'INCOME', day: 1 }, { title: 'House rent', type: 'EXPENSE', day: 5 }] },
    coachScript: [l('Day 1: Two desk breaks. Your back will thank you.', 'দিন ১: দুটো ডেস্ক বিরতি। পিঠ ধন্যবাদ দেবে।')],
  },
  {
    code: 'SHIFT', name: l('Shift worker / driver', 'শিফট কর্মী / ড্রাইভার'), icon: 'car', summary: l('Anchored to sleep, not the clock.', 'ঘড়ি নয়, ঘুম অনুযায়ী দিন।'),
    areas: ['FAITH', 'HEALTH', 'FOOD', 'FITNESS', 'MONEY'],
    skeleton: sk([['00:00', 'Sleep anchor: same hours every day', 'ঘুমের নোঙর: প্রতিদিন একই সময়', 'SLEEP', 8, 'bed', 'HEALTH'], ['00:00', 'Meal before shift', 'শিফটের আগে খাবার', 'FOOD', 4, 'utensils', 'FOOD'], ['00:00', '6,000 steps', '৬,০০০ কদম', 'FITNESS', 5, 'footprints', 'FITNESS'], ['00:00', 'Water bottle filled', 'পানির বোতল ভরা', 'FOOD', 3, 'droplet', 'HEALTH']]),
    starter: { programs: ['walk-20'], budgetPreset: 'FAMILY' }, coachScript: [l('Day 1: Pick your sleep hours. We plan around them.', 'দিন ১: ঘুমের সময় ঠিক করুন। আমরা তার চারপাশে সাজাব।')],
  },
  {
    code: 'ELDER', name: l('Elderly or patient', 'বয়স্ক / রোগী'), icon: 'heart-pulse', summary: l('Medicine first, gentle days.', 'ওষুধ আগে, আরামের দিন।'),
    areas: ['FAITH', 'HEALTH', 'PEOPLE', 'MIND'],
    skeleton: sk([['08:00', 'Morning medicine', 'সকালের ওষুধ', 'CUSTOM', 8, 'heart-pulse', 'HEALTH'], ['09:00', 'Gentle 10-minute walk', 'আস্তে ১০ মিনিট হাঁটা', 'FITNESS', 5, 'footprints', 'FITNESS'], ['14:00', 'Afternoon medicine', 'দুপুরের ওষুধ', 'CUSTOM', 8, 'heart-pulse', 'HEALTH'], ['17:00', 'Call or visit someone', 'কাউকে ফোন বা দেখা করা', 'FAMILY', 5, 'phone', 'PEOPLE'], ['21:00', 'Night medicine', 'রাতের ওষুধ', 'CUSTOM', 8, 'heart-pulse', 'HEALTH']]),
    starter: { programs: ['posture-4-weeks'], largeText: true, healthProfile: true, reminders: ['MEDICINE', 'WATER'] }, coachScript: [l('Day 1: Medicines on time. That is a good day.', 'দিন ১: সময়মতো ওষুধ। সেটাই ভালো দিন।')],
  },
  {
    code: 'FREELANCER', name: l('Freelancer / entrepreneur', 'ফ্রিল্যান্সার / উদ্যোক্তা'), icon: 'laptop', summary: l('Deep work and an uneven income.', 'গভীর মনোযোগের কাজ আর অনিয়মিত আয়।'),
    areas: ['FAITH', 'WORK', 'MONEY', 'FITNESS', 'MIND'],
    skeleton: sk([['10:00', 'Deep work block, 90 minutes', 'গভীর কাজ, ৯০ মিনিট', 'WORK', 8, 'laptop', 'WORK'], ['15:00', 'Client follow-ups', 'ক্লায়েন্ট ফলো-আপ', 'WORK', 5, 'mail', 'WORK'], ['18:00', '20-minute workout', '২০ মিনিট ব্যায়াম', 'FITNESS', 6, 'dumbbell', 'FITNESS'], ['21:00', 'Log income and spending', 'আয়-খরচ লিখুন', 'FINANCE', 4, 'wallet', 'MONEY']]),
    starter: { programs: ['full-body-7-intermediate'], budgetPreset: 'IRREGULAR', savings: { title: 'Buffer months', target: 60000 } }, coachScript: [l('Day 1: One deep work block, phone in another room.', 'দিন ১: একটি গভীর কাজের সময়, ফোন অন্য ঘরে।')],
  },
].map((p, i) => ({ ...p, sortOrder: i }));

// ---- List templates: packing, chores (20.5, 20.7) -----------------------------------------------------------------------
const items = (rows: P[]) => rows.map(([en, bn]) => ({ title: l(en, bn) }));
export const listTemplates = [
  { id: 'pack-family', kind: 'PACKING', title: l('Family visit', 'পরিবারের কাছে বেড়ানো'), items: items([['Clothes for each day', 'প্রতিদিনের কাপড়'], ['Medicines for all days', 'সব দিনের ওষুধ'], ['Phone charger', 'ফোনের চার্জার'], ['Gifts', 'উপহার'], ['Prayer mat', 'জায়নামাজ'], ['Toothbrush and paste', 'টুথব্রাশ ও পেস্ট'], ['NID / ID card', 'জাতীয় পরিচয়পত্র']]) },
  { id: 'pack-umrah', kind: 'PACKING', title: l('Umrah / Hajj', 'উমরাহ / হজ'), items: items([['Passport and visa', 'পাসপোর্ট ও ভিসা'], ['Ihram (two sets)', 'ইহরামের কাপড় (দুই সেট)'], ['Comfortable sandals', 'আরামদায়ক স্যান্ডেল'], ['Unscented soap', 'সুগন্ধিহীন সাবান'], ['Small dua book', 'ছোট দোয়ার বই'], ['Medicines and prescriptions', 'ওষুধ ও প্রেসক্রিপশন'], ['Water bottle', 'পানির বোতল'], ['Waist pouch for money', 'টাকার জন্য কোমরের থলে']]) },
  { id: 'pack-work', kind: 'PACKING', title: l('Work trip', 'অফিসের ভ্রমণ'), items: items([['Laptop and charger', 'ল্যাপটপ ও চার্জার'], ['Formal clothes', 'অফিসের পোশাক'], ['Documents', 'কাগজপত্র'], ['Medicines', 'ওষুধ']]) },
  { id: 'pack-holiday', kind: 'PACKING', title: l('Holiday', 'ছুটির ভ্রমণ'), items: items([['Sunscreen', 'সানস্ক্রিন'], ['Hat or umbrella', 'টুপি বা ছাতা'], ['Comfortable shoes', 'আরামদায়ক জুতা'], ['Power bank', 'পাওয়ার ব্যাংক'], ['First-aid kit', 'প্রাথমিক চিকিৎসার বাক্স']]) },
  { id: 'pack-hospital', kind: 'PACKING', title: l('Hospital stay', 'হাসপাতালে থাকা'), items: items([['Previous reports', 'আগের রিপোর্ট'], ['Medicines list', 'ওষুধের তালিকা'], ['Loose clothes', 'ঢিলা কাপড়'], ['Phone charger', 'ফোনের চার্জার'], ['Water bottle', 'পানির বোতল']]) },
  { id: 'pack-baby', kind: 'PACKING', title: l('Travel with a baby', 'শিশুকে নিয়ে ভ্রমণ'), items: items([['Diapers', 'ডায়াপার'], ['Baby food and bottle', 'শিশুর খাবার ও বোতল'], ['Spare clothes', 'বাড়তি কাপড়'], ['Wet wipes', 'ভেজা টিস্যু'], ['Small blanket', 'ছোট কম্বল']]) },
  ...([['chore-clean', 'Clean the house', 'ঘর পরিষ্কার', ['SA', 'TU', 'TH']], ['chore-laundry', 'Laundry', 'কাপড় ধোয়া', ['SU', 'WE']], ['chore-bathroom', 'Clean the bathroom', 'বাথরুম পরিষ্কার', ['FR']], ['chore-fridge', 'Clean the fridge', 'ফ্রিজ পরিষ্কার', ['FR']], ['chore-filter', 'Change the water filter', 'পানির ফিল্টার বদল', []], ['chore-gas-bill', 'Gas bill', 'গ্যাস বিল', []], ['chore-electric-bill', 'Electricity bill', 'বিদ্যুৎ বিল', []], ['chore-plants', 'Water the plants', 'গাছে পানি দেওয়া', ['SA', 'MO', 'WE']], ['chore-bedsheets', 'Change bedsheets', 'বিছানার চাদর বদল', ['FR']], ['chore-kitchen', 'Deep-clean the kitchen', 'রান্নাঘর ভালো করে পরিষ্কার', ['SA']]] as [string, string, string, string[]][])
    .map(([id, en, bn, days]) => ({ id, kind: 'CHORE', title: l(en, bn), items: [{ title: l(en, bn), days }] })),
].map((x, i) => ({ ...x, sortOrder: i }));

// ---- Bazar staples (20.5): unit, monthly amount per person, run, typical Dhaka price per unit (taka) -------------------------
const ST: [string, string, string, string, number, string, number, string][] = [
  ['rice', 'Rice', 'চাল', 'kg', 11, 'MONTHLY', 65, 'DRY'], ['atta', 'Flour (atta)', 'আটা', 'kg', 2, 'MONTHLY', 60, 'DRY'], ['masoor', 'Red lentils', 'মসুর ডাল', 'kg', 1, 'MONTHLY', 110, 'DRY'],
  ['mung', 'Mung dal', 'মুগ ডাল', 'kg', 0.5, 'MONTHLY', 150, 'DRY'], ['oil-soy', 'Soybean oil', 'সয়াবিন তেল', 'litre', 1, 'MONTHLY', 175, 'DRY'], ['oil-mustard', 'Mustard oil', 'সরিষার তেল', 'litre', 0.25, 'MONTHLY', 260, 'DRY'],
  ['onion', 'Onion', 'পেঁয়াজ', 'kg', 1.5, 'MONTHLY', 80, 'DRY'], ['garlic', 'Garlic', 'রসুন', 'kg', 0.25, 'MONTHLY', 200, 'DRY'], ['ginger', 'Ginger', 'আদা', 'kg', 0.2, 'MONTHLY', 220, 'DRY'],
  ['potato', 'Potato', 'আলু', 'kg', 3, 'MONTHLY', 45, 'DRY'], ['sugar', 'Sugar', 'চিনি', 'kg', 0.5, 'MONTHLY', 130, 'DRY'], ['salt', 'Salt', 'লবণ', 'kg', 0.25, 'MONTHLY', 40, 'DRY'],
  ['tea', 'Tea leaves', 'চা পাতা', 'g', 100, 'MONTHLY', 1, 'DRY'], ['turmeric', 'Turmeric powder', 'হলুদ গুঁড়া', 'g', 50, 'MONTHLY', 1, 'DRY'], ['chilli-powder', 'Chilli powder', 'মরিচ গুঁড়া', 'g', 50, 'MONTHLY', 1, 'DRY'],
  ['cumin', 'Cumin', 'জিরা', 'g', 25, 'MONTHLY', 1, 'DRY'], ['coriander', 'Coriander powder', 'ধনিয়া গুঁড়া', 'g', 25, 'MONTHLY', 1, 'DRY'], ['spice-mix', 'Garam masala', 'গরম মসলা', 'g', 20, 'MONTHLY', 3, 'DRY'],
  ['chira', 'Flattened rice', 'চিড়া', 'kg', 0.25, 'MONTHLY', 90, 'DRY'], ['muri', 'Puffed rice', 'মুড়ি', 'kg', 0.25, 'MONTHLY', 100, 'DRY'], ['suji', 'Semolina', 'সুজি', 'kg', 0.25, 'MONTHLY', 80, 'DRY'],
  ['milk-powder', 'Milk powder', 'গুঁড়া দুধ', 'g', 100, 'MONTHLY', 1, 'DRY'], ['biscuit', 'Biscuits', 'বিস্কুট', 'packet', 2, 'MONTHLY', 40, 'DRY'], ['chola', 'Chickpeas', 'ছোলা', 'kg', 0.25, 'MONTHLY', 110, 'DRY'],
  ['soap-bath', 'Bath soap', 'গোসলের সাবান', 'piece', 1, 'MONTHLY', 60, 'HOUSEHOLD'], ['soap-laundry', 'Laundry powder', 'কাপড় ধোয়ার পাউডার', 'kg', 0.25, 'MONTHLY', 180, 'HOUSEHOLD'], ['dish-soap', 'Dishwashing bar', 'থালা-বাসনের সাবান', 'piece', 0.5, 'MONTHLY', 30, 'HOUSEHOLD'],
  ['toothpaste', 'Toothpaste', 'টুথপেস্ট', 'tube', 0.25, 'MONTHLY', 140, 'HOUSEHOLD'], ['shampoo', 'Shampoo', 'শ্যাম্পু', 'bottle', 0.2, 'MONTHLY', 300, 'HOUSEHOLD'], ['tissue', 'Tissue', 'টিস্যু', 'roll', 2, 'MONTHLY', 30, 'HOUSEHOLD'],
  ['eggs', 'Eggs', 'ডিম', 'dozen', 1, 'WEEKLY', 150, 'FRESH'], ['fish', 'Fish', 'মাছ', 'kg', 0.4, 'WEEKLY', 350, 'FRESH'], ['chicken', 'Chicken', 'মুরগি', 'kg', 0.3, 'WEEKLY', 200, 'FRESH'],
  ['vegetables', 'Vegetables', 'শাকসবজি', 'kg', 1.5, 'WEEKLY', 60, 'FRESH'], ['leafy', 'Leafy greens', 'শাক', 'bundle', 2, 'WEEKLY', 20, 'FRESH'], ['fruit', 'Seasonal fruit', 'মৌসুমি ফল', 'kg', 0.5, 'WEEKLY', 120, 'FRESH'],
  ['milk', 'Fresh milk', 'তরল দুধ', 'litre', 1, 'WEEKLY', 100, 'FRESH'], ['green-chilli', 'Green chilli', 'কাঁচা মরিচ', 'g', 100, 'WEEKLY', 0.2, 'FRESH'], ['lemon', 'Lemon', 'লেবু', 'piece', 2, 'WEEKLY', 8, 'FRESH'],
  ['tomato', 'Tomato', 'টমেটো', 'kg', 0.3, 'WEEKLY', 80, 'FRESH'], ['bread', 'Bread', 'পাউরুটি', 'packet', 0.5, 'WEEKLY', 60, 'FRESH'], ['banana', 'Banana', 'কলা', 'dozen', 0.25, 'WEEKLY', 120, 'FRESH'],
];
export const bazarStaples = ST.map(([id, en, bn, unit, perPerson, run, pricePerUnit, group], i) => ({ id, name: l(en, bn), unit, perPerson, run, pricePerUnit, group, sortOrder: i }));

// ---- Circle plan templates (2.5, 17.2 M11) -----------------------------------------------------------------------------
type B = [number, string, string, string, string, number, string?];
const blocks = (rows: B[]) => rows.map(([startMin, type, en, bn, icon, weight, routineId]) => ({ startMin, type, title: l(en, bn), icon, weight, routineId: routineId ?? null }));
export const circleTemplates = [
  { id: 'ct-fitness', purpose: 'FITNESS', emoji: '💪', title: l('21-day fitness start', '২১ দিনের ফিটনেস শুরু'), summary: l('Walk, a short workout and water, every day, together.', 'প্রতিদিন একসাথে হাঁটা, ছোট ব্যায়াম আর পানি।'), target: { kind: 'AVG_SCORE', value: 70, days: 21 },
    blocks: blocks([[360, 'WAKE', 'Wake up on time', 'সময়মতো ঘুম থেকে ওঠা', 'sunrise', 5], [390, 'EXERCISE', '7-minute workout', '৭ মিনিটের ব্যায়াম', 'dumbbell', 8, 'full-body-7-beginner'], [1080, 'STEPS', '6,000 steps', '৬,০০০ কদম', 'footprints', 6], [600, 'WATER', '8 glasses of water', '৮ গ্লাস পানি', 'droplet', 4], [1380, 'SLEEP', 'Sleep on time', 'সময়মতো ঘুম', 'bed', 5]]) },
  { id: 'ct-ramadan', purpose: 'RAMADAN', emoji: '🌙', title: l('Ramadan together, 30 days', 'একসাথে রমজান, ৩০ দিন'), summary: l('Suhoor, prayers, Quran and a light walk after iftar.', 'সেহরি, নামাজ, কুরআন আর ইফতারের পর হালকা হাঁটা।'), target: { kind: 'FULL_DAYS', value: 20, days: 30 },
    blocks: blocks([[270, 'MEAL', 'Suhoor', 'সেহরি', 'utensils', 6], [300, 'PRAYER', 'Fajr', 'ফজর', 'moon', 10], [330, 'CUSTOM', 'Quran, one page', 'কুরআন, এক পৃষ্ঠা', 'book-open', 6], [1140, 'EXERCISE', 'Light walk after iftar', 'ইফতারের পর হালকা হাঁটা', 'footprints', 5, 'ramadan-light'], [1230, 'PRAYER', 'Taraweeh', 'তারাবিহ', 'moon', 8]]) },
  { id: 'ct-exam', purpose: 'EXAM', emoji: '📚', title: l('Exam month', 'পরীক্ষার মাস'), summary: l('Two study blocks, sleep and a phone pledge.', 'দুইবার পড়া, ঘুম আর ফোন প্রতিজ্ঞা।'), target: { kind: 'AVG_SCORE', value: 75, days: 30 },
    blocks: blocks([[960, 'STUDY', 'Study block 1', 'পড়া ১', 'graduation-cap', 8], [1170, 'STUDY', 'Study block 2', 'পড়া ২', 'graduation-cap', 8], [1320, 'CUSTOM', 'Phone away before bed', 'ঘুমের আগে ফোন দূরে', 'phone', 5], [1380, 'SLEEP', 'Sleep on time', 'সময়মতো ঘুম', 'bed', 6]]) },
  { id: 'ct-prayer', purpose: 'PRAYER', emoji: '🕌', title: l('Prayer consistency', 'নিয়মিত নামাজ'), summary: l('Five prayers on time and morning adhkar.', 'সময়মতো পাঁচ ওয়াক্ত নামাজ আর সকালের জিকির।'), target: { kind: 'FULL_DAYS', value: 21, days: 30 },
    blocks: blocks([[300, 'PRAYER', 'Fajr', 'ফজর', 'moon', 10], [320, 'CUSTOM', 'Morning adhkar', 'সকালের জিকির', 'sparkles', 5, 'morning-adhkar'], [795, 'PRAYER', 'Dhuhr', 'যোহর', 'moon', 10], [960, 'PRAYER', 'Asr', 'আসর', 'moon', 10], [1040, 'PRAYER', 'Maghrib', 'মাগরিব', 'moon', 10], [1140, 'PRAYER', 'Isha', 'এশা', 'moon', 10]]) },
  { id: 'ct-family', purpose: 'FAMILY', emoji: '🏡', title: l('Family routine', 'পারিবারিক রুটিন'), summary: l('Meals together, a walk and screen-free evenings.', 'একসাথে খাওয়া, হাঁটা আর স্ক্রিন-ছাড়া সন্ধ্যা।'), target: { kind: 'AVG_SCORE', value: 65, days: 30 },
    blocks: blocks([[480, 'MEAL', 'Breakfast together', 'একসাথে নাশতা', 'utensils', 4], [1050, 'EXERCISE', 'Family walk', 'পরিবারের সাথে হাঁটা', 'footprints', 5, 'walk-20'], [1230, 'CUSTOM', 'Screen-free hour', 'স্ক্রিন ছাড়া এক ঘণ্টা', 'users', 6]]) },
  { id: 'ct-parent', purpose: 'CUSTOM', emoji: '👶', title: l('New parent routine', 'নতুন বাবা-মায়ের রুটিন'), summary: l('Rest, water and small wins.', 'বিশ্রাম, পানি আর ছোট ছোট জয়।'), target: { kind: 'AVG_SCORE', value: 60, days: 30 },
    blocks: blocks([[600, 'WATER', '8 glasses of water', '৮ গ্লাস পানি', 'droplet', 4], [840, 'CUSTOM', 'Nap when the baby naps', 'বাচ্চা ঘুমালে নিজেও ঘুমান', 'bed', 5], [1020, 'EXERCISE', '10-minute stretch', '১০ মিনিট স্ট্রেচ', 'dumbbell', 4, 'morning-mobility']]) },
  { id: 'ct-savings', purpose: 'MONEY', emoji: '💰', title: l('Save 3,000 in 30 days', '৩০ দিনে ৩,০০০ টাকা জমাও'), summary: l('Members see ticks only, never amounts.', 'সদস্যরা শুধু টিক দেখবেন, টাকার অঙ্ক নয়।'), target: { kind: 'FULL_DAYS', value: 25, days: 30 },
    blocks: blocks([[1260, 'CUSTOM', 'Note today’s spending', 'আজকের খরচ লিখুন', 'wallet', 4], [1265, 'CUSTOM', 'Put 100 taka aside', '১০০ টাকা আলাদা রাখুন', 'piggy-bank', 5]]) },
].map((x, i) => ({ ...x, sortOrder: i }));

// ---- Routine templates (Part 8, 17.2 M17) ----------------------------------------------------------------------------------
type RI = [string, string, string, string, number, string];
const ri = (rows: RI[]) => rows.map(([time, en, bn, category, weight, icon]) => ({ time, title: l(en, bn), category, weight, icon }));
export const routineTemplates = [
  ['rt-morning-calm', 'MORNING', null, 'Calm morning', 'শান্ত সকাল', [['06:00', 'Glass of water', 'এক গ্লাস পানি', 'FOOD', 3, 'droplet'], ['06:10', 'Morning mobility', 'সকালের সচলতা', 'FITNESS', 4, 'dumbbell'], ['06:20', 'Write one intention', 'একটি সংকল্প লিখুন', 'MIND', 3, 'pencil'], ['07:30', 'Breakfast', 'নাশতা', 'FOOD', 4, 'utensils']]],
  ['rt-morning-active', 'MORNING', null, 'Active morning', 'সক্রিয় সকাল', [['05:45', 'Wake up', 'ঘুম থেকে ওঠা', 'SLEEP', 4, 'sunrise'], ['06:00', '20-minute walk', '২০ মিনিট হাঁটা', 'FITNESS', 6, 'footprints'], ['06:30', '7-minute workout', '৭ মিনিটের ব্যায়াম', 'FITNESS', 6, 'dumbbell'], ['07:15', 'Protein breakfast', 'প্রোটিনসহ নাশতা', 'FOOD', 4, 'utensils']]],
  ['rt-evening-wind', 'EVENING', null, 'Evening wind-down', 'সন্ধ্যার প্রশান্তি', [['21:00', 'Plan tomorrow', 'কালকের পরিকল্পনা', 'WORK', 4, 'list-checks'], ['21:30', 'Gratitude line', 'কৃতজ্ঞতার এক লাইন', 'MIND', 3, 'heart'], ['22:15', 'Phone away', 'ফোন দূরে', 'PHONE', 5, 'phone'], ['22:30', 'Sleep wind-down breathing', 'ঘুমের আগে শ্বাসের ব্যায়াম', 'SLEEP', 4, 'bed']]],
  ['rt-workday', 'WORKDAY', 'OFFICE', 'Office workday', 'অফিসের দিন', [['08:30', 'Commute: podcast or Quran audio', 'যাতায়াতে পডকাস্ট বা কুরআন শোনা', 'MIND', 3, 'bus'], ['09:00', 'Top 3 tasks', 'সেরা ৩টি কাজ', 'WORK', 5, 'list-checks'], ['11:00', 'Desk break', 'ডেস্ক বিরতি', 'FITNESS', 3, 'dumbbell'], ['13:30', 'Lunch', 'দুপুরের খাবার', 'FOOD', 4, 'utensils'], ['15:30', 'Desk break', 'ডেস্ক বিরতি', 'FITNESS', 3, 'dumbbell'], ['18:30', 'Review the day', 'দিনটা মিলিয়ে দেখা', 'WORK', 3, 'check']]],
  ['rt-weekend', 'WEEKEND', null, 'Easy weekend', 'আরামের ছুটির দিন', [['08:00', 'Slow breakfast with family', 'পরিবারের সাথে ধীরে নাশতা', 'FAMILY', 4, 'utensils'], ['10:00', 'House reset', 'ঘর গোছানো', 'CUSTOM', 4, 'home'], ['17:00', 'Visit or call someone', 'কাউকে দেখতে যাওয়া বা ফোন', 'FAMILY', 5, 'phone'], ['20:00', 'Weekly review', 'সাপ্তাহিক রিভিউ', 'MIND', 4, 'calendar']]],
  ['rt-ramadan', 'RAMADAN', null, 'Ramadan day', 'রমজানের দিন', [['04:00', 'Suhoor', 'সেহরি', 'FOOD', 6, 'utensils'], ['05:00', 'Fajr and Quran', 'ফজর ও কুরআন', 'FAITH', 8, 'moon'], ['13:30', 'Short rest', 'অল্প বিশ্রাম', 'SLEEP', 3, 'bed'], ['17:45', 'Iftar with water and dates', 'পানি ও খেজুর দিয়ে ইফতার', 'FOOD', 5, 'droplet'], ['19:30', 'Light walk', 'হালকা হাঁটা', 'FITNESS', 4, 'footprints'], ['20:30', 'Taraweeh', 'তারাবিহ', 'FAITH', 8, 'moon']]],
  ['rt-exam', 'EXAM', 'STUDENT', 'Exam day plan', 'পরীক্ষার দিনের পরিকল্পনা', [['06:30', 'Revise key notes', 'মূল নোট রিভিশন', 'STUDY', 6, 'book'], ['09:00', 'Pomodoro × 4', 'পোমোডোরো × ৪', 'STUDY', 8, 'graduation-cap'], ['13:00', 'Lunch and a 20-minute nap', 'দুপুরের খাবার ও ২০ মিনিট ঘুম', 'SLEEP', 4, 'bed'], ['16:00', 'Practice questions', 'প্রশ্ন অনুশীলন', 'STUDY', 8, 'pencil'], ['22:30', 'Sleep on time', 'সময়মতো ঘুম', 'SLEEP', 6, 'bed']]],
  ['rt-homemaker', 'DAY', 'HOMEMAKER', 'Home day', 'ঘরের দিন', [['06:30', 'Breakfast prep', 'নাশতা তৈরি', 'FOOD', 4, 'utensils'], ['10:00', 'House block', 'ঘরের কাজ', 'CUSTOM', 4, 'home'], ['12:00', 'Lunch cooking', 'দুপুরের রান্না', 'FOOD', 4, 'utensils'], ['15:00', 'Rest', 'বিশ্রাম', 'MIND', 4, 'bed'], ['17:30', 'Home workout', 'ঘরে ব্যায়াম', 'FITNESS', 5, 'dumbbell'], ['21:00', 'Tomorrow’s menu', 'কালকের মেনু', 'FOOD', 3, 'list-checks']]],
  ['rt-shift-night', 'DAY', 'SHIFT', 'Night shift day', 'রাতের শিফটের দিন', [['09:00', 'Sleep block, room dark', 'অন্ধকার ঘরে ঘুম', 'SLEEP', 8, 'bed'], ['16:00', 'Main meal', 'প্রধান খাবার', 'FOOD', 4, 'utensils'], ['17:00', 'Walk in daylight', 'দিনের আলোয় হাঁটা', 'FITNESS', 5, 'footprints'], ['21:30', 'Pack water and snacks', 'পানি ও নাশতা গুছিয়ে নিন', 'FOOD', 3, 'droplet']]],
  ['rt-freelance', 'WORKDAY', 'FREELANCER', 'Freelance day', 'ফ্রিল্যান্সের দিন', [['09:30', 'Plan and inbox, 30 minutes', 'পরিকল্পনা ও ইনবক্স, ৩০ মিনিট', 'WORK', 4, 'mail'], ['10:00', 'Deep work, 90 minutes', 'গভীর কাজ, ৯০ মিনিট', 'WORK', 8, 'laptop'], ['14:00', 'Deep work, 90 minutes', 'গভীর কাজ, ৯০ মিনিট', 'WORK', 8, 'laptop'], ['18:00', 'Workout', 'ব্যায়াম', 'FITNESS', 6, 'dumbbell'], ['21:00', 'Log income', 'আয় লিখুন', 'FINANCE', 3, 'wallet']]],
  ['rt-elder', 'DAY', 'ELDER', 'Gentle day', 'আরামের দিন', [['08:00', 'Medicine', 'ওষুধ', 'CUSTOM', 8, 'heart-pulse'], ['09:00', 'Short walk', 'অল্প হাঁটা', 'FITNESS', 5, 'footprints'], ['11:00', 'Water', 'পানি', 'FOOD', 3, 'droplet'], ['17:00', 'Call a grandchild', 'নাতি-নাতনিকে ফোন', 'FAMILY', 5, 'phone'], ['21:00', 'Medicine', 'ওষুধ', 'CUSTOM', 8, 'heart-pulse']]],
  ['rt-new-parent', 'DAY', null, 'New parent day', 'নতুন বাবা-মায়ের দিন', [['09:00', 'Eat something warm', 'গরম কিছু খান', 'FOOD', 4, 'utensils'], ['11:00', 'Water', 'পানি', 'FOOD', 3, 'droplet'], ['14:00', 'Nap with the baby', 'বাচ্চার সাথে ঘুম', 'SLEEP', 5, 'bed'], ['19:00', 'Ask for help with one thing', 'একটি কাজে সাহায্য চান', 'FAMILY', 4, 'users']]],
  ...TEMPLATES.trim().split('\n').map((line) => {
    const [id, scope, persona, en, bn, items] = line.split('|');
    return [id, scope, persona === 'null' ? null : persona, en, bn, items.split(';').map((it) => { const [time, ien, ibn, cat, w, icon] = it.split('^'); return [time, ien, ibn, ({ HEALTH: 'CUSTOM', MONEY: 'FINANCE', HOME: 'CUSTOM', PEOPLE: 'FAMILY' } as Record<string, string>)[cat] ?? cat, +w, icon]; })];
  }),
].map(([id, scope, persona, en, bn, rows], i) => ({ id: id as string, scope: scope as string, persona: persona as string | null, name: l(en as string, bn as string), items: ri(rows as RI[]), isActive: true, sortOrder: i }));

/** Routine style quiz (Part 8: not MBTI, not stored as a trait). Each answer nudges a template score. */
export const routineQuiz = [
  { q: l('When do you feel most awake?', 'কখন সবচেয়ে সতেজ লাগে?'), a: [[l('Early morning', 'ভোরে'), 'rt-morning-active'], [l('Mid-morning', 'সকালের মাঝামাঝি'), 'rt-morning-calm'], [l('Night', 'রাতে'), 'rt-shift-night']] },
  { q: l('How does your day usually start?', 'দিন সাধারণত কীভাবে শুরু হয়?'), a: [[l('With family chores', 'সংসারের কাজ দিয়ে'), 'rt-homemaker'], [l('Rushing to work or class', 'অফিস বা ক্লাসে দৌড়ে'), 'rt-workday'], [l('Slowly, I set my own hours', 'ধীরে, নিজের সময়ে'), 'rt-freelance']] },
  { q: l('Do you like doing things alone or with others?', 'একা নাকি অন্যদের সাথে কাজ করতে ভালো লাগে?'), a: [[l('Alone', 'একা'), 'rt-morning-calm'], [l('With others', 'অন্যদের সাথে'), 'rt-weekend']] },
  { q: l('How much structure do you like?', 'কতটা নিয়ম মেনে চলতে ভালো লাগে?'), a: [[l('A clear plan by the hour', 'ঘণ্টা ধরে পরিষ্কার পরিকল্পনা'), 'rt-exam'], [l('A loose list', 'হালকা একটা তালিকা'), 'rt-morning-calm']] },
  { q: l('What drains you most?', 'সবচেয়ে বেশি ক্লান্ত করে কী?'), a: [[l('Long sitting', 'লম্বা সময় বসে থাকা'), 'rt-workday'], [l('Not enough sleep', 'কম ঘুম'), 'rt-evening-wind'], [l('Caring for others all day', 'সারাদিন অন্যের যত্ন'), 'rt-new-parent']] },
  { q: l('How active are you now?', 'এখন কতটা সক্রিয়?'), a: [[l('Hardly', 'খুব কম'), 'rt-morning-calm'], [l('Some walking', 'কিছুটা হাঁটি'), 'rt-elder'], [l('I exercise', 'ব্যায়াম করি'), 'rt-morning-active']] },
  { q: l('When do you want quiet time?', 'নীরব সময় কখন চান?'), a: [[l('Morning', 'সকালে'), 'rt-morning-calm'], [l('Night', 'রাতে'), 'rt-evening-wind']] },
  { q: l('Is a festival or exam coming?', 'কোনো উৎসব বা পরীক্ষা আসছে?'), a: [[l('Ramadan', 'রমজান'), 'rt-ramadan'], [l('Exams', 'পরীক্ষা'), 'rt-exam'], [l('Neither', 'কোনোটিই না'), 'rt-weekend']] },
  { q: l('Your energy after lunch?', 'দুপুরের পর শক্তি কেমন?'), a: [[l('Low, I need a nap', 'কম, ঘুম লাগে'), 'rt-homemaker'], [l('Fine', 'ঠিক আছে'), 'rt-freelance']] },
  { q: l('What would make today a good day?', 'কী হলে আজকের দিন ভালো হবে?'), a: [[l('Moving my body', 'শরীর নাড়ানো'), 'rt-morning-active'], [l('Getting work done', 'কাজ শেষ করা'), 'rt-workday'], [l('Feeling calm', 'শান্ত থাকা'), 'rt-evening-wind']] },
];

// ---- Badges (Part 3.3, 17.2 M12): code, en, bn, icon, tier, kind, criteria ----------------------------------------------------
export const badges = ([
  ['BOARD_FIRST', 'Started', 'শুরু', 'flag', 'BRONZE', 'BOARD', { firstBoard: true }], ['BOARD_TOP10_WEEK', 'Regular', 'নিয়মিত', 'medal', 'SILVER', 'BOARD', { weeklyTopPercent: 10 }],
  ['BOARD_TOP1_MONTH', 'Steadfast', 'অবিচল', 'crown', 'GOLD', 'BOARD', { monthlyTopPercent: 1 }], ['CIRCLE_JOIN', 'Together', 'একসাথে', 'users', 'BRONZE', 'CIRCLE', { circles: 1 }],
  ['CIRCLE_LEAD', 'Leader', 'নেতা', 'flag', 'SILVER', 'CIRCLE', { leads: 1 }], ['CIRCLE_FULL_DAY', 'Full circle', 'পূর্ণ সার্কেল', 'circle-check', 'SILVER', 'CIRCLE', { fullCircleDay: true }],
  ['CIRCLE_7', 'Circle week', 'সার্কেলের সপ্তাহ', 'calendar-check', 'GOLD', 'CIRCLE', { circleStreak: 7 }], ['FRIEND_1', 'First friend', 'প্রথম বন্ধু', 'user-plus', 'BRONZE', 'SOCIAL', { friends: 1 }],
  ['INVITE_1', 'Inviter', 'আমন্ত্রক', 'send', 'BRONZE', 'SOCIAL', { invited: 1 }], ['REFERRAL_1', 'Brought a friend', 'বন্ধু এনেছেন', 'gift', 'SILVER', 'SOCIAL', { referralsQualified: 1 }],
  ['SESSION_1', 'First session', 'প্রথম সেশন', 'play', 'BRONZE', 'GUIDED', { sessions: 1 }], ['SESSION_10', '10 sessions', '১০টি সেশন', 'dumbbell', 'SILVER', 'GUIDED', { sessions: 10 }],
  ['SESSION_50', '50 sessions', '৫০টি সেশন', 'trophy', 'GOLD', 'GUIDED', { sessions: 50 }], ['PROGRAM_DONE', 'Program finished', 'প্রোগ্রাম শেষ', 'award', 'GOLD', 'PROGRAM', { programsDone: 1 }],
  ['PRAYER_LEARNED', 'Learned the prayers', 'নামাজ শিখেছেন', 'moon', 'GOLD', 'FAITH', { learnRoutines: 5 }], ['WUDU_LEARNED', 'Learned wudu', 'অজু শিখেছেন', 'droplet', 'BRONZE', 'FAITH', { routine: 'wudu-learn' }],
  ['DHIKR_100', '100 dhikr', '১০০ জিকির', 'sparkles', 'BRONZE', 'FAITH', { dhikr: 100 }], ['QURAN_PLAN_7', 'A week of reading', 'এক সপ্তাহ পাঠ', 'book-open', 'SILVER', 'FAITH', { readingDays: 7 }],
  ['STEPS_10K', '10,000 steps', '১০,০০০ কদম', 'footprints', 'SILVER', 'FITNESS', { stepsDay: 10000 }], ['RUN_5K', 'First 5K', 'প্রথম ৫কে', 'route', 'GOLD', 'FITNESS', { runKm: 5 }],
  ['GYM_PR', 'Personal record', 'ব্যক্তিগত রেকর্ড', 'dumbbell', 'SILVER', 'FITNESS', { gymPr: true }], ['FOOD_LOG_7', 'Food log week', 'খাবারের নোটের সপ্তাহ', 'utensils', 'SILVER', 'FOOD', { foodLogDays: 7 }],
  ['NO_SPEND_DAY', 'No-spend day', 'খরচহীন দিন', 'piggy-bank', 'BRONZE', 'MONEY', { noSpend: 1 }], ['UNDER_BUDGET_WEEK', 'Under budget', 'বাজেটের মধ্যে', 'wallet', 'SILVER', 'MONEY', { underBudgetWeek: true }],
  ['DEBT_CLEARED', 'Debt cleared', 'দেনা শোধ', 'circle-check', 'GOLD', 'MONEY', { debtClosed: 1 }], ['SAVINGS_GOAL', 'Goal reached', 'লক্ষ্য পূরণ', 'target', 'GOLD', 'MONEY', { savingsGoal: 1 }],
  ['CONSISTENCY_21', '21 good days', '২১টি ভালো দিন', 'calendar', 'SILVER', 'CONSISTENCY', { goodDays: 21 }], ['CONSISTENCY_66', '66 good days', '৬৬টি ভালো দিন', 'calendar-heart', 'GOLD', 'CONSISTENCY', { goodDays: 66 }],
  ['CONSISTENCY_100', '100 good days', '১০০টি ভালো দিন', 'gem', 'PLATINUM', 'CONSISTENCY', { goodDays: 100 }], ['COMEBACK', 'Came back', 'ফিরে এসেছেন', 'refresh-cw', 'SILVER', 'RECOVERY', { recovery: true }],
] as [string, string, string, string, string, string, object][]).map(([code, en, bn, icon, tier, kind, criteria], i) => ({ code, title: l(en, bn), icon, tier, kind, criteria, sortOrder: 20 + i }));

// ---- Milestone rules (Part 5, 17.2 M14). Formula keys are read by the milestone engine. ---------------------------------------
const ml = (en: string, bn: string) => l(en, bn);
export const milestoneRules = [
  { code: 'CONSISTENCY_LADDER', type: 'CONSISTENCY', icon: 'calendar-check', title: ml('Good days', 'ভালো দিন'), formula: { ladder: [7, 21, 66, 100], minScore: 60 },
    copy: { GENTLE: ml('{n} days at 60 or more. Lovely.', '৬০ বা বেশি নিয়ে {n} দিন। দারুণ।'), DIRECT: ml('{n} good days done.', '{n}টি ভালো দিন সম্পন্ন।'), FIRM: ml('{n} days. You showed up. Keep going.', '{n} দিন। আপনি হাজির ছিলেন। চালিয়ে যান।') } },
  { code: 'STEPS_VOLUME', type: 'VOLUME', icon: 'footprints', title: ml('More steps', 'আরও কদম'), formula: { metric: 'steps', increasePct: 20, days: 14, minBaseline: 1000 },
    copy: { GENTLE: ml('Your baseline is {base} steps, so the next step is {target}.', 'আপনার স্বাভাবিক কদম {base}, তাই পরের ধাপ {target}।'), DIRECT: ml('Target: {target} steps a day for 14 days.', 'লক্ষ্য: ১৪ দিন দিনে {target} কদম।'), FIRM: ml('{target} steps. Two weeks. You can.', '{target} কদম। দুই সপ্তাহ। পারবেন।') } },
  { code: 'PLANK_60', type: 'SKILL', icon: 'timer', title: ml('First 60-second plank', 'প্রথম ৬০ সেকেন্ডের প্ল্যাংক'), formula: { item: 'plank', sec: 60 },
    copy: { GENTLE: ml('Build up to a full minute, a few seconds at a time.', 'অল্প অল্প করে এক মিনিট পর্যন্ত যান।'), DIRECT: ml('Hold a plank for 60 seconds.', '৬০ সেকেন্ড প্ল্যাংক ধরুন।'), FIRM: ml('Sixty seconds. Earn it.', 'ষাট সেকেন্ড। অর্জন করুন।') } },
  { code: 'PRAYERS_LEARNED', type: 'SKILL', icon: 'moon', title: ml('Learned all five prayers', 'পাঁচ ওয়াক্ত নামাজ শেখা'), formula: { learnRoutines: ['salah-fajr-learn', 'salah-dhuhr-learn', 'salah-asr-learn', 'salah-maghrib-learn', 'salah-isha-learn'] },
    copy: { GENTLE: ml('One prayer at a time, at your pace.', 'নিজের গতিতে, এক ওয়াক্ত করে।'), DIRECT: ml('Finish the learn mode for all five prayers.', 'পাঁচ ওয়াক্তের "শিখুন" শেষ করুন।'), FIRM: ml('Five prayers. Learn them well.', 'পাঁচ ওয়াক্ত। ভালো করে শিখুন।') } },
  { code: 'PROGRAM_FINISH', type: 'PROGRAM', icon: 'award', title: ml('Finish your program', 'প্রোগ্রাম শেষ করা'), formula: { programDone: true },
    copy: { GENTLE: ml('Day {day} of {of}. Every day counts.', '{of} দিনের {day} নম্বর দিন। প্রতিটি দিন গোনা হয়।'), DIRECT: ml('{left} days left.', 'আর {left} দিন।'), FIRM: ml('{left} days to the finish line.', 'শেষ রেখা পর্যন্ত {left} দিন।') } },
  { code: 'WEIGHT_STEP', type: 'BODY', icon: 'scale', title: ml('First 2 kg', 'প্রথম ২ কেজি'), formula: { kg: 2, maxPerWeek: 0.5, onlyGoal: 'LOSS', minAge: 18 },
    copy: { GENTLE: ml('Slow and steady: no more than half a kilo a week.', 'ধীরে ও স্থিরভাবে: সপ্তাহে আধা কেজির বেশি নয়।'), DIRECT: ml('2 kg at a safe pace.', 'নিরাপদ গতিতে ২ কেজি।'), FIRM: ml('2 kg, the healthy way.', '২ কেজি, স্বাস্থ্যকর উপায়ে।') } },
  { code: 'CIRCLE_WEEK', type: 'CIRCLE', icon: 'users', title: ml('Circle week', 'সার্কেলের সপ্তাহ'), formula: { allAbove: 60, days: 7 },
    copy: { GENTLE: ml('Everyone in the circle at 60+ for a week.', 'এক সপ্তাহ সার্কেলের সবাই ৬০+।'), DIRECT: ml('7 days, everyone 60+.', '৭ দিন, সবাই ৬০+।'), FIRM: ml('Seven days. All of you.', 'সাত দিন। আপনারা সবাই।') } },
  { code: 'RECOVERY_BACK', type: 'RECOVERY', icon: 'refresh-cw', title: ml('Back to your usual', 'আগের ছন্দে ফেরা'), formula: { afterSick: true, toBaselinePct: 90 },
    copy: { GENTLE: ml('Rest first. When you are ready, we will build back together.', 'আগে বিশ্রাম। প্রস্তুত হলে একসাথে আবার গড়ব।'), DIRECT: ml('Back to 90% of your usual score.', 'আপনার স্বাভাবিক স্কোরের ৯০%-এ ফেরা।'), FIRM: ml('You got sick. You came back. That is strength.', 'অসুস্থ হয়েছিলেন। ফিরে এসেছেন। এটাই শক্তি।') } },
  { code: 'NO_SPEND_3', type: 'VOLUME', icon: 'piggy-bank', title: ml('Three no-spend days', 'তিনটি খরচহীন দিন'), formula: { metric: 'noSpendDays', value: 3, days: 30 },
    copy: { GENTLE: ml('Three days this month with nothing extra spent.', 'এই মাসে তিন দিন বাড়তি কোনো খরচ ছাড়া।'), DIRECT: ml('3 no-spend days this month.', 'এই মাসে ৩টি খরচহীন দিন।'), FIRM: ml('Three days. Zero extra.', 'তিন দিন। বাড়তি শূন্য।') } },
].map((m, i) => ({ ...m, safetyReview: true, isActive: true, sortOrder: i }));

// ---- Coach messages × 3 styles (Part 11, 20.9, 17.2 M20). Stored in MessageTemplate with tone = style. ------------------------
type CM = [string, P, P, P];
const CM_ROWS: CM[] = [
  ['TASK_DONE', ['Nicely done. One more step in the right direction.', 'খুব ভালো। ঠিক দিকে আরও এক ধাপ।'], ['Done. Next: {nextTask}.', 'হয়ে গেছে। এরপর: {nextTask}।'], ['That is how it is done. Now {nextTask}.', 'এভাবেই হয়। এবার {nextTask}।']],
  ['MORNING_INTENTION', ['Good morning, {name}. What is one thing you want to do well today?', 'শুভ সকাল, {name}। আজ কোন একটা কাজ ভালো করে করতে চান?'], ['Morning, {name}. Pick today’s one thing.', 'সকাল, {name}। আজকের একটা কাজ ঠিক করুন।'], ['Up, {name}. Choose your one thing and do it first.', 'উঠে পড়ুন, {name}। একটা কাজ বেছে নিয়ে আগে সেটাই করুন।']],
  ['EVENING_GRATITUDE', ['Before you rest, one good thing from today?', 'বিশ্রামের আগে, আজকের একটা ভালো কথা?'], ['One line: what went well today?', 'এক লাইনে: আজ কী ভালো হয়েছে?'], ['Write one win. Then sleep.', 'একটা জয় লিখুন। তারপর ঘুম।']],
  ['RECOVERY_START', ['Let’s make it lighter for a few days. Just three things.', 'কয়েকটা দিন হালকা রাখি। শুধু তিনটি কাজ।'], ['Recovery mode: 3 tasks a day for 3 days.', 'রিকভারি মোড: ৩ দিন দিনে ৩টি কাজ।'], ['Three tasks. Three days. Then we grow again.', 'তিনটি কাজ। তিন দিন। তারপর আবার বাড়ব।']],
  ['COOLING', ['We missed you. Two minutes: just tick the water.', 'আপনাকে মনে পড়ছিল। দুই মিনিট: শুধু পানির টিকটা দিন।'], ['Quick one: tick your water.', 'ছোট্ট কাজ: পানির টিকটা দিন।'], ['Two minutes. Water tick. Go.', 'দুই মিনিট। পানির টিক। শুরু।']],
  ['LAPSED_7', ['Last month you did {days} days. That was you, and it still is.', 'গত মাসে আপনি {days} দিন করেছিলেন। সেটা আপনিই ছিলেন, এখনও আছেন।'], ['You did {days} days last month. Start again today.', 'গত মাসে {days} দিন করেছিলেন। আজ আবার শুরু করুন।'], ['{days} days last month. Today makes it {next}.', 'গত মাসে {days} দিন। আজ হবে {next}।']],
  ['DORMANT', ['Whenever you are ready: three small tasks a day, and your score is protected.', 'যখন প্রস্তুত হবেন: দিনে তিনটি ছোট কাজ, স্কোর সুরক্ষিত।'], ['Recovery mode is ready. One tap to start.', 'রিকভারি মোড তৈরি। শুরু করতে এক চাপ।'], ['Come back. Three tasks. That is all it takes.', 'ফিরে আসুন। তিনটি কাজ। এটুকুই লাগে।']],
  ['LOW_MOOD', ['That sounds heavy. Would a breathing minute, a dua or a call to someone help?', 'শুনে ভারী লাগছে। এক মিনিট শ্বাস, একটি দোয়া বা কাউকে ফোন কি সাহায্য করবে?'], ['Low day. Try 2 minutes of breathing.', 'মন খারাপের দিন। ২ মিনিট শ্বাসের ব্যায়াম করে দেখুন।'], ['Hard days happen. Breathe for two minutes, then one small task.', 'কঠিন দিন আসে। দুই মিনিট শ্বাস নিন, তারপর একটা ছোট কাজ।']],
  ['BUDDY_EVENING', ['{friend} finished {done} today. Your smallest task left: {task}.', '{friend} আজ {done}টি শেষ করেছে। আপনার সবচেয়ে ছোট বাকি কাজ: {task}।'], ['{friend} did {task} today. Want to do yours now?', '{friend} আজ {task} করেছে। আপনিও এখন করবেন?'], ['{friend} {theirs}, you {yours}. {task} takes {min} minutes.', '{friend} {theirs}, আপনি {yours}। {task} করতে {min} মিনিট লাগবে।']],
  ['BUDDY_WEEKLY', ['You and {friend} are building together. Ten days side by side?', 'আপনি আর {friend} একসাথে গড়ছেন। পাশাপাশি দশ দিন?'], ['{friend} and you: aim for 10 days together.', '{friend} আর আপনি: একসাথে ১০ দিনের লক্ষ্য।'], ['{friend} is on {theirStreak}, you on {yourStreak}. Get to 10 together.', '{friend} {theirStreak}-এ, আপনি {yourStreak}-এ। একসাথে ১০-এ যান।']],
  ['FRIEND_EXAMPLE', ['Someone in your circle walks 10 minutes each morning. Start with 5 today?', 'আপনার সার্কেলের একজন রোজ সকালে ১০ মিনিট হাঁটেন। আজ ৫ দিয়ে শুরু করবেন?'], ['{friend} walks every morning. Try 5 minutes today?', '{friend} রোজ সকালে হাঁটে। আজ ৫ মিনিট চেষ্টা করবেন?'], ['{friend} does it daily. You start today: 5 minutes.', '{friend} প্রতিদিন করে। আপনি আজ শুরু করুন: ৫ মিনিট।']],
  ['COHORT_EXAMPLE', ['{count} people like you restarted their streak this week.', 'আপনার মতো {count} জন এই সপ্তাহে আবার শুরু করেছেন।'], ['{count} people restarted this week. Join them.', 'এই সপ্তাহে {count} জন আবার শুরু করেছেন। যোগ দিন।'], ['{count} people got back up this week. Your turn.', 'এই সপ্তাহে {count} জন উঠে দাঁড়িয়েছেন। এবার আপনার পালা।']],
  ['SELF_COMPARE', ['This week you scored {now} on average, last week {then}. Be proud of the effort.', 'এই সপ্তাহে গড় {now}, গত সপ্তাহে {then}। চেষ্টার জন্য গর্ব করুন।'], ['This week {now}, last week {then}.', 'এই সপ্তাহে {now}, গত সপ্তাহে {then}।'], ['{now} vs {then}. Beat it next week.', '{now} বনাম {then}। আগামী সপ্তাহে ছাড়িয়ে যান।']],
  ['MILESTONE', ['You reached {milestone}. Take a moment to enjoy it.', 'আপনি {milestone} ছুঁয়েছেন। একটু উপভোগ করুন।'], ['Milestone: {milestone}.', 'মাইলফলক: {milestone}।'], ['{milestone}. Earned, not given.', '{milestone}। অর্জিত, দান নয়।']],
  ['BADGE', ['A new badge: {badge}. Well deserved.', 'নতুন ব্যাজ: {badge}। প্রাপ্য ছিল।'], ['Badge unlocked: {badge}.', 'ব্যাজ পেয়েছেন: {badge}।'], ['{badge}. Now the next one.', '{badge}। এবার পরেরটা।']],
  ['BUDGET_80', ['You have used 80% of the {category} budget. Want to slow down a little?', '{category} বাজেটের ৮০% খরচ হয়েছে। একটু ধীরে চলবেন?'], ['{category}: 80% used.', '{category}: ৮০% খরচ।'], ['{category} at 80%. Hold the line this week.', '{category} ৮০%-এ। এই সপ্তাহ সামলে রাখুন।']],
  ['BUDGET_100', ['The {category} budget is used up. That is okay; let’s plan the rest of the month.', '{category} বাজেট শেষ। ঠিক আছে; মাসের বাকিটা পরিকল্পনা করি।'], ['{category} budget used up.', '{category} বাজেট শেষ।'], ['{category} is done for the month. No more there.', '{category} এই মাসে শেষ। ওখানে আর নয়।']],
  ['SPEND_TREND', ['Eating out was {amount} this week, about double last week. Try home food for 3 days?', 'এই সপ্তাহে বাইরের খাবারে {amount}, গত সপ্তাহের প্রায় দ্বিগুণ। ৩ দিন বাড়ির খাবার চেষ্টা করবেন?'], ['Eating out: {amount} this week, up from last week.', 'বাইরের খাবার: এই সপ্তাহে {amount}, গত সপ্তাহের চেয়ে বেশি।'], ['{amount} on eating out. Three home-cooked days, starting today.', 'বাইরের খাবারে {amount}। আজ থেকে তিন দিন বাড়ির রান্না।']],
  ['DEBT_DUE', ['A repayment is due in 3 days. Want a reminder that morning?', '৩ দিন পর একটি পরিশোধের তারিখ। সেদিন সকালে মনে করিয়ে দেব?'], ['Repayment due in 3 days.', '৩ দিন পর পরিশোধের তারিখ।'], ['Due in 3 days. Plan it now.', '৩ দিন পর তারিখ। এখনই পরিকল্পনা করুন।']],
  ['SAVINGS_STEP', ['Your savings goal is {percent}% there. Every bit counts.', 'সঞ্চয়ের লক্ষ্যের {percent}% হয়েছে। প্রতিটি টাকাই গোনা হয়।'], ['Savings: {percent}% of the goal.', 'সঞ্চয়: লক্ষ্যের {percent}%।'], ['{percent}%. Keep putting it aside.', '{percent}%। আলাদা রাখতে থাকুন।']],
  ['SESSION_END', ['You did it. Rest a moment and drink some water.', 'পেরেছেন। একটু বিশ্রাম নিন, পানি পান করুন।'], ['Session done.', 'সেশন শেষ।'], ['Done. Same time tomorrow.', 'শেষ। কাল একই সময়ে।']],
  ['NUDGE', ['{name}, your {task} is waiting. We are rooting for you.', '{name}, আপনার {task} বাকি। আমরা আপনার পাশে আছি।'], ['{name}, {task} is still open.', '{name}, {task} এখনও বাকি।'], ['{name}, {task}. Now is a good time.', '{name}, {task}। এখনই ভালো সময়।']],
  ['CIRCLE_PLAN', ['Tomorrow’s plan for {circle} is ready. It starts with {first}.', '{circle}-এর কালকের প্ল্যান তৈরি। শুরু {first} দিয়ে।'], ['{circle}: tomorrow’s plan is out.', '{circle}: কালকের প্ল্যান প্রকাশিত।'], ['{circle} plan is live. Be ready for {first}.', '{circle}-এর প্ল্যান চালু। {first}-এর জন্য তৈরি থাকুন।']],
  ['RAMADAN', ['Ramadan Mubarak. We made your days lighter this month.', 'রমজান মোবারক। এই মাসে আপনার দিনগুলো হালকা করে দিয়েছি।'], ['Ramadan mode is on.', 'রমজান মোড চালু।'], ['Ramadan mode on. Fewer tasks, deeper focus.', 'রমজান মোড চালু। কম কাজ, গভীর মনোযোগ।']],
  ['WEEKLY_REVIEW', ['Your week in 90 seconds. Let’s look gently.', '৯০ সেকেন্ডে আপনার সপ্তাহ। আলতো করে দেখি।'], ['Weekly review is ready.', 'সাপ্তাহিক রিভিউ তৈরি।'], ['Review time. Be honest, then plan.', 'রিভিউয়ের সময়। সৎ থাকুন, তারপর পরিকল্পনা।']],
];
export const coachMessages = [...CM_ROWS.flatMap(([moment, g, d, f]) => [['GENTLE', g], ['DIRECT', d], ['FIRM', f]].map(([tone, [en, bn]]) => ({ id: `cm_${moment.toLowerCase()}_${(tone as string).toLowerCase()}`, moment, tone: tone as string, body: l(en, bn), weight: 1, isActive: true }))), ...moreCoach];

// ---- Identity statement suggestions (Part 11) ---------------------------------------------------------------------------
const baseIdentity: [string, string, string][] = [
  ['FAITH', 'I am someone who prays Fajr.', 'আমি ফজর পড়া মানুষ।'], ['FAITH', 'I am someone who reads a little every day.', 'আমি প্রতিদিন একটু পড়ি।'], ['FITNESS', 'I am someone who walks every day.', 'আমি প্রতিদিন হাঁটি।'],
  ['FITNESS', 'I move my body, even on busy days.', 'ব্যস্ত দিনেও আমি শরীর নাড়াই।'], ['HEALTH', 'I sleep on time.', 'আমি সময়মতো ঘুমাই।'], ['HEALTH', 'I drink enough water.', 'আমি যথেষ্ট পানি পান করি।'],
  ['FOOD', 'I eat home food most days.', 'আমি বেশিরভাগ দিন বাড়ির খাবার খাই।'], ['MONEY', 'I know where my money goes.', 'আমার টাকা কোথায় যায় আমি জানি।'], ['MONEY', 'I save before I spend.', 'আমি খরচের আগে জমাই।'],
  ['MIND', 'I am calm under pressure.', 'চাপের মধ্যেও আমি শান্ত থাকি।'], ['MIND', 'I am kind to myself on hard days.', 'কঠিন দিনে আমি নিজের প্রতি সদয়।'], ['PEOPLE', 'I call my parents every week.', 'আমি প্রতি সপ্তাহে বাবা-মাকে ফোন করি।'],
  ['PEOPLE', 'I keep my promises.', 'আমি কথা রাখি।'], ['WORK', 'I finish what I start.', 'যা শুরু করি তা শেষ করি।'], ['WORK', 'I do my most important work first.', 'সবচেয়ে জরুরি কাজটা আমি আগে করি।'], ['HOME', 'I keep my home in order.', 'আমি ঘর গুছিয়ে রাখি।'],
];
export const identitySuggestions = [...baseIdentity, ...moreIdentity];

// ---- Quotes (Part 11; religion-scoped, attributed, public domain or scripture with reference) -----------------------------------
type Q = [string, string, string, string, string, string[]];
const baseQuotes = ([
  ['q1', 'Indeed, with hardship comes ease.', 'নিশ্চয়ই কষ্টের সাথে স্বস্তি আছে।', 'Qur’an', 'Qur’an 94:6', ['ISLAM']],
  ['q2', 'Allah does not burden a soul beyond that it can bear.', 'আল্লাহ কাউকে তার সাধ্যের বাইরে দায়িত্ব দেন না।', 'Qur’an', 'Qur’an 2:286', ['ISLAM']],
  ['q3', 'The most beloved deeds to Allah are those done regularly, even if small.', 'আল্লাহর কাছে সবচেয়ে প্রিয় আমল তা-ই, যা নিয়মিত করা হয়, যদিও তা অল্প হয়।', 'Prophet Muhammad ﷺ', 'Sahih al-Bukhari 6464', ['ISLAM']],
  ['q4', 'Verily, Allah does not change the condition of a people until they change what is in themselves.', 'নিশ্চয়ই আল্লাহ কোনো জাতির অবস্থা পরিবর্তন করেন না, যতক্ষণ না তারা নিজেদের অবস্থা পরিবর্তন করে।', 'Qur’an', 'Qur’an 13:11', ['ISLAM']],
  ['q5', 'The strong believer is better and more beloved to Allah than the weak believer, and in both there is good.', 'শক্তিশালী মুমিন দুর্বল মুমিনের চেয়ে উত্তম ও আল্লাহর কাছে প্রিয়, আর উভয়ের মধ্যেই কল্যাণ আছে।', 'Prophet Muhammad ﷺ', 'Sahih Muslim 2664', ['ISLAM']],
  ['q6', 'Take advantage of five before five: your youth before old age, your health before sickness…', 'পাঁচটি জিনিসকে পাঁচটির আগে মূল্য দাও: বার্ধক্যের আগে যৌবন, অসুস্থতার আগে সুস্থতা…', 'Prophet Muhammad ﷺ', 'al-Mustadrak 7846', ['ISLAM']],
  ['q7', 'So remember Me; I will remember you.', 'সুতরাং তোমরা আমাকে স্মরণ করো, আমি তোমাদের স্মরণ করব।', 'Qur’an', 'Qur’an 2:152', ['ISLAM']],
  ['q8', 'You have a right to your actions, but never to the fruits of your actions.', 'কর্মে তোমার অধিকার, কর্মফলে কখনো নয়।', 'Bhagavad Gita', 'Bhagavad Gita 2.47', ['HINDUISM']],
  ['q9', 'For one who has conquered the mind, the mind is the best of friends.', 'যে মনকে জয় করেছে, তার কাছে মনই শ্রেষ্ঠ বন্ধু।', 'Bhagavad Gita', 'Bhagavad Gita 6.6', ['HINDUISM']],
  ['q10', 'Yoga is skill in action.', 'কর্মে কুশলতাই যোগ।', 'Bhagavad Gita', 'Bhagavad Gita 2.50', ['HINDUISM']],
  ['q11', 'Mind is the forerunner of all actions.', 'মনই সকল কর্মের অগ্রগামী।', 'The Buddha', 'Dhammapada 1', ['BUDDHISM']],
  ['q12', 'Drop by drop is the water pot filled.', 'ফোঁটা ফোঁটা জলে কলসি ভরে।', 'The Buddha', 'Dhammapada 122', ['BUDDHISM']],
  ['q13', 'Hatred is never appeased by hatred; by love alone is it appeased.', 'শত্রুতা শত্রুতা দিয়ে কখনো শান্ত হয় না; মৈত্রী দিয়েই শান্ত হয়।', 'The Buddha', 'Dhammapada 5', ['BUDDHISM']],
  ['q14', 'I can do all things through Christ who strengthens me.', 'যিনি আমাকে শক্তি দেন, তাঁর মাধ্যমে আমি সবকিছু করতে পারি।', 'The Bible', 'Philippians 4:13', ['CHRISTIANITY']],
  ['q15', 'Therefore do not worry about tomorrow, for tomorrow will worry about itself.', 'তাই কালকের জন্য চিন্তা কোরো না, কাল নিজের চিন্তা নিজেই করবে।', 'The Bible', 'Matthew 6:34', ['CHRISTIANITY']],
  ['q16', 'Let us not become weary in doing good.', 'ভালো কাজ করতে আমরা যেন ক্লান্ত না হই।', 'The Bible', 'Galatians 6:9', ['CHRISTIANITY']],
  ['q17', 'We are what we repeatedly do.', 'আমরা বারবার যা করি, আমরা তা-ই।', 'Will Durant (on Aristotle)', 'The Story of Philosophy, 1926', []],
  ['q18', 'Well begun is half done.', 'ভালো শুরু মানে অর্ধেক কাজ শেষ।', 'Aristotle', 'Politics', []],
  ['q19', 'It does not matter how slowly you go as long as you do not stop.', 'যতক্ষণ থামছেন না, কত ধীরে চলছেন তাতে কিছু আসে যায় না।', 'Confucius', 'Analects (attributed)', []],
  ['q20', 'The secret of getting ahead is getting started.', 'এগিয়ে যাওয়ার রহস্য হলো শুরু করা।', 'Mark Twain (attributed)', 'Public domain', []],
  ['q21', 'You have power over your mind, not outside events.', 'বাইরের ঘটনার উপর নয়, নিজের মনের উপর আপনার ক্ষমতা।', 'Marcus Aurelius', 'Meditations', []],
  ['q22', 'Waste no more time arguing what a good person should be. Be one.', 'ভালো মানুষ কেমন হবে তা নিয়ে আর তর্ক নয়। ভালো মানুষ হোন।', 'Marcus Aurelius', 'Meditations 10.16', []],
  ['q23', 'Little by little, a little becomes a lot.', 'অল্প অল্প করে অল্পও অনেক হয়।', 'Proverb', 'Traditional', []],
  ['q24', 'Where there is a will, there is a way.', 'ইচ্ছা থাকলে উপায় হয়।', 'Proverb', 'Traditional', []],
  ['q25', 'A journey of a thousand miles begins with a single step.', 'হাজার মাইলের যাত্রা শুরু হয় একটি পদক্ষেপ দিয়ে।', 'Laozi', 'Tao Te Ching 64', []],
  ['q26', 'Health is wealth.', 'স্বাস্থ্যই সম্পদ।', 'Proverb', 'Traditional', []],
  ['q27', 'Patience is bitter, but its fruit is sweet.', 'ধৈর্য তিক্ত, কিন্তু তার ফল মিষ্টি।', 'Proverb', 'Traditional', []],
  ['q28', 'Do what you can, with what you have, where you are.', 'যেখানে আছেন, যা আছে, তা দিয়ে যা পারেন করুন।', 'Theodore Roosevelt', 'Autobiography, 1913', []],
  ['q29', 'Seek knowledge from the cradle to the grave.', 'দোলনা থেকে কবর পর্যন্ত জ্ঞান অন্বেষণ করো।', 'Proverb', 'Traditional', []],
  ['q30', 'The best among you are those who are best to their families.', 'তোমাদের মধ্যে সর্বোত্তম সে, যে তার পরিবারের কাছে সর্বোত্তম।', 'Prophet Muhammad ﷺ', 'Sunan at-Tirmidhi 3895', ['ISLAM']],
] as Q[]).map(([id, en, bn, author, source, scope]) => ({ id, text: l(en, bn), author, source, religionScope: scope, tone: 'ALL', isActive: true }));
export const quotes = [...baseQuotes, ...moreQuotes];

// ---- Self-care articles (Part 8): short, sourced 2-minute reads -------------------------------------------------------------
type A = [string, string, string, string, string, string, { name: string; url: string }[]];
const shortArticles = ([
  ['sc-sleep', 'HEALTH', 'Why a fixed sleep time helps', 'নির্দিষ্ট সময়ে ঘুম কেন সাহায্য করে',
    'Your body runs on an internal clock. Going to bed and waking up at about the same time each day, even on weekends, helps that clock stay steady, so falling asleep gets easier. Adults generally need 7 to 9 hours. Dim screens an hour before bed, keep the room dark and cool, and avoid heavy meals and tea late at night. If you lie awake for more than 20 minutes, get up, do something calm in low light, and return when sleepy.',
    'শরীর একটি ভেতরের ঘড়ি মেনে চলে। প্রতিদিন, এমনকি ছুটির দিনেও, প্রায় একই সময়ে ঘুমাতে যাওয়া ও ওঠা সেই ঘড়িকে স্থির রাখে, ফলে ঘুম আসা সহজ হয়। প্রাপ্তবয়স্কদের সাধারণত ৭ থেকে ৯ ঘণ্টা ঘুম দরকার। ঘুমের এক ঘণ্টা আগে স্ক্রিন কমান, ঘর অন্ধকার ও ঠান্ডা রাখুন, রাতে ভারী খাবার ও চা এড়িয়ে চলুন। ২০ মিনিটের বেশি জেগে শুয়ে থাকলে উঠে কম আলোয় শান্ত কিছু করুন, ঘুম পেলে ফিরে আসুন।',
    [{ name: 'CDC — Sleep and Sleep Disorders', url: 'https://www.cdc.gov/sleep/' }]],
  ['sc-water', 'HEALTH', 'Water in hot weather', 'গরমে পানি',
    'In Bangladesh’s heat you lose water through sweat even when you do not feel thirsty. Sip water through the day rather than drinking a lot at once. Pale yellow urine is a simple sign you are drinking enough. People with heart or kidney conditions may have a fluid limit from their doctor, so follow that advice first.',
    'বাংলাদেশের গরমে তৃষ্ণা না পেলেও ঘামের সাথে পানি বেরিয়ে যায়। একবারে অনেক না খেয়ে সারাদিন অল্প অল্প পানি পান করুন। হালকা হলুদ প্রস্রাব যথেষ্ট পানি পানের সহজ লক্ষণ। হৃদ্‌রোগ বা কিডনির সমস্যা থাকলে ডাক্তার পানির সীমা দিতে পারেন, তাই আগে সেই পরামর্শ মানুন।',
    [{ name: 'WHO — Heat and health', url: 'https://www.who.int/news-room/fact-sheets/detail/climate-change-heat-and-health' }]],
  ['sc-walk', 'FITNESS', 'The case for a daily walk', 'প্রতিদিন হাঁটার পক্ষে যুক্তি',
    'The WHO recommends at least 150 minutes of moderate activity a week for adults, which is about 20 minutes a day. Brisk walking counts. Regular activity supports the heart, blood sugar, mood and sleep. Start where you are: even 5 minutes is better than none, and you can add a few minutes each week.',
    'বিশ্ব স্বাস্থ্য সংস্থা প্রাপ্তবয়স্কদের সপ্তাহে অন্তত ১৫০ মিনিট মাঝারি শারীরিক কাজের পরামর্শ দেয়, যা দিনে প্রায় ২০ মিনিট। দ্রুত হাঁটাও এর মধ্যে পড়ে। নিয়মিত চলাফেরা হৃদ্‌যন্ত্র, রক্তে চিনি, মন ও ঘুমের জন্য ভালো। যেখান থেকে পারেন শুরু করুন: ৫ মিনিটও কিছু না করার চেয়ে ভালো, প্রতি সপ্তাহে কয়েক মিনিট বাড়াতে পারেন।',
    [{ name: 'WHO guidelines on physical activity (2020)', url: 'https://www.who.int/publications/i/item/9789240015128' }]],
  ['sc-plate', 'FOOD', 'A balanced Bangladeshi plate', 'সুষম বাংলাদেশি থালা',
    'A simple guide: fill half the plate with vegetables and greens, a quarter with rice or roti, and a quarter with fish, egg, meat or dal. Small fish like mola give calcium and iron. Use oil and salt lightly, and choose fruit over sweets most days.',
    'সহজ নিয়ম: থালার অর্ধেক শাকসবজি, এক-চতুর্থাংশ ভাত বা রুটি, আর এক-চতুর্থাংশ মাছ, ডিম, মাংস বা ডাল। মলার মতো ছোট মাছে ক্যালসিয়াম ও আয়রন থাকে। তেল ও লবণ কম ব্যবহার করুন, বেশিরভাগ দিন মিষ্টির বদলে ফল খান।',
    [{ name: 'Dietary Guidelines for Bangladesh (BIRDEM/FAO, 2013)', url: 'https://www.fao.org/nutrition/education/food-dietary-guidelines/regions/countries/bangladesh/en/' }]],
  ['sc-salt', 'FOOD', 'Less salt, same taste', 'কম লবণ, একই স্বাদ',
    'Most adults eat far more salt than the WHO limit of 5 g a day (about one teaspoon). Extra salt raises blood pressure. Cook with lemon, herbs and spices for flavour, skip extra salt at the table, and go easy on chanachur, chips, pickles and instant noodles.',
    'বেশিরভাগ প্রাপ্তবয়স্ক বিশ্ব স্বাস্থ্য সংস্থার দৈনিক ৫ গ্রাম (প্রায় এক চা-চামচ) সীমার চেয়ে অনেক বেশি লবণ খান। বাড়তি লবণ রক্তচাপ বাড়ায়। স্বাদের জন্য লেবু, পাতা ও মসলা দিয়ে রান্না করুন, খাওয়ার সময় বাড়তি লবণ নেবেন না, চানাচুর, চিপস, আচার ও ইনস্ট্যান্ট নুডলস কম খান।',
    [{ name: 'WHO — Salt reduction fact sheet', url: 'https://www.who.int/news-room/fact-sheets/detail/salt-reduction' }]],
  ['sc-stress', 'MIND', 'A two-minute reset for stress', 'চাপ কমাতে দুই মিনিট',
    'When stress rises, slow breathing with a longer out-breath can help your body settle. Breathe in for four counts, out for six, for two minutes. Then name one small thing you can do next. If low mood lasts more than two weeks or you think about harming yourself, please talk to someone you trust or call a helpline.',
    'চাপ বাড়লে লম্বা শ্বাস ছাড়ার ধীর শ্বাস শরীরকে শান্ত হতে সাহায্য করে। চার গুনে শ্বাস নিন, ছয় গুনে ছাড়ুন, দুই মিনিট। তারপর এরপর করা যায় এমন একটা ছোট কাজ ঠিক করুন। মন খারাপ দুই সপ্তাহের বেশি থাকলে বা নিজের ক্ষতির কথা মনে এলে বিশ্বাসী কারও সাথে কথা বলুন বা হেল্পলাইনে ফোন করুন।',
    [{ name: 'WHO — Doing What Matters in Times of Stress', url: 'https://www.who.int/publications/i/item/9789240003927' }]],
  ['sc-screen', 'MIND', 'Taming phone time', 'ফোনের সময় নিয়ন্ত্রণ',
    'Phones are designed to keep you scrolling. Simple rules help: no phone for the first 30 minutes after waking, keep it out of the bedroom at night, turn off non-essential notifications, and decide what you open the phone for before you unlock it.',
    'ফোন এমনভাবে বানানো যাতে আপনি স্ক্রল করতেই থাকেন। সহজ নিয়ম কাজে দেয়: ঘুম থেকে উঠে প্রথম ৩০ মিনিট ফোন নয়, রাতে শোবার ঘরের বাইরে রাখুন, অদরকারি নোটিফিকেশন বন্ধ করুন, আর আনলক করার আগে ঠিক করুন কেন খুলছেন।',
    [{ name: 'American Academy of Pediatrics — Family Media Plan', url: 'https://www.healthychildren.org/English/fmp/Pages/MediaPlan.aspx' }]],
  ['sc-desk', 'FITNESS', 'Sitting less at work', 'কাজে কম বসে থাকা',
    'Long, unbroken sitting is linked with back pain and poorer health, even in people who exercise. Stand up and move for a minute or two every hour. Take phone calls standing, walk to a colleague instead of messaging, and set your screen at eye level.',
    'দীর্ঘ সময় একটানা বসে থাকা পিঠব্যথা ও খারাপ স্বাস্থ্যের সাথে জড়িত, এমনকি যাঁরা ব্যায়াম করেন তাঁদের ক্ষেত্রেও। প্রতি ঘণ্টায় এক-দুই মিনিট উঠে নড়াচড়া করুন। দাঁড়িয়ে ফোনে কথা বলুন, বার্তা না পাঠিয়ে সহকর্মীর কাছে হেঁটে যান, স্ক্রিন চোখের সমান উচ্চতায় রাখুন।',
    [{ name: 'WHO guidelines on physical activity and sedentary behaviour (2020)', url: 'https://www.who.int/publications/i/item/9789240015128' }]],
  ['sc-money', 'MONEY', 'Pay yourself first', 'আগে নিজেকে দিন',
    'Saving works best when it happens first, not with whatever is left at the end of the month. On salary day, move a fixed amount to savings before spending. Start small, even 5 percent, and build an emergency fund of three months of expenses before bigger goals.',
    'মাসের শেষে যা বাঁচে তা নয়, সঞ্চয় সবচেয়ে ভালো কাজ করে যখন সেটা আগে হয়। বেতনের দিন খরচের আগে নির্দিষ্ট পরিমাণ সঞ্চয়ে সরিয়ে রাখুন। ছোট দিয়ে শুরু করুন, এমনকি ৫ শতাংশ, আর বড় লক্ষ্যের আগে তিন মাসের খরচের সমান জরুরি তহবিল গড়ুন।',
    [{ name: 'Bangladesh Bank — Financial Literacy', url: 'https://www.bb.org.bd/en/index.php/financialactivity/finlit' }]],
  ['sc-family', 'PEOPLE', 'Small habits that keep families close', 'পরিবারকে কাছে রাখার ছোট অভ্যাস',
    'Strong relationships are built in small, regular moments: a weekly call to parents, one meal together without phones, remembering birthdays. Research on wellbeing finds close relationships are among the strongest supports for a long, healthy life.',
    'ছোট ছোট নিয়মিত মুহূর্তে সম্পর্ক মজবুত হয়: প্রতি সপ্তাহে বাবা-মাকে ফোন, ফোন ছাড়া একবেলা একসাথে খাওয়া, জন্মদিন মনে রাখা। সুস্থতা নিয়ে গবেষণায় দেখা গেছে, ঘনিষ্ঠ সম্পর্ক দীর্ঘ ও সুস্থ জীবনের সবচেয়ে শক্ত ভিত্তিগুলোর একটি।',
    [{ name: 'Harvard Study of Adult Development', url: 'https://www.adultdevelopmentstudy.org/' }]],
  ['sc-ramadan', 'FAITH', 'Staying well while fasting', 'রোজায় সুস্থ থাকা',
    'At suhoor choose slow foods: roti or rice with dal, egg, yoghurt and fruit, plus water. At iftar, start with water and dates, then a normal meal rather than many fried items. Keep exercise light and after iftar. People with diabetes or other conditions should talk to their doctor before fasting.',
    'সেহরিতে ধীরে হজম হয় এমন খাবার নিন: রুটি বা ভাতের সাথে ডাল, ডিম, দই ও ফল, সাথে পানি। ইফতারে পানি ও খেজুর দিয়ে শুরু করে অনেক ভাজাপোড়ার বদলে স্বাভাবিক খাবার খান। ব্যায়াম হালকা রাখুন, ইফতারের পরে করুন। ডায়াবেটিস বা অন্য রোগ থাকলে রোজার আগে ডাক্তারের সাথে কথা বলুন।',
    [{ name: 'IDF-DAR Diabetes and Ramadan Practical Guidelines (2021)', url: 'https://www.daralliance.org/daralliance/idf-dar-practical-guidelines-2021/' }]],
  ['sc-habit', 'MIND', 'How habits actually form', 'অভ্যাস আসলে কীভাবে তৈরি হয়',
    'A well-known study found it took people about 66 days on average for a new daily habit to feel automatic, with a wide range. Missing a single day did not undo progress. Tie the new habit to something you already do, keep it small, and come back the next day.',
    'একটি পরিচিত গবেষণায় দেখা গেছে, নতুন দৈনিক অভ্যাস স্বয়ংক্রিয় মনে হতে মানুষের গড়ে প্রায় ৬৬ দিন লেগেছে, যদিও ব্যক্তিভেদে অনেক পার্থক্য ছিল। এক দিন বাদ পড়লেও অগ্রগতি নষ্ট হয়নি। নতুন অভ্যাসকে আগের কোনো অভ্যাসের সাথে জুড়ে দিন, ছোট রাখুন, পরদিন আবার ফিরে আসুন।',
    [{ name: 'Lally et al., European Journal of Social Psychology (2010)', url: 'https://doi.org/10.1002/ejsp.674' }]],
] as A[]).map(([id, area, en, bn, ben, bbn, sources], i) => ({ id, area, title: l(en, bn), body: l(ben, bbn), minutes: 2, sources, status: 'PUBLISHED' as const, sortOrder: i }));
// The long versions replace the short ones by id; the short list stays as the fallback text.
const longById = new Map(longArticles.map((a) => [a.id, a]));
export const articles = [...shortArticles.map((a) => longById.get(a.id) ?? a), ...longArticles.filter((a) => !shortArticles.some((s) => s.id === a.id))];

// ---- Share card headline variants (Part 21) -----------------------------------------------------------------------------
export const shareTemplates = [
  ['INVITE', [['Organise your day with me', 'আমার সাথে দিন গোছাও'], ['Let’s build good days together', 'চলো একসাথে ভালো দিন গড়ি'], ['My daily companion, in Bangla', 'বাংলায় আমার দৈনিক সঙ্গী']]],
  ['CIRCLE', [['Join our circle', 'আমাদের সার্কেলে যোগ দাও'], ['We do it together', 'আমরা একসাথে করি'], ['One plan, many friends', 'এক প্ল্যান, অনেক বন্ধু']]],
  ['SCORE', [['Today’s score: {score}', 'আজ পেলাম {score}'], ['A good day, scored', 'একটা ভালো দিন, স্কোরসহ'], ['{score} today. Your turn?', 'আজ {score}। তোমার পালা?']]],
  ['STREAK', [['{days} days in a row', '{days} দিন টানা'], ['Still going: {days} days', 'চলছে: {days} দিন'], ['{days} days, one at a time', 'এক দিন করে, {days} দিন']]],
  ['WEEKLY', [['My week in DayScore', 'DayScore-এ আমার সপ্তাহ'], ['{change} on last week', 'গত সপ্তাহের চেয়ে {change}'], ['A week of small wins', 'ছোট জয়ের একটা সপ্তাহ']]],
  ['BOARD', [['#{rank} in my circle this week', 'এই সপ্তাহে সার্কেলে {rank}তম'], ['Climbing together', 'একসাথে এগোচ্ছি'], ['Consistency pays', 'ধারাবাহিকতার ফল']]],
].map(([type, h]) => ({ id: `sct_${(type as string).toLowerCase()}`, type: type as string, headlines: (h as P[]).map(([en, bn]) => l(en, bn)), active: true }));

// ---- Savings and occasion presets (Part 19) --------------------------------------------------------------------------------
export const savingsPresets = [['HAJJ', 'Hajj / Umrah', 'হজ / উমরাহ', 'moon', 600000], ['HOME', 'Home', 'বাড়ি', 'home', 1000000], ['EDUCATION', 'Education', 'পড়াশোনা', 'graduation-cap', 100000], ['EMERGENCY', 'Emergency fund', 'জরুরি তহবিল', 'shield', 50000], ['WEDDING', 'Wedding', 'বিয়ে', 'heart', 300000], ['TRAVEL', 'Travel', 'ভ্রমণ', 'plane', 50000]]
  .map(([code, en, bn, icon, target]) => ({ code, title: l(en as string, bn as string), icon, target }));
export const occasionPresets = [['RAMADAN', 'Ramadan', 'রমজান', 30], ['EID_FITR', 'Eid al-Fitr', 'ঈদুল ফিতর', 10], ['EID_ADHA', 'Eid al-Adha', 'ঈদুল আজহা', 10], ['WEDDING', 'Wedding', 'বিয়ে', 30], ['TRAVEL', 'Travel', 'ভ্রমণ', 14], ['ADMISSION', 'School admission', 'ভর্তি', 30], ['PUJA', 'Puja', 'পূজা', 10], ['CHRISTMAS', 'Christmas', 'বড়দিন', 10], ['BOISHAKH', 'Pohela Boishakh', 'পহেলা বৈশাখ', 7], ['EXAM', 'Exam season', 'পরীক্ষার মৌসুম', 30], ['WINTER', 'Winter clothes', 'শীতের কাপড়', 30], ['HOSPITAL', 'Medical', 'চিকিৎসা', 30]]
  .map(([code, en, bn, days]) => ({ code, title: l(en as string, bn as string), days }));

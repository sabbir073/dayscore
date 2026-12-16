/**
 * Master Prompt Part B.2: the life questions after the intro screens (language, name, faith, work, goals, wake/sleep).
 * Rows are created once and never overwritten, so admin edits survive every deploy.
 */
import { l } from '../common';

type Opt = { v: string; en: string; bn: string; icon?: string };
const o = (v: string, en: string, bn: string, icon?: string): Opt => ({ v, en, bn, ...(icon ? { icon } : {}) });

const HEALTH = 'consentHealth == true';

export const ONBOARDING_QUESTIONS = [
  // ---- About you (screen 4: date of birth; under 13 gets no account)
  { key: 'dob', chapter: 'about', order: 10, type: 'DATE', required: true,
    text: l('When were you born?', 'আপনার জন্মতারিখ কবে?'),
    line: l('Your age shapes what I suggest. Under 18s never see weight numbers.', 'বয়স অনুযায়ী পরামর্শ সাজাব। ১৮-র নিচে ওজনের সংখ্যা দেখাব না।') },

  // ---- Family (screens 7-9)
  { key: 'maritalStatus', chapter: 'family', order: 20, type: 'SINGLE',
    text: l('Your family status', 'আপনার পারিবারিক অবস্থা'),
    line: l('So I know who your day is shared with.', 'যাতে বুঝি আপনার দিন কাদের সাথে কাটে।'),
    options: [o('SINGLE', 'Unmarried', 'অবিবাহিত'), o('MARRIED', 'Married', 'বিবাহিত'), o('DIVORCED', 'Divorced', 'তালাকপ্রাপ্ত'), o('WIDOWED', 'Widowed', 'বিধবা/বিপত্নীক'), o('SEPARATED', 'Living apart', 'আলাদা থাকি')] },
  { key: 'children', chapter: 'family', order: 22, type: 'CHILDREN', showIf: "maritalStatus != null && maritalStatus != 'SINGLE'",
    text: l('Do you have children?', 'আপনার কি সন্তান আছে?'),
    line: l('Add each child. A name is optional.', 'প্রতিটি সন্তান যোগ করুন। নাম না দিলেও চলবে।'),
    help: l('Children become part of your family plan. "Uses a phone" lets them use Kid Mode on your phone or their own.', 'সন্তানরা আপনার পরিবারের পরিকল্পনায় থাকবে। "ফোন ব্যবহার করে" হলে তারা আপনার বা নিজের ফোনে কিড মোড ব্যবহার করতে পারবে।') },
  { key: 'household', chapter: 'family', order: 24, type: 'MULTI',
    text: l('Who lives with you?', 'আপনার সাথে কে কে থাকেন?'),
    options: [o('SPOUSE', 'Spouse', 'স্বামী/স্ত্রী', 'heart'), o('PARENTS', 'Parents', 'বাবা-মা', 'users'), o('IN_LAWS', 'In-laws', 'শ্বশুরবাড়ির লোক', 'users'), o('SIBLINGS', 'Siblings', 'ভাই-বোন', 'users-round'), o('HELPER', 'Home helper', 'গৃহকর্মী', 'hand-helping'), o('ALONE', 'I live alone', 'একা থাকি', 'user')] },
  { key: 'parentsWhere', chapter: 'family', order: 26, type: 'SINGLE', showIf: "!(household has 'PARENTS')",
    text: l('Where do your parents live?', 'আপনার বাবা-মা কোথায় থাকেন?'),
    options: [o('NEARBY', 'Nearby', 'কাছেই'), o('OTHER_CITY', 'In another town', 'অন্য শহরে'), o('ABROAD', 'Abroad', 'বিদেশে'), o('PASSED', 'They have passed away', 'তাঁরা বেঁচে নেই')] },

  // ---- Work (screen 10, after the profession cards)
  { key: 'workTimes', chapter: 'work', order: 30, type: 'TIMES', showIf: "!(profession in ['HOMEMAKER', 'RETIRED'])",
    text: l('Your work or class hours', 'আপনার কাজ বা ক্লাসের সময়'),
    options: [o('workStart', 'Starts', 'শুরু'), o('workEnd', 'Ends', 'শেষ')] },
  { key: 'commute', chapter: 'work', order: 32, type: 'SINGLE', showIf: "!(profession in ['HOMEMAKER', 'RETIRED'])",
    text: l('How long is your way to work, one way?', 'কাজে যেতে এক দিকে কত সময় লাগে?'),
    options: [o('0', 'I work from home', 'বাসা থেকে কাজ করি'), o('15', 'About 15 minutes', 'প্রায় ১৫ মিনিট'), o('30', 'About 30 minutes', 'প্রায় ৩০ মিনিট'), o('60', 'About an hour', 'প্রায় এক ঘণ্টা'), o('90', 'More than an hour', 'এক ঘণ্টার বেশি')] },
  { key: 'shift', chapter: 'work', order: 34, type: 'SINGLE', showIf: "!(profession in ['HOMEMAKER', 'RETIRED', 'STUDENT'])",
    text: l('Do you work in shifts?', 'আপনি কি শিফটে কাজ করেন?'),
    options: [o('NO', 'No, the same hours', 'না, একই সময়ে'), o('ROTATING', 'Yes, they change', 'হ্যাঁ, শিফট বদলায়'), o('NIGHT', 'Yes, night shift', 'হ্যাঁ, রাতের শিফট')] },

  // ---- Health (screens 11-15), opened by one consent screen
  { key: 'consentHealth', chapter: 'health', order: 40, type: 'CONSENT',
    text: l('Your health, only for you', 'আপনার স্বাস্থ্য, শুধু আপনার জন্য'),
    line: l('Next I ask about your body, health and medicines. Only you see this, and family only if you choose. I am not a doctor.', 'এরপর শরীর, স্বাস্থ্য আর ওষুধ নিয়ে জানতে চাইব। এগুলো শুধু আপনি দেখবেন, পরিবার দেখবে কেবল আপনি চাইলে। আমি ডাক্তার নই।'),
    options: [o('YES', 'I agree, continue', 'রাজি, এগিয়ে যাই'), o('NO', 'Skip health questions', 'স্বাস্থ্যের প্রশ্ন বাদ দিন')] },
  { key: 'body', chapter: 'health', order: 42, type: 'BODY', showIf: HEALTH,
    text: l('Your body', 'আপনার শরীর'),
    line: l('Height, weight and belly size help me set safe food and exercise.', 'উচ্চতা, ওজন আর পেটের মাপ দিয়ে নিরাপদ খাবার ও ব্যায়াম ঠিক করব।'),
    help: l('Measure the belly at the navel, standing, after breathing out.', 'দাঁড়িয়ে, শ্বাস ছাড়ার পর নাভি বরাবর পেটের মাপ নিন।'),
    options: [o('LOW', 'Mostly sitting', 'বেশিরভাগ বসে থাকি'), o('MEDIUM', 'Some walking', 'কিছুটা হাঁটাহাঁটি'), o('HIGH', 'On my feet all day', 'সারাদিন দাঁড়িয়ে/হেঁটে'), o('GYM', 'I exercise often', 'নিয়মিত ব্যায়াম করি')] },
  { key: 'eyes', chapter: 'health', order: 44, type: 'EYES', showIf: HEALTH,
    text: l('Do you wear glasses or lenses?', 'আপনি কি চশমা বা লেন্স পরেন?'),
    line: l('Screen work tires the eyes. I can remind you to rest them.', 'স্ক্রিনে কাজ চোখ ক্লান্ত করে। বিশ্রামের কথা মনে করিয়ে দিতে পারি।') },
  { key: 'conditions', chapter: 'health', order: 46, type: 'CONDITIONS', showIf: HEALTH,
    text: l('Any health conditions?', 'কোনো স্বাস্থ্য সমস্যা আছে?'),
    line: l('Pick all that apply, or "None".', 'যেগুলো আছে বেছে নিন, না থাকলে "নেই"।'),
    options: [o('DIABETES', 'Diabetes', 'ডায়াবেটিস'), o('HYPERTENSION', 'High blood pressure', 'উচ্চ রক্তচাপ'), o('HEART', 'Heart disease', 'হৃদরোগ'), o('KIDNEY', 'Kidney disease', 'কিডনির রোগ'), o('LIVER', 'Liver disease', 'লিভারের রোগ'),
      o('THYROID', 'Thyroid', 'থাইরয়েড'), o('ASTHMA', 'Asthma or COPD', 'হাঁপানি/COPD'), o('CANCER', 'Cancer', 'ক্যান্সার'), o('ARTHRITIS', 'Arthritis', 'বাত'), o('BACK_PAIN', 'Back pain', 'কোমর ব্যথা'),
      o('PCOS', 'PCOS', 'পিসিওএস'), o('MIGRAINE', 'Migraine', 'মাইগ্রেন'), o('GASTRIC', 'Gastric or ulcer', 'গ্যাস্ট্রিক/আলসার'), o('ANAEMIA', 'Anaemia', 'রক্তস্বল্পতা'), o('DEPRESSION', 'Depression or anxiety', 'বিষণ্ণতা/উদ্বেগ'), o('ALLERGY', 'Allergies', 'অ্যালার্জি')] },
  { key: 'pregnancy', chapter: 'health', order: 48, type: 'SINGLE', showIf: `${HEALTH} && sex == 'FEMALE' && age >= 15 && age <= 50`,
    text: l('Are you pregnant now, or recently gave birth?', 'আপনি কি এখন গর্ভবতী, বা সম্প্রতি সন্তান জন্ম দিয়েছেন?'),
    line: l('Pregnancy changes food and exercise, so I ask gently.', 'গর্ভাবস্থায় খাবার আর ব্যায়াম বদলায়, তাই জানতে চাইছি।'),
    options: [o('NONE', 'No', 'না'), o('PREGNANT', 'I am pregnant', 'আমি গর্ভবতী'), o('TRYING', 'Trying to conceive', 'সন্তান নেওয়ার চেষ্টা করছি'), o('POSTPARTUM', 'Gave birth recently', 'সম্প্রতি সন্তান জন্ম দিয়েছি'), o('BREASTFEEDING', 'Breastfeeding', 'বুকের দুধ খাওয়াচ্ছি')] },
  { key: 'pregnancyDate', chapter: 'health', order: 49, type: 'DATE', showIf: "pregnancy in ['PREGNANT', 'POSTPARTUM']",
    text: l('Due date, or the birth date', 'প্রসবের সম্ভাব্য তারিখ, বা জন্মের তারিখ'),
    help: l('Your doctor gives the due date.', 'সম্ভাব্য তারিখ ডাক্তার দিয়ে থাকেন।') },
  { key: 'medicines', chapter: 'health', order: 50, type: 'MEDICINES', showIf: HEALTH,
    text: l('Do you take any medicine regularly?', 'আপনি কি নিয়মিত কোনো ওষুধ খান?'),
    line: l('Add the name and your times. I never suggest doses.', 'নাম আর আপনার সময় দিন। আমি কখনো ডোজ বলি না।') },

  // ---- Food (screen 16)
  { key: 'mealTimes', chapter: 'food', order: 60, type: 'TIMES',
    text: l('When do you usually eat?', 'সাধারণত কখন খান?'),
    options: [o('breakfastTime', 'Breakfast', 'সকালের নাশতা'), o('lunchTime', 'Lunch', 'দুপুরের খাবার'), o('dinnerTime', 'Dinner', 'রাতের খাবার')] },
  { key: 'breakfastFoods', chapter: 'food', order: 62, type: 'MULTI',
    text: l('What is a usual breakfast?', 'সকালে সাধারণত কী খান?'),
    options: [o('RUTI', 'Ruti', 'রুটি'), o('PARATHA', 'Paratha', 'পরোটা'), o('RICE', 'Rice', 'ভাত'), o('BREAD', 'Bread', 'পাউরুটি'), o('EGG', 'Egg', 'ডিম'), o('DAL', 'Dal', 'ডাল'), o('VEG', 'Vegetables', 'সবজি'), o('FRUIT', 'Fruit', 'ফল'), o('SKIP', 'I skip it', 'খাই না')] },
  { key: 'habits', chapter: 'food', order: 64, type: 'MULTI',
    text: l('Tea, coffee and habits', 'চা, কফি আর অভ্যাস'),
    options: [o('TEA_SUGAR', 'Tea with sugar', 'চিনি দিয়ে চা'), o('TEA', 'Tea without sugar', 'চিনি ছাড়া চা'), o('COFFEE', 'Coffee', 'কফি'), o('SOFT_DRINK', 'Soft drinks', 'কোমল পানীয়'), o('SMOKING', 'Smoking', 'ধূমপান'), o('BETEL', 'Betel leaf', 'পান-সুপারি'), o('NONE', 'None of these', 'এগুলোর কোনোটি না')] },

  // ---- Sleep and phone (screen 17; wake and sleep times are on the intro screen)
  { key: 'nap', chapter: 'sleep', order: 70, type: 'SINGLE',
    text: l('Do you nap in the day?', 'দিনে কি ঘুমান?'),
    options: [o('NO', 'No', 'না'), o('SHORT', 'A short nap', 'অল্প একটু'), o('LONG', 'More than an hour', 'এক ঘণ্টার বেশি')] },
  { key: 'screenHours', chapter: 'sleep', order: 72, type: 'SINGLE',
    text: l('Phone and screen time in a day, outside work', 'কাজের বাইরে দিনে ফোন/স্ক্রিনে কত সময়?'),
    options: [o('1', 'Under 2 hours', '২ ঘণ্টার কম'), o('3', '2 to 4 hours', '২-৪ ঘণ্টা'), o('5', '4 to 6 hours', '৪-৬ ঘণ্টা'), o('7', 'More than 6 hours', '৬ ঘণ্টার বেশি')] },
  { key: 'worstPhoneHour', chapter: 'sleep', order: 74, type: 'SINGLE',
    text: l('When does the phone take most of your time?', 'কোন সময়ে ফোন সবচেয়ে বেশি সময় নেয়?'),
    options: [o('MORNING', 'Morning, in bed', 'সকালে, বিছানায়'), o('WORK', 'During work or study', 'কাজ/পড়ার মাঝে'), o('EVENING', 'Evening', 'সন্ধ্যায়'), o('NIGHT', 'Late at night', 'গভীর রাতে')] },

  // ---- Your day in your words (screen 18): the AI pulls out times, the person confirms them as storyTimes
  { key: 'dayStory', chapter: 'story', order: 80, type: 'STORY',
    text: l('Your day, in your words', 'আপনার দিন, আপনার ভাষায়'),
    line: l('From waking up to going to sleep, write your day in a few lines.', 'সকালে ঘুম থেকে ওঠা থেকে রাতে ঘুমানো পর্যন্ত আপনার দিনটা ছোট করে লিখুন।') },
  { key: 'storyTimes', chapter: 'story', order: 81, type: 'TIMES', showIf: 'false', text: l('Times from your day', 'আপনার দিনের সময়গুলো') },
];

export async function seedOnboarding(db: any) {
  const have = new Set((await db.onboardingQuestion.findMany({ select: { key: true } })).map((r: { key: string }) => r.key));
  const rows = ONBOARDING_QUESTIONS.filter((q) => !have.has(q.key)).map((q: any) => ({ options: [], showIf: null, required: false, line: null, help: null, ...q }));
  if (rows.length) await db.onboardingQuestion.createMany({ data: rows });
  return rows.length;
}

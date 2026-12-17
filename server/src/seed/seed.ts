import { Features } from '../features';
import { phase3Accounts, phase3Billing, phase3BillingDemo, phase3Content, phase3Cycle, phase3Family, phase3FamilyDemo, phase3Kids, phase3KidsDemo, phase3Meds, phase3MedsDemo, phase3Faith, phase3FaithDemo, phase3Locales, phase3Parent, phase3ParentDemo, phase3Progression } from './seed-p3';
import { phase3Quran, phase3Tafsir } from './seed-quran';
import { phase4Content } from './seed-p4';
import { redesignDemo } from './seed-redesign';
import { seedOnboarding } from './seed-onboarding';
import { seedHealth } from './seed-health';
import { seedMeds } from './seed-meds';
import { seedPregnancy } from './seed-pregnancy';
import { seedReadingPlans, seedStories } from './seed-stories';
import { PrismaPg } from '@prisma/adapter-pg';
import * as argon2 from 'argon2';
import { addDays, dow, l, toDate, todayStr } from '../common';
import { DayService } from '../days';
import { rebuildPlan } from '../anchors';
import { DATABASE_URL } from '../db';
import { PrismaClient } from '../generated/prisma/client';
import * as c from './content';
import { inviteCode, phase2Content, phase2Demo } from './seed-p2';

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: DATABASE_URL }) });
const any = db as any;

/** Content is upserted by fixed ids, so the seed can run again after every deploy without making duplicates. */
async function upsertAll(model: string, idField: string, rows: Record<string, unknown>[]) {
  for (const row of rows) await any[model].upsert({ where: { [idField]: row[idField] }, create: row, update: row });
}
// Small repeatable pseudo-random numbers, so demo data looks the same on every run.
let seedN = 42;
const rnd = () => ((seedN = (seedN * 1664525 + 1013904223) >>> 0) / 2 ** 32);

async function content() {
  await upsertAll('religion', 'code', c.religions);
  await upsertAll('profession', 'code', c.professions);
  await upsertAll('taskTemplate', 'id', c.taskTemplates);
  for (const { steps, ...p } of c.programs) {
    await db.program.upsert({ where: { id: p.id }, create: p as any, update: p as any });
    await upsertAll('programStep', 'id', steps.map((s) => ({ ...s, programId: p.id })));
  }
  await upsertAll('exercise', 'id', c.exercises);
  await upsertAll('faithContent', 'id', c.faith);
  await upsertAll('messageTemplate', 'id', c.messages);
  await upsertAll('dailyLesson', 'id', c.lessons);
  await upsertAll('surveyQuestion', 'id', c.survey);
  await upsertAll('finCategory', 'id', c.finCategories);
  // H.6 defaults are create-only so an admin's later edits stay.
  for (const row of [...c.finSubCategories, ...c.bazarCategories]) if (!(await db.finCategory.findUnique({ where: { id: row.id } }))) await db.finCategory.create({ data: row as any });
  await upsertAll('featureFlag', 'key', c.flags);
  // Plans are create-only since M33: prices, trials and store ids are edited by the finance admin.
  for (const row of c.plans) if (!(await any.planDef.findUnique({ where: { code: row.code } }))) await any.planDef.create({ data: row });
  await upsertAll('helpResource', 'id', c.help);
  await upsertAll('achievement', 'code', c.achievements);
  for (const [key, value] of Object.entries(c.config)) await db.appConfig.upsert({ where: { key }, create: { key, value: value as any }, update: {} });
  // The first "coming soon" text named parts that are built now (community, tours, family, health); replace it only if unchanged.
  const texts = await db.appConfig.findUnique({ where: { key: 'texts' } });
  const soon = (texts?.value as any)?.['comingSoon.body'];
  if (typeof soon?.en === 'string' && soon.en.includes('Community, groups, tours')) await db.appConfig.update({ where: { key: 'texts' }, data: { value: { ...(texts!.value as any), 'comingSoon.body': (c.config.texts as any)['comingSoon.body'] } } });
  const year = Number(todayStr().slice(0, 4));
  await upsertAll('importantDate', 'id', [
    { id: 'date_victory', title: l('Victory Day', 'বিজয় দিবস'), date: toDate(`${year}-12-16`), kind: 'HOLIDAY' },
    { id: 'date_language', title: l('International Mother Language Day', 'আন্তর্জাতিক মাতৃভাষা দিবস'), date: toDate(`${year + 1}-02-21`), kind: 'HOLIDAY' },
    { id: 'date_independence', title: l('Independence Day', 'স্বাধীনতা দিবস'), date: toDate(`${year + 1}-03-26`), kind: 'HOLIDAY' },
    { id: 'date_newyear', title: l('Pohela Boishakh', 'পহেলা বৈশাখ'), date: toDate(`${year + 1}-04-14`), kind: 'HOLIDAY' },
  ]);
}

async function account(email: string, name: string, password: string, role: 'USER' | 'SUPER_ADMIN', plan: 'FREE' | 'PREMIUM' = 'FREE') {
  const existing = await db.user.findUnique({ where: { email } });
  if (existing) return { user: existing, fresh: false };
  const user = await db.user.create({
    data: {
      email, name, role, plan, passwordHash: await argon2.hash(password), locale: 'bn',
      profile: { create: { religionCode: 'ISLAM', professionCode: role === 'USER' ? 'STUDENT' : 'OFFICE', onboardingDone: true, goals: ['Health', 'Faith', 'Study'], surveyDay: 3 } },
    },
  });
  return { user, fresh: true };
}

/** One demo person with a month of believable history, so every screen has something to show. */
async function demoData(userId: string) {
  const today = todayStr();
  const start = addDays(today, -34);
  const pickIds = ['fajr', 'water', 'walk', 'read', 'expense', 'family', 'dhuhr', 'gratitude'].map((x) => `tpl_${x}`);
  const templates = c.taskTemplates.filter((t) => pickIds.includes(t.id));
  const tasks = [];
  for (const t of templates)
    tasks.push(await db.userTask.create({ data: { userId, templateId: t.id, title: t.title, category: t.category as any, timeOfDay: t.timeOfDay as any, time: t.time, weight: t.defaultWeight, icon: t.icon, startDate: toDate(start) } }));
  const days = new DayService(db as any, new Features(db as any));
  for (let i = 34; i >= 0; i--) {
    const date = addDays(today, -i);
    const restDay = i > 12 && rnd() < 0.2;
    for (const t of tasks) {
      const done = i === 0 ? ['tpl_fajr', 'tpl_water', 'tpl_walk'].includes(t.templateId!) : !restDay && (i < 13 ? t.weight >= 6 || rnd() < 0.7 : rnd() < 0.75);
      if (done) await db.taskLog.create({ data: { userId, userTaskId: t.id, date: toDate(date), status: 'DONE', points: t.weight } });
    }
    await days.recompute(userId, date);
    if (i > 0) await db.daySummary.update({ where: { userId_date: { userId, date: toDate(date) } }, data: { closed: true } });
    await db.waterLog.create({ data: { userId, date: toDate(date), glasses: i === 0 ? 5 : 4 + Math.floor(rnd() * 5) } });
    if (i < 14) await db.moodLog.create({ data: { userId, date: toDate(date), mood: 3 + Math.floor(rnd() * 3), note: i === 2 ? 'Good study day' : null } });
    if (i < 8 && i > 0) await db.sleepLog.create({ data: { userId, date: toDate(date), bedTime: '23:15', wakeTime: '05:45', hours: 6.5 + Math.round(rnd() * 10) / 10, quality: 3 + Math.floor(rnd() * 2) } });
    if (dow(date) !== 5 && i < 20) await db.studySession.create({ data: { userId, date: toDate(date), subject: ['Math', 'English', 'Physics'][i % 3], minutes: 25 + Math.floor(rnd() * 3) * 10 } });
    if (i % 2 === 0 && i < 24) await db.workoutLog.create({ data: { userId, date: toDate(date), title: 'Brisk walk', minutes: 20 } });
    // Money: salary on the 1st, small daily spending.
    if (date.endsWith('-01')) await db.transaction.create({ data: { userId, type: 'INCOME', amount: '35000', categoryId: 'cat_salary', note: 'Salary', date: toDate(date) } });
    if (date.endsWith('-02')) await db.transaction.create({ data: { userId, type: 'EXPENSE', amount: '12000', categoryId: 'cat_rent', note: 'House rent', date: toDate(date) } });
    const spends: [string, string, number][] = [['cat_food', 'Groceries', 180], ['cat_transport', 'Rickshaw', 60], ['cat_food', 'Lunch', 120], ['cat_education', 'Books', 350], ['cat_family', 'Gift', 500]];
    const n = 1 + Math.floor(rnd() * 2);
    for (let k = 0; k < n; k++) { const s = spends[Math.floor(rnd() * 3 + (rnd() < 0.08 ? 2 : 0))]; await db.transaction.create({ data: { userId, type: 'EXPENSE', amount: String(s[2] + Math.floor(rnd() * 8) * 10), categoryId: s[0], note: s[1], date: toDate(date) } }); }
  }
  const month = today.slice(0, 7);
  await db.budget.create({ data: { userId, month, income: '35000', lines: [['cat_rent', 12000], ['cat_food', 9000], ['cat_transport', 3000], ['cat_education', 2500], ['cat_family', 2000], ['cat_savings', 5000]].map(([categoryId, amount]) => ({ categoryId, amount })) } });
  await db.bill.createMany({ data: [{ userId, title: 'Electricity', amount: '1450', dueDay: 10 }, { userId, title: 'Internet', amount: '800', dueDay: 5, paidMonth: month }, { userId, title: 'Mobile recharge', amount: '399', dueDay: 20 }] });
  await db.savingsGoal.createMany({ data: [{ userId, title: 'Emergency fund', target: '50000', saved: '18500' }, { userId, title: 'New laptop', target: '65000', saved: '21000' }] });
  await db.shoppingItem.createMany({ data: [['Potato', '2 kg', 'bz_veg', '60', true], ['Onion', '1 kg', 'bz_veg', '90', true], ['Spinach', '2 bunches', 'bz_veg', null, false], ['Rui fish', '1 kg', 'bz_fish', '380', true], ['Chicken', '1 kg', 'bz_fish', null, false], ['Rice', '5 kg', 'bz_rice', '350', true], ['Lentils', '1 kg', 'bz_rice', null, false]].map(([title, qty, group, price, done]) => ({ userId, title: title as string, qty: qty as string, group: group as string, price: price as string | null, done: done as boolean })) });
  await db.note.createMany({ data: [{ userId, title: 'Ideas for Friday', body: 'Visit grandparents. Buy fruit on the way.' }, { userId, title: 'Exam plan', body: 'Math: chapters 4 to 6. English: essay practice. Physics: revise formulas.' }, { userId, title: 'Books to read', body: 'Atomic Habits. Himu series.' }] });
  await db.todo.createMany({ data: [{ userId, title: 'Pay electricity bill', dueDate: toDate(addDays(today, 2)) }, { userId, title: 'Submit assignment', dueDate: toDate(addDays(today, 1)), countsToScore: true }, { userId, title: 'Call the tailor', done: true }] });
  await db.goal.createMany({ data: [{ userId, scope: 'MONTH', title: 'Walk on 20 days', icon: 'footprints', target: 20, progress: 14, unit: 'days' }, { userId, scope: 'MONTH', title: 'Finish 2 books', icon: 'book', target: 2, progress: 1, unit: 'books' }, { userId, scope: 'MONTH', title: 'Save ৳ 5,000', icon: 'wallet', target: 5000, progress: 3200, unit: '৳' }, { userId, scope: 'YEAR', title: 'Learn basic spoken English', icon: 'sparkles', target: 12, progress: 4, unit: 'months' }] });
  await db.importantDate.createMany({ data: [{ userId, title: l('Ma’s birthday', 'মায়ের জন্মদিন'), date: toDate(today), greeting: 'Happy birthday, Ma. Thank you for everything.' }, { userId, title: l('Wedding anniversary', 'বিবাহবার্ষিকী'), date: toDate(addDays(today, 13)) }, { userId, title: l('Rafi’s birthday', 'রাফির জন্মদিন'), date: toDate(addDays(today, 32)) }] });
  for (const [slot, title] of [['BREAKFAST', 'Paratha, egg'], ['LUNCH', 'Rice, fish, dal'], ['DINNER', 'Roti, vegetables']]) await db.meal.create({ data: { userId, date: toDate(today), slot, title } });
  const plan = [['Khichuri', 'Rice, chicken', 'Roti, dal'], ['Bread, banana', 'Rice, vegetables, dal', 'Fish curry'], ['Paratha, egg', 'Rice, fish', 'Roti, vegetables']];
  for (let i = 0; i < plan.length; i++) for (let s = 0; s < 3; s++) await db.meal.create({ data: { userId, date: toDate(addDays(today, i + 1)), slot: ['BREAKFAST', 'LUNCH', 'DINNER'][s], title: plan[i][s], planned: true } });
  await db.notification.createMany({ data: [
    { userId, kind: 'REMINDER', title: l('Dhuhr in 10 minutes', '১০ মিনিট পর যোহর'), body: l('Take a short break and get ready.', 'ছোট একটি বিরতি নিয়ে প্রস্তুত হোন।') },
    { userId, kind: 'COMPANION', title: l('Your week is ready', 'আপনার সপ্তাহ প্রস্তুত'), body: l('Two minutes to look back on your week.', 'সপ্তাহটা ফিরে দেখতে দুই মিনিট।') },
    { userId, kind: 'BILL', title: l('Electricity bill due on the 10th', '১০ তারিখে বিদ্যুৎ বিল'), body: l('৳ 1,450. Tap to mark as paid.', '৳ ১,৪৫০। পরিশোধ হলে চিহ্ন দিন।'), readAt: new Date() },
  ] });
  await db.programEnrollment.create({ data: { userId, programId: 'prg_morning-walk', startDate: toDate(addDays(today, -8)), days: ['SA', 'SU', 'MO', 'WE', 'TH'], minutes: 20 } });
  await db.surveyAnswer.createMany({ data: [{ userId, questionId: 'sq_1', value: '05:30' }, { userId, questionId: 'sq_2', value: 6 }] });
  await db.userAchievement.createMany({ data: ['FIRST_TASK', 'STREAK_3', 'STREAK_7', 'PERFECT_DAY'].map((code) => ({ userId, code })), skipDuplicates: true });
  await db.aiMessage.createMany({ data: [{ userId, role: 'user', content: 'আজ কী দিয়ে শুরু করব?' }, { userId, role: 'assistant', content: 'রাফি, আজ “যোহরের নামাজ” দিয়ে শুরু করুন। ছোট কাজ, শেষ হলে পরেরটি সহজ লাগবে।' }] });
}

async function main() {
  await content();
  await phase2Content(db);
  await phase3Content(db);
  await phase3Progression(db);
  await phase4Content(db);
  await seedOnboarding(db);
  await seedHealth(db);
  await seedMeds(db as any);
  await seedPregnancy(db as any);
  await seedStories(db as any);
  await seedReadingPlans(db as any);
  await phase3Quran(db);
  await phase3Tafsir(db);
  await phase3Cycle(db);
  await phase3Family(db);
  await phase3Kids(db);
  await phase3Parent(db);
  await phase3Billing(db);
  await phase3Meds(db);
  await phase3Faith(db);
  await phase3Locales(db);
  // Test accounts are only created when their passwords are supplied through the environment.
  const adminPass = process.env.ADMIN_PASSWORD;
  const demoPass = process.env.DEMO_PASSWORD;
  if (!adminPass || !demoPass) { console.log('Seed finished. Content upserted; no test accounts (ADMIN_PASSWORD and DEMO_PASSWORD not set).'); return; }
  await account(process.env.ADMIN_EMAIL ?? 'admin@dayscore.app', 'DayScore Admin', adminPass, 'SUPER_ADMIN', 'PREMIUM');
  await phase3Accounts(db, process.env.REVIEWER_PASSWORD ?? adminPass);
  await phase3Billing(db);
  const demo = await account(process.env.DEMO_EMAIL ?? 'demo@dayscore.app', 'Rafi Ahmed', demoPass, 'USER');
  if (demo.fresh) await demoData(demo.user.id);
  await phase2Demo(db, demo.user.id);
  await phase3FamilyDemo(db, demo.user.id);
  await phase3KidsDemo(db, demo.user.id);
  await phase3ParentDemo(db, demo.user.id);
  await phase3BillingDemo(db, demo.user.id);
  await phase3MedsDemo(db, demo.user.id);
  await phase3FaithDemo(db, demo.user.id);
  await redesignDemo(db, demo.user.id);
  // Demo tasks made before anchors existed: give them their anchors once, so prayers show at the real time (K.2).
  if (await db.userTask.count({ where: { userId: demo.user.id, anchor: null } })) await rebuildPlan(db, demo.user.id);
  for (const u of await db.user.findMany({ where: { inviteCode: null }, select: { id: true } })) await db.user.update({ where: { id: u.id }, data: { inviteCode: inviteCode() } }).catch(() => undefined);
  console.log(`Seed finished. Content upserted; demo user ${demo.fresh ? 'created with history' : 'already present'}.`);
}

main().then(() => db.$disconnect()).catch(async (e) => { console.error(e); await db.$disconnect(); process.exit(1); });

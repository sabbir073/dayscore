import { Features } from '../features';
/** Phase 2 content and demo data. Content is created once and then left alone, so admin edits survive redeploys (SEED_UPDATE=1 overwrites). */
import * as argon2 from 'argon2';
import { randomBytes } from 'crypto';
import { addDays, l, toDate, todayStr } from '../common';
import { DayService } from '../days';
import { activities } from './p2/activities';
import { conditionRules, conditions, duas, festivals, gymExercises, readingPlans, safetySheet, surahs, ayahs } from './p2/health-faith';
import { dishes, foods } from './p2/foods';
import * as life from './p2/life';
import { fitnessLines } from './p2/lifepack-motivation';
import { programs2, routines } from './p2/routines';

const UPDATE = process.env.SEED_UPDATE === '1';

export const flags2 = [
  ['circles', 'Friends, circles and circle chat', 'Everyone', true], ['leaderboard', 'Leaderboards and badges', 'Everyone', true], ['guided_player', 'Guided activity player', 'Everyone', true],
  ['fitness_v2', 'Steps, runs, gym log and exercise library', 'Everyone', true], ['faith_v2', 'Quran reader, duas, reading plans, festivals', 'Everyone', true], ['nutrition', 'Food library, food log and meal plans', 'Everyone', true],
  ['health_profile', 'Health profile and safe personalisation', 'Everyone', true], ['finance_v2', 'Accounts, debts, zakat and savings goals', 'Everyone', true], ['life_os', 'Life areas, people, trips, bazar and reminders', 'Everyone', true],
  ['share_cards', 'Share cards and invite links', 'Everyone', true], ['ads', 'Ads for free users (AdMob, Google test ads until real ids are set)', 'Free users after week 1', true], ['referral_rewards', 'Premium days for referrals', 'Everyone', true],
].map(([key, description, audience, enabled]) => ({ key: key as string, description: description as string, audience: audience as string, enabled: enabled as boolean }));

/** Google's public TEST ad units. Replace them in admin (App settings > ads > units) with the real AdMob ids before going live. */
export const ADS_TEST_UNITS = {
  test: true,
  android: { banner: 'ca-app-pub-3940256099942544/9214589741', rewarded: 'ca-app-pub-3940256099942544/5224354917' },
  ios: { banner: 'ca-app-pub-3940256099942544/2435281174', rewarded: 'ca-app-pub-3940256099942544/1712485313' },
};

export const config2: Record<string, unknown> = {
  social: { nudgesPerDay: 3, circleMax: 30, circlesPerUser: 5, chatMax: 500, buddyChangeDays: 7 },
  board: { minDays: 3, minScore: 0, windows: ['WEEK', 'MONTH'] },
  referral: { qualifyDays: 3, rewardDays: 7, monthlyCap: 10 },
  ads: { maxPerDay: 3, firstDays: 7, rewardedMax: 2, placements: ['HOME_BANNER', 'PROGRESS_NATIVE', 'REWARDED_STREAK'], units: ADS_TEST_UNITS },
  // Turn quranTranslation on in admin once a scholar has checked the Bangla and English meanings.
  review: { quranTranslation: false },
  // Household measures people say, in grams (Part 9.1 portion vocabulary).
  portionWords: [
    { key: 'muttho', label: { en: '1 handful', bn: '১ মুঠো' }, grams: 30 }, { key: 'cup', label: { en: '1 cup', bn: '১ কাপ' }, grams: 150 },
    { key: 'bati', label: { en: '1 bowl', bn: '১ বাটি' }, grams: 200 }, { key: 'plate', label: { en: '1 plate', bn: '১ প্লেট' }, grams: 250 },
    { key: 'piece', label: { en: '1 piece', bn: '১ পিস' }, grams: 60 }, { key: 'cha-chamoch', label: { en: '1 teaspoon', bn: '১ চা-চামচ' }, grams: 5 },
    { key: 'tebil-chamoch', label: { en: '1 tablespoon', bn: '১ টেবিল-চামচ' }, grams: 15 }, { key: 'glass', label: { en: '1 glass', bn: '১ গ্লাস' }, grams: 250 },
    { key: 'hata', label: { en: '1 ladle', bn: '১ হাতা' }, grams: 100 }, { key: 'chimti', label: { en: '1 pinch', bn: '১ চিমটি' }, grams: 1 },
  ],
  fitnessLines,
  nutrition: { kcalFloorWomen: 1200, kcalFloorMen: 1500, maxDeficit: 500 },
  zakat: { nisabGoldGram: 87.48, nisabSilverGram: 612.36, goldPricePerGram: 14000, silverPricePerGram: 170, rate: 0.025 },
  conditions, safety: safetySheet, savingsPresets: life.savingsPresets, occasionPresets: life.occasionPresets, routineQuiz: life.routineQuiz, identitySuggestions: life.identitySuggestions.map(([area, en, bn]) => ({ area, text: l(en, bn) })),
};

async function put(db: any, model: string, key: string, rows: Record<string, any>[]) {
  for (const row of rows) await db[model].upsert({ where: { [key]: row[key] }, create: row, update: UPDATE ? row : {} });
}

export async function phase2Content(db: any) {
  await put(db, 'featureFlag', 'key', flags2);
  for (const [key, value] of Object.entries(config2)) await db.appConfig.upsert({ where: { key }, create: { key, value }, update: UPDATE ? { value } : {} });
  // One-time upgrade (Dec 2026): ads go on with Google's test units. Runs only while the ads config has no units yet,
  // so ids or a switch-off set later in admin are never overwritten.
  // One-time upgrade (Dec 2026): new identity suggestions join the list (matched by English text, admin edits kept).
  const idCfg = await db.appConfig.findUnique({ where: { key: 'identitySuggestions' } });
  if (idCfg && Array.isArray(idCfg.value)) {
    const have = new Set((idCfg.value as any[]).map((x) => x?.text?.en));
    const add = (config2.identitySuggestions as any[]).filter((x: any) => !have.has(x.text.en));
    if (add.length) await db.appConfig.update({ where: { key: 'identitySuggestions' }, data: { value: [...(idCfg.value as any[]), ...add] } });
  }
  // One-time upgrade (Dec 2026): short self-care articles get their long versions, unless a reviewer already touched them.
  for (const a of life.articles) {
    const cur = await db.selfCareArticle.findUnique({ where: { id: a.id } });
    const len = String((cur?.body as any)?.en ?? '').split(/\s+/).length;
    if (cur && !cur.reviewedById && len < 250 && a.body.en.split(/\s+/).length > len) await db.selfCareArticle.update({ where: { id: a.id }, data: { body: a.body, minutes: a.minutes, sources: a.sources } });
  }
  // One-time upgrade (Dec 2026): new condition codes join the existing list without touching admin edits.
  const condCfg = await db.appConfig.findUnique({ where: { key: 'conditions' } });
  if (condCfg && Array.isArray(condCfg.value)) {
    const have = new Set((condCfg.value as any[]).map((c) => c.code));
    const missing = conditions.filter((c) => !have.has(c.code));
    if (missing.length) await db.appConfig.update({ where: { key: 'conditions' }, data: { value: [...(condCfg.value as any[]), ...missing] } });
  }
  const ads = await db.appConfig.findUnique({ where: { key: 'ads' } });
  if (ads && !(ads.value as any)?.units) {
    await db.appConfig.update({ where: { key: 'ads' }, data: { value: { ...(ads.value as object), units: ADS_TEST_UNITS } } });
    await db.featureFlag.update({ where: { key: 'ads' }, data: { enabled: true, audience: 'Free users after week 1' } });
  }
  await put(db, 'area', 'code', life.areas);
  await put(db, 'personaTemplate', 'code', life.personas);
  await put(db, 'listTemplate', 'id', life.listTemplates);
  await put(db, 'bazarStaple', 'id', life.bazarStaples);
  await put(db, 'circleTemplate', 'id', life.circleTemplates);
  await put(db, 'routineTemplate', 'id', life.routineTemplates);
  await put(db, 'achievement', 'code', life.badges);
  await put(db, 'milestoneRule', 'code', life.milestoneRules);
  await put(db, 'messageTemplate', 'id', life.coachMessages);
  await put(db, 'quote', 'id', life.quotes);
  await put(db, 'selfCareArticle', 'id', life.articles);
  await put(db, 'shareCardTemplate', 'id', life.shareTemplates);
  await put(db, 'activityItem', 'slug', activities);
  for (const { steps, ...r } of routines) {
    const found = await db.guidedRoutine.findUnique({ where: { slug: r.slug } });
    if (found && !UPDATE) continue;
    if (found) { await db.routineStep.deleteMany({ where: { routineId: found.id } }); await db.guidedRoutine.update({ where: { id: found.id }, data: r }); }
    const id = found?.id ?? (await db.guidedRoutine.create({ data: r })).id;
    await db.routineStep.createMany({ data: steps.map((s, i) => ({ ...s, routineId: id, order: i })) });
  }
  await put(db, 'program', 'id', programs2);
  await put(db, 'foodItem', 'id', foods);
  await put(db, 'dish', 'id', dishes);
  await put(db, 'conditionRule', 'id', conditionRules);
  await put(db, 'gymExercise', 'slug', gymExercises);
  await put(db, 'quranSurah', 'number', surahs);
  await put(db, 'quranAyah', 'id', ayahs);
  await put(db, 'readingPlan', 'id', readingPlans);
  await put(db, 'dua', 'id', duas);
  await put(db, 'festival', 'id', festivals);
  // Life areas for Phase 1 tasks (one-time backfill, harmless to repeat).
  for (const [cat, area] of Object.entries(life.CATEGORY_AREA)) await db.userTask.updateMany({ where: { category: cat, areaId: null }, data: { areaId: area } });
}

export function inviteCode() { return randomBytes(4).toString('hex').slice(0, 6).toUpperCase(); }

/** Friends, a circle and a little Phase 2 history for the demo person. Runs once (skips when the demo already has a circle). */
export async function phase2Demo(db: any, userId: string) {
  if (await db.circleMember.findFirst({ where: { userId } })) return;
  const today = todayStr();
  await db.user.update({ where: { id: userId }, data: { inviteCode: (await db.user.findUnique({ where: { id: userId } })).inviteCode ?? 'RAFI24', personaCode: 'STUDENT', areasOn: ['FAITH', 'HEALTH', 'FITNESS', 'MONEY', 'WORK', 'PEOPLE'], alias: 'Rafi A.', district: 'Dhaka' } });
  const hash = await argon2.hash(randomBytes(24).toString('hex'));
  const friends: any[] = [];
  for (const [name, email, district] of [['Nusrat Jahan', 'nusrat@demo.dayscore.app', 'Dhaka'], ['Tanvir Hasan', 'tanvir@demo.dayscore.app', 'Chattogram'], ['Mim Akter', 'mim@demo.dayscore.app', 'Sylhet'], ['Sabbir Rahman', 'sabbir@demo.dayscore.app', 'Rajshahi']]) {
    const u = (await db.user.findUnique({ where: { email } })) ?? (await db.user.create({ data: { email, name, passwordHash: hash, locale: 'bn', inviteCode: inviteCode(), district, alias: name.split(' ')[0], profile: { create: { religionCode: 'ISLAM', professionCode: 'STUDENT', onboardingDone: true } } } }));
    friends.push(u);
  }
  for (const f of friends.slice(0, 3)) {
    await db.friendship.upsert({ where: { userId_friendId: { userId, friendId: f.id } }, create: { userId, friendId: f.id, status: 'ACCEPTED' }, update: {} });
    await db.friendship.upsert({ where: { userId_friendId: { userId: f.id, friendId: userId } }, create: { userId: f.id, friendId: userId, status: 'ACCEPTED' }, update: {} });
  }
  await db.friendship.upsert({ where: { userId_friendId: { userId: friends[3].id, friendId: userId } }, create: { userId: friends[3].id, friendId: userId, status: 'PENDING' }, update: {} });
  await db.referral.upsert({ where: { inviteeId: friends[0].id }, create: { inviterId: userId, inviteeId: friends[0].id, source: 'CODE', qualifiedAt: new Date() }, update: {} });

  // A circle from the fitness template with the demo as leader, published so everyone has the circle tasks.
  const tpl = life.circleTemplates[0];
  const circle = await db.circle.create({ data: { code: 'FIT21A', name: 'Morning Movers', emoji: tpl.emoji, purpose: tpl.purpose, target: tpl.target, leaderId: userId, pinned: 'Walk together on Friday at 7?' } });
  const members = [userId, ...friends.slice(0, 3).map((f) => f.id)];
  for (const [i, uid] of members.entries()) await db.circleMember.create({ data: { circleId: circle.id, userId: uid, role: i === 0 ? 'LEADER' : 'MEMBER', buddyId: i === 0 ? friends[0].id : i === 1 ? userId : null } });
  await db.friendship.update({ where: { userId_friendId: { userId, friendId: friends[0].id } }, data: { buddy: true, buddyCircleId: circle.id, buddySince: new Date() } });
  const plan = await db.circlePlan.create({ data: { circleId: circle.id, version: 1, publishedAt: new Date() } });
  const days = new DayService(db, new Features(db));
  const blocks = [];
  for (const [i, b] of tpl.blocks.entries()) blocks.push(await db.planBlock.create({ data: { planId: plan.id, weekdays: [], startMin: b.startMin, type: b.type, title: b.title, icon: b.icon, routineId: b.routineId, weight: b.weight, order: i } }));
  const start = addDays(today, -13);
  let n = 7;
  const rnd = () => ((n = (n * 1103515245 + 12345) >>> 0) / 2 ** 32);
  for (const uid of members) {
    const tasks = [];
    for (const b of blocks) {
      const hh = String(Math.floor(b.startMin / 60)).padStart(2, '0');
      const mm = String(b.startMin % 60).padStart(2, '0');
      tasks.push(await db.userTask.create({ data: { userId: uid, title: b.title, timeOfDay: b.startMin < 720 ? 'MORNING' : b.startMin < 1020 ? 'AFTERNOON' : 'EVENING', category: b.type === 'EXERCISE' || b.type === 'STEPS' ? 'FITNESS' : b.type === 'WATER' ? 'FOOD' : 'SLEEP', time: `${hh}:${mm}`, weight: b.weight, icon: b.icon, areaId: b.type === 'WAKE' ? 'HEALTH' : 'FITNESS', circleId: circle.id, planBlockId: b.id, routineId: b.routineId, startDate: toDate(start) } }));
    }
    if (uid === userId) continue; // the demo keeps its own history from the Phase 1 seed
    const base = [{ title: l('Fajr prayer', 'ফজরের নামাজ'), category: 'FAITH', w: 10, icon: 'moon', area: 'FAITH' }, { title: l('Read 20 minutes', '২০ মিনিট পড়া'), category: 'STUDY', w: 6, icon: 'book', area: 'WORK' }];
    for (const b of base) tasks.push(await db.userTask.create({ data: { userId: uid, title: b.title, category: b.category, weight: b.w, icon: b.icon, areaId: b.area, startDate: toDate(start) } }));
    const skill = 0.55 + rnd() * 0.35;
    for (let i = 13; i >= 0; i--) {
      const date = addDays(today, -i);
      for (const t of tasks) if (rnd() < (i > 0 ? skill : skill / 2)) await db.taskLog.create({ data: { userId: uid, userTaskId: t.id, date: toDate(date), status: 'DONE', points: t.weight } });
      await days.recompute(uid, date);
    }
  }
  for (const [uid, body, kind] of [[userId, 'Welcome everyone! Let’s do 21 days together.', 'TEXT'], [friends[0].id, 'In! Walking at 6 tomorrow.', 'TEXT'], [friends[1].id, 'Did the 7-minute workout 💪', 'TEXT'], [userId, '', 'NUDGE'], [friends[2].id, 'Water is my weak spot 😅', 'TEXT']] as [string, string, string][])
    await db.circleMessage.create({ data: { circleId: circle.id, userId: uid, body, kind, targetUserId: kind === 'NUDGE' ? friends[2].id : null } });

  // Guided sessions, steps, a run, gym and food logs.
  const rt = await db.guidedRoutine.findMany({ where: { slug: { in: ['full-body-7-beginner', 'morning-mobility', 'calm-breathing', 'salah-fajr-practice'] } } });
  for (let i = 12; i >= 1; i--) {
    const r = rt[i % rt.length];
    if (!r || i % 3 === 0) continue;
    await db.activitySession.create({ data: { userId, routineId: r.id, date: toDate(addDays(today, -i)), endedAt: new Date(), stepsDone: 8, stepsTotal: 8, minutes: r.durationMin, feedback: ['JUST_RIGHT', 'TOO_EASY', 'JUST_RIGHT'][i % 3], caloriesEst: r.type === 'EXERCISE' ? r.durationMin * 6 : null } });
  }
  for (let i = 13; i >= 0; i--) await db.stepDay.upsert({ where: { userId_date: { userId, date: toDate(addDays(today, -i)) } }, create: { userId, date: toDate(addDays(today, -i)), steps: i === 0 ? 3400 : 4200 + Math.floor(rnd() * 5200), distanceM: 0, goal: 6000 }, update: {} });
  await db.runSession.create({ data: { userId, date: toDate(addDays(today, -2)), durationSec: 1260, distanceM: 2850, avgPaceSec: 442, splits: [430, 445, 452], caloriesEst: 190, planCode: 'first-5k' } });
  const squat = await db.gymExercise.findUnique({ where: { slug: 'goblet-squat' } });
  if (squat) for (const [d, w] of [[-6, 12], [-3, 14]]) await db.gymLog.create({ data: { userId, exerciseId: squat.id, date: toDate(addDays(today, d)), sets: [{ reps: 10, kg: w }, { reps: 10, kg: w }, { reps: 8, kg: w }], oneRm: Math.round(w * (1 + 10 / 30) * 10) / 10 } });
  for (const [slot, id, title, grams, kcal] of [['BREAKFAST', 'atta-roti', 'Roti', 120, 310], ['LUNCH', 'dish:machh-bhat', 'Fish curry with rice', 380, 560]] as [string, string, string, number, number][])
    await db.foodLog.create({ data: { userId, date: toDate(today), slot, foodItemId: id.startsWith('dish:') ? null : (await db.foodItem.findUnique({ where: { id } })) ? id : null, dishId: id.startsWith('dish:') ? id.slice(5) : null, title, grams, kcal } });
  await db.healthProfile.upsert({ where: { userId }, create: { userId, ageBand: '18_29', sex: 'MALE', heightCm: 170, weightKg: 66, activity: 'LIGHT', goal: 'FITNESS', canFast: true, consentAt: new Date() }, update: {} });
  for (const [kind, value, value2, d] of [['WEIGHT', 66.4, null, -10], ['WEIGHT', 66.0, null, -3], ['BP', 126, 82, -6], ['BP', 122, 80, -5], ['BP', 128, 84, -4], ['BP', 124, 81, -3], ['BP', 121, 79, -2], ['BP', 119, 78, -1], ['BP', 120, 80, 0], ['SUGAR', 5.6, null, -1], ['HR', 72, null, 0]] as [string, number, number | null, number][]) await db.vitalLog.create({ data: { userId, date: toDate(addDays(today, d)), kind, value, value2 } });

  // Faith v2.
  await db.userReadingPlan.create({ data: { userId, planId: 'quran-page-a-day', dayIndex: 23, lastAt: new Date(addDays(today, -1)) } });
  await db.quranBookmark.create({ data: { userId, surah: 112, ayah: 1 } });

  // Motivation.
  for (const [i, text] of ['I am someone who prays Fajr.', 'I move my body, even on busy days.'].entries()) await db.identityStatement.create({ data: { userId, text, area: i ? 'FITNESS' : 'FAITH', order: i } });

  // Finance v2: accounts, a transfer, debts, a goal deposit, recurring, an occasion budget.
  const cash = await db.account.create({ data: { userId, name: 'Cash', kind: 'CASH', opening: '2500' } });
  const bkash = await db.account.create({ data: { userId, name: 'bKash', kind: 'MOBILE', opening: '4000' } });
  await db.account.create({ data: { userId, name: 'Bank (DBBL)', kind: 'BANK', opening: '22000' } });
  await db.transaction.updateMany({ where: { userId, accountId: null }, data: { accountId: cash.id } });
  await db.transaction.create({ data: { userId, type: 'TRANSFER', amount: '1000', accountId: bkash.id, toAccountId: cash.id, fee: '18.5', note: 'Cash out', date: toDate(addDays(today, -4)) } });
  const debt = await db.debt.create({ data: { userId, direction: 'LENT', person: 'Tanvir', amount: '2000', dueDate: toDate(addDays(today, 10)), note: 'For books' } });
  await db.debtPayment.create({ data: { debtId: debt.id, amount: '500', date: toDate(addDays(today, -2)) } });
  await db.debt.create({ data: { userId, direction: 'BORROWED', person: 'Uncle', amount: '5000', dueDate: toDate(addDays(today, 30)) } });
  const goal = await db.savingsGoal.findFirst({ where: { userId } });
  if (goal) await db.savingsDeposit.create({ data: { userId, goalId: goal.id, amount: '1500', date: toDate(addDays(today, -6)) } });
  await db.recurringRule.create({ data: { userId, title: 'House rent', amount: '12000', categoryId: 'cat_rent', accountId: cash.id, day: 2, nextDate: toDate(`${addDays(today, 31).slice(0, 7)}-02`) } });
  await db.occasionBudget.create({ data: { userId, occasion: 'WINTER', title: 'Winter clothes', amount: '4000', startDate: toDate(today), endDate: toDate(addDays(today, 30)) } });

  // Life OS.
  const ma = await db.person.create({ data: { userId, name: 'Ma', relation: 'PARENT', phone: '', city: 'Cumilla', lastContact: toDate(addDays(today, -5)), callEvery: 3 } });
  await db.person.create({ data: { userId, name: 'Nusrat', relation: 'FRIEND', lastContact: toDate(addDays(today, -1)) } });
  await db.importantDate.updateMany({ where: { userId, title: { path: ['en'], equals: 'Ma’s birthday' } }, data: { personId: ma.id, giftBudget: '1500' } });
  const trip = await db.trip.create({ data: { userId, destination: 'Cox’s Bazar', purpose: 'HOLIDAY', startDate: toDate(addDays(today, 18)), endDate: toDate(addDays(today, 21)), budget: '15000' } });
  for (const [i, it] of (life.listTemplates.find((x) => x.id === 'pack-holiday')!.items as any[]).entries()) await db.tripItem.create({ data: { tripId: trip.id, title: it.title.en, sortOrder: i, done: i < 2 } });
  for (const [area, kind, title, days] of [['HEALTH', 'WATER', 'Drink water', []], ['HEALTH', 'MEDICINE', 'Vitamin D', ['FR']], ['HOME', 'CHORE', 'Change the water filter', ['SA']]] as [string, string, string, string[]][]) await db.reminder.create({ data: { userId, area, kind, title, days } });
  const month = today.slice(0, 7);
  const bp = await db.bazarPlan.create({ data: { userId, month, familySize: 3, budget: '9000' } });
  for (const [i, s] of life.bazarStaples.slice(0, 12).entries()) await db.bazarItem.create({ data: { planId: bp.id, stapleId: s.id, name: s.name.en, qty: Math.round(s.perPerson * 3 * 100) / 100, unit: s.unit, run: s.run, price: Math.round(s.pricePerUnit * s.perPerson * 3), done: i < 4, sortOrder: i } });
  await db.userAchievement.createMany({ data: ['FRIEND_1', 'CIRCLE_JOIN', 'CIRCLE_LEAD', 'SESSION_1'].map((code) => ({ userId, code })), skipDuplicates: true });
}

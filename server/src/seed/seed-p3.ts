/** Phase 3 content and accounts. Registry rows are created once (admin edits survive redeploys). */
import { cycleCoach, cycleGentleRoutine, cycleRules, cycleSymptoms } from './p3/cycle';
import { allowancePresets, familyCategories, familyCoach, familyTemplates } from './p3/family';
import { enc } from '../sealed';
import { activityIdeas, alertRules, milestones, vaccines } from './p3/kids';
import { brushItems, brushRoutine, kidVoice, planTemplates, rewardIdeas, stickers } from './p3/parent';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import * as argon2 from 'argon2';
import { presets, registry } from './p3/registry';
import { animationFor } from './p3/poses';
import { ceilingRules, chains, habitTracks } from './p3/progression';
import { visitQuestions } from './p3/meds';
import { smsPatterns } from './p3/sms';
import { pilgrimageChecklist, pilgrimageDuas, pilgrimageRites, pilgrimageSources } from './p3/pilgrimage';

/**
 * Phase 3 keys the owner wants ON once their milestone is built (decision 2026-12-09). Each key is switched on once,
 * recorded in AppConfig `p3.switchedOn`, so a later admin OFF is never undone by a redeploy.
 * Keys that need outside accounts (Play Billing, App Store, gateways, drug interactions, iOS, Apple Health) are not listed: they stay OFF until keys exist.
 */
export const BUILT: string[] = [
  'popups', 'loop.pushBackup', 'loop.liveActivity', 'home.festival', 'home.voiceEntry',
  'faith.stories', 'faith.wisdom', 'money.ownLists',
  'pregnancy', 'pregnancy.kicks', 'pregnancy.contractions', 'pregnancy.visits', 'pregnancy.plan', 'pregnancy.labour', 'pregnancy.family', 'pregnancy.familyAlerts', 'pregnancy.baby',
  'area.platform', 'area.progression', 'growth.experiments',
  // M37 guided player v3 and progression journey
  'programs.player.demoAnimation', 'programs.player.repCounter', 'programs.player.autoRest', 'programs.player.autoNext', 'programs.player.voiceCount',
  'programs.progression', 'programs.progression.startTest', 'programs.progression.retest', 'programs.progression.maintain', 'programs.journeyScreen',
  'progression.walking', 'progression.quran', 'progression.study', 'progression.water', 'progression.saving', 'progression.sleep', 'progression.kidsReading', 'progression.strength',
  'platform.a11y.reducedMotion',
  // M29 Quran CMS (tajweed colours stay off until a tajweed source is reviewed)
  'faith.quran.wordByWord', 'faith.quran.tafsir', 'faith.quran.hifz', 'faith.quran.report', 'faith.quran.mushaf', 'faith.quran.search', 'faith.quran.audio',
  // M30 cycle-aware wellness (the person still turns it on herself; off by default per user)
  'health.cycle', 'health.cycle.plans', 'health.cycle.faith',
  // M31 family hub and joint budget (monetization.familyPlan stays off until payments have keys)
  'area.family', 'family.group', 'family.wallets', 'family.budgets', 'family.bills', 'family.goals', 'family.contributions', 'family.pocketMoney', 'family.requests', 'family.routines', 'family.bazar',
  // M32 child growth, vaccines and development
  'area.kids', 'kids.profiles', 'kids.growth', 'kids.vaccines', 'kids.milestones',
  // M38 parent controls and Kid Mode
  'kids.parentControls', 'kids.kidMode', 'kids.childPlans', 'kids.proof', 'kids.stars', 'kids.rewards', 'kids.praise', 'kids.homework', 'kids.readingLog', 'kids.teenLink',
  // M33 payments and institutions. Gateways and stores stay OFF by themselves until their keys are saved (GATED);
  // monetization.familyPlan stays off until a payment method works, so no family is limited without a way to pay.
  'monetization.gateways', 'monetization.gateways.bkash', 'monetization.gateways.nagad', 'monetization.gateways.sslcommerz', 'monetization.playBilling', 'monetization.appStore',
  'monetization.promoCodes', 'monetization.b2bSeats', 'platform.institutions',
  // M34 medicine assistant v2 and SMS import (interaction warnings stay OFF by themselves until a licensed source is connected)
  'health.medicines', 'health.caregiver', 'health.prescriptions', 'health.refills', 'health.doctorVisits', 'health.interactions', 'money.smsImport',
  // M35 media and faith completions (food photo stays OFF by itself until the AI key is saved)
  'fitness.videos', 'social.circles.chatPhotos', 'food.photo', 'faith.hajjUmrah', 'faith.qadaPrayer',
  // M36 privacy center, accessibility pack, extra languages and experiments. iOS and Apple Health stay OFF until an
  // iPhone build has passed TestFlight (the code is in the app; nobody has run it on a device yet).
  'platform.privacyCenter', 'platform.a11y', 'platform.a11y.largeText', 'platform.a11y.highContrast', 'platform.a11y.voiceFirst', 'platform.a11y.reducedMotion',
  'platform.languages', 'platform.languages.hi', 'platform.languages.ur', 'growth.experiments',
];

export async function phase3Content(db: any) {
  const legacy = new Map<string, boolean>((await db.featureFlag.findMany({ where: { level: null } })).map((f: any) => [f.key, f.enabled]));
  for (const r of registry) {
    const { legacyKey, ...row } = r;
    // First deploy: a legacy Phase 1-2 flag that was off keeps its key off, so nothing a user sees changes.
    const state = legacyKey && legacy.has(legacyKey) && legacy.get(legacyKey) === false ? 'OFF' : row.state;
    await db.featureFlag.upsert({
      where: { key: r.key },
      create: { ...row, legacyKey, state, enabled: state === 'ON', audience: 'Everyone', updatedBy: 'seed', reason: 'Registry seed (Phase 3 M28)' },
      // Structure (names, tree, core) follows the code; states and rollout stay as admin left them.
      update: { parentKey: row.parentKey, level: row.level, nameEn: row.nameEn, nameBn: row.nameBn, phase: row.phase, isCore: row.isCore, requiresTwoPersonApproval: row.requiresTwoPersonApproval, legacyKey },
    });
  }
  for (const p of presets) await db.featurePreset.upsert({ where: { id: p.id }, create: p, update: { name: p.name, description: p.description } });
  const done = await db.appConfig.findUnique({ where: { key: 'p3.switchedOn' } });
  const seen = new Set<string>((done?.value as string[]) ?? []);
  const fresh = BUILT.filter((k) => !seen.has(k));
  if (fresh.length) {
    await db.featureFlag.updateMany({ where: { key: { in: fresh } }, data: { state: 'ON', enabled: true, updatedBy: 'seed', reason: 'Milestone built; owner chose ON once built' } });
    await db.featureFlagAudit.createMany({ data: fresh.map((key) => ({ key, action: 'CHANGE', after: { state: 'ON' }, reason: 'Milestone built; owner chose ON once built', actorId: 'seed' })) });
    await db.appConfig.upsert({ where: { key: 'p3.switchedOn' }, create: { key: 'p3.switchedOn', value: [...seen, ...fresh] }, update: { value: [...seen, ...fresh] } });
  }
}

/** Reviewer logins and a second super admin, so the owner can approve reviewer-gated content and core switches (decision 2026-12-09). */
export async function phase3Accounts(db: any, password: string) {
  const people: [string, string, string][] = [
    [process.env.ADMIN2_EMAIL ?? 'admin2@dayscore.app', 'Second Admin', 'SUPER_ADMIN'],
    [process.env.FAITH_REVIEWER_EMAIL ?? 'faith@dayscore.app', 'Faith Reviewer', 'REVIEWER_FAITH'],
    [process.env.MEDICAL_REVIEWER_EMAIL ?? 'medical@dayscore.app', 'Medical Reviewer', 'REVIEWER_MEDICAL'],
  ];
  for (const [email, name, role] of people) {
    if (await db.user.findUnique({ where: { email } })) continue;
    await db.user.create({ data: { email, name, role, plan: 'PREMIUM', passwordHash: await argon2.hash(password), locale: 'bn', profile: { create: { onboardingDone: true } } } });
  }
}

/**
 * M37 content: a pose animation for every exercise and kids item, progression chains, goal ceilings and habit tracks.
 * Create-only so admin edits (angles, tempo, reviewed marks, chain ranges) survive redeploys; SEED_UPDATE=1 overwrites.
 */
export async function phase3Progression(db: any) {
  const over = process.env.SEED_UPDATE === '1';
  const items = await db.activityItem.findMany({ select: { slug: true, kind: true, formCue: true } });
  const have = new Set((await db.poseAnimation.findMany({ select: { itemSlug: true } })).map((a: any) => a.itemSlug));
  for (const it of items) {
    const row = animationFor(it.slug, it.kind, it.formCue);
    if (!have.has(it.slug)) await db.poseAnimation.create({ data: row });
    else if (over) await db.poseAnimation.update({ where: { itemSlug: it.slug }, data: row });
  }
  for (const [i, c] of chains.entries()) {
    const exists = await db.progressionChain.findUnique({ where: { id: c.id } });
    if (exists && !over) continue;
    const data = { name: c.name, family: c.family, testItem: c.testItem, tests: c.chain.tests ?? [], sortOrder: i };
    await db.progressionChain.upsert({ where: { id: c.id }, create: { id: c.id, ...data }, update: data });
    await db.chainStep.deleteMany({ where: { chainId: c.id } });
    await db.chainStep.createMany({ data: c.chain.levels.map((L, order) => ({ chainId: c.id, order, itemSlug: L.item, sets: L.sets, maxSets: L.maxSets, min: L.min, max: L.max, unit: L.unit })) });
  }
  for (const [i, r] of ceilingRules.entries()) {
    const data = { goal: r.goal, name: r.name, ageBands: r.ageBands ?? [], conditions: r.conditions ?? [], ceilings: r.ceilings, weeklyMinutes: r.weeklyMinutes, strengthDays: r.strengthDays, noMaxTests: !!r.noMaxTests, sortOrder: i };
    if (!(await db.goalCeiling.findUnique({ where: { id: r.id } }))) await db.goalCeiling.create({ data: { id: r.id, ...data } });
    else if (over) await db.goalCeiling.update({ where: { id: r.id }, data });
  }
  for (const [i, t] of habitTracks.entries()) {
    const data = { name: t.name, unit: t.unit, grow: t.track.grow, ceiling: t.track.ceiling, seniorCeiling: t.seniorCeiling, startDefault: t.startDefault, direction: t.track.direction ?? 1, featureKey: t.featureKey, note: t.note, sortOrder: i };
    if (!(await db.progressionTrack.findUnique({ where: { id: t.id } }))) await db.progressionTrack.create({ data: { id: t.id, ...data } });
    else if (over) await db.progressionTrack.update({ where: { id: t.id }, data });
  }
  const badges: [string, string, string, string, string][] = [['JOURNEY_LEVEL', 'Next level', 'পরের লেভেল', 'trending-up', 'BRONZE'], ['JOURNEY_GOAL', 'Enough for my goal', 'লক্ষ্যের জন্য যথেষ্ট', 'flag', 'GOLD']];
  for (const [i, [code, en, bn, icon, tier]] of badges.entries()) {
    if (!(await db.achievement.findUnique({ where: { code } }))) await db.achievement.create({ data: { code, title: { en, bn }, icon, tier, kind: 'FITNESS', sortOrder: 900 + i, criteria: { journey: code } } });
  }
}

/** M30: symptom chips, red flags, cycle rules (REVIEW until a medical reviewer approves), coach lines, gentle routine. */
export async function phase3Cycle(db: any) {
  const over = process.env.SEED_UPDATE === '1';
  for (const s of cycleSymptoms) await db.cycleSymptom.upsert({ where: { code: s.code }, create: s, update: over ? s : {} });
  for (const r of cycleRules) if (over || !(await db.cycleRule.findUnique({ where: { id: r.id } }))) await db.cycleRule.upsert({ where: { id: r.id }, create: r, update: r });
  for (const m of cycleCoach) if (over || !(await db.messageTemplate.findUnique({ where: { id: m.id } }))) await db.messageTemplate.upsert({ where: { id: m.id }, create: m, update: m });
  const { r, steps } = cycleGentleRoutine;
  const found = await db.guidedRoutine.findUnique({ where: { slug: r.slug } });
  if (!found || over) {
    if (found) await db.routineStep.deleteMany({ where: { routineId: found.id } });
    const id = found ? (await db.guidedRoutine.update({ where: { id: found.id }, data: r })).id : (await db.guidedRoutine.create({ data: r })).id;
    await db.routineStep.createMany({ data: steps.map((s: any, i: number) => ({ ...s, routineId: id, order: i })) });
  }
}

/** M31 content (create-only; SEED_UPDATE=1 overwrites): family templates, categories, allowance presets, coach lines. */
export async function phase3Family(db: any) {
  const over = process.env.SEED_UPDATE === '1';
  for (const t of familyTemplates) await db.familyTemplate.upsert({ where: { id: t.id }, create: t, update: over ? t : {} });
  for (const [key, value] of [['family.categories', familyCategories], ['family.allowancePresets', allowancePresets]] as const)
    await db.appConfig.upsert({ where: { key }, create: { key, value }, update: over ? { value } : {} });
  for (const m of familyCoach) if (over || !(await db.messageTemplate.findUnique({ where: { id: m.id } }))) await db.messageTemplate.upsert({ where: { id: m.id }, create: m, update: m });
}

/** A 4-person demo family (owner, adult, teen, child profile) with a month of shared money. Runs once. */
export async function phase3FamilyDemo(db: any, userId: string) {
  if (await db.familyMember.findFirst({ where: { userId } })) return;
  const today = new Date().toISOString().slice(0, 10);
  const month = today.slice(0, 7);
  const day = +today.slice(8, 10);
  const D = (n: number) => new Date(`${month}-${String(Math.max(1, Math.min(day, n))).padStart(2, '0')}T00:00:00Z`);
  const nusrat = await db.user.findUnique({ where: { email: 'nusrat@demo.dayscore.app' } });
  const mim = await db.user.findUnique({ where: { email: 'mim@demo.dayscore.app' } });
  if (!nusrat || !mim) return;
  if (await db.familyMember.findFirst({ where: { userId: { in: [nusrat.id, mim.id] }, leftAt: null } })) return;
  const child = (await db.childProfile.findFirst({ where: { parentUserId: userId } })) ?? (await db.childProfile.create({ data: { parentUserId: userId, name: 'আয়ান', birthYear: new Date().getUTCFullYear() - 5 } }));
  const fam = await db.family.create({ data: { code: 'RAFIFM', name: 'আহমেদ পরিবার', emoji: '🏡', ownerId: userId, template: 'nuclear', settings: { adultsManage: true, adultsApprove: false, adultsEditOthers: false, adultRequestOver: null } } });
  const o = await db.familyMember.create({ data: { familyId: fam.id, userId, role: 'OWNER', name: 'Rafi', relation: 'বাবা' } });
  const a = await db.familyMember.create({ data: { familyId: fam.id, userId: nusrat.id, role: 'ADULT', name: 'Nusrat', relation: 'মা' } });
  const t = await db.familyMember.create({ data: { familyId: fam.id, userId: mim.id, role: 'TEEN', name: 'Mim', relation: 'মেয়ে' } });
  const c = await db.familyMember.create({ data: { familyId: fam.id, childId: child.id, role: 'CHILD', name: child.name, relation: 'ছেলে' } });
  const mk = (name: string, kind: string, opening = 0, memberId?: string) => db.familyWallet.create({ data: { familyId: fam.id, name, kind, opening: String(opening), memberId } });
  const cash = await mk('পরিবারের ক্যাশবাক্স', 'CASH', 15000);
  const bank = await mk('যৌথ ব্যাংক', 'BANK', 40000);
  const bkash = await mk('পরিবারের বিকাশ', 'MFS', 3000);
  const tp = await mk('Pocket money', 'POCKET', 0, t.id);
  const cp = await mk('Pocket money', 'POCKET', 0, c.id);
  await db.familyBudget.create({ data: { familyId: fam.id, month, lines: [['bazar', 14000], ['rent', 15000], ['utility', 3500], ['school', 4000], ['health', 2000], ['transport', 2500], ['eid', 2000], ['other', 2000]].map(([cat, amount]) => ({ cat, amount })) } });
  const who = [o, a, t];
  const rows: any[] = [];
  const add = (m: any, w: any, type: string, amount: number, category: string, d: number, note: string, kind = 'NORMAL', toWalletId?: string) => rows.push({ familyId: fam.id, walletId: w?.id ?? null, toWalletId: toWalletId ?? null, memberId: m.id, memberName: m.name, type, amount: String(amount), category, noteEnc: enc(note), date: D(d), kind, split: kind === 'SPLIT' });
  add(o, bank, 'INCOME', 45000, 'contribution', 1, 'বেতন', 'CONTRIBUTION');
  add(a, bank, 'INCOME', 25000, 'contribution', 1, 'বেতন', 'CONTRIBUTION');
  add(o, bkash, 'INCOME', 15000, 'contribution', 3, 'ভাইয়ের পাঠানো টাকা (দুবাই)', 'REMITTANCE');
  add(o, bank, 'EXPENSE', 15000, 'rent', 2, 'বাসা ভাড়া', 'BILL');
  const bz = ['চাল ২৫ কেজি', 'ডাল ও তেল', 'মাছ', 'মুরগি', 'সবজি', 'ডিম', 'দুধ', 'ফল', 'মসলা', 'সবজি', 'মাছ', 'ডিম', 'রুটি ও বিস্কুট'];
  bz.forEach((n, i) => add(who[i % 2], i % 3 ? cash : bkash, 'EXPENSE', [2400, 1100, 900, 650, 300, 180, 420, 350, 280, 260, 800, 180, 220][i], 'bazar', 1 + i * 2, n));
  add(a, bkash, 'EXPENSE', 1480, 'utility', 8, 'বিদ্যুৎ বিল', 'BILL');
  add(a, bkash, 'EXPENSE', 1080, 'utility', 9, 'গ্যাস বিল', 'BILL');
  add(o, bkash, 'EXPENSE', 800, 'utility', 7, 'ইন্টারনেট', 'BILL');
  add(a, bank, 'EXPENSE', 3000, 'school', 6, 'মিমের স্কুলের বেতন', 'BILL');
  add(o, cash, 'EXPENSE', 650, 'health', 5, 'আয়ানের কাশির ওষুধ');
  add(a, cash, 'EXPENSE', 500, 'health', 12, 'ডাক্তারের ফি');
  for (let i = 0; i < 6; i++) add(who[i % 2], cash, 'EXPENSE', [120, 80, 200, 60, 150, 90][i], 'transport', 2 + i * 3, ['রিকশা', 'বাস', 'সিএনজি', 'রিকশা', 'উবার', 'রিকশা'][i]);
  add(o, null, 'EXPENSE', 1800, 'gift', 4, 'নানুর জন্য উপহার', 'SPLIT');
  add(a, null, 'EXPENSE', 600, 'other', 10, 'বাসার পর্দা', 'SPLIT');
  add(o, cash, 'TRANSFER', 200, 'pocket', 1, 'হাতখরচ', 'ALLOWANCE', tp.id);
  add(o, cash, 'TRANSFER', 200, 'pocket', 8, 'হাতখরচ', 'ALLOWANCE', tp.id);
  add(t, tp, 'EXPENSE', 60, 'other', 3, 'ঝালমুড়ি');
  add(t, tp, 'EXPENSE', 120, 'school', 9, 'খাতা-কলম');
  add(o, cash, 'TRANSFER', 50, 'pocket', 2, 'আয়ানের হাতখরচ', 'ALLOWANCE', cp.id);
  for (const r of rows) await db.familyTransaction.create({ data: r });
  await db.familyBill.createMany({ data: [
    { familyId: fam.id, title: 'বাসা ভাড়া', kind: 'RENT', category: 'rent', dueDay: 5, amount: '15000', assigneeId: o.id, paidMonth: month },
    { familyId: fam.id, title: 'বিদ্যুৎ বিল', kind: 'UTILITY', category: 'utility', dueDay: 10, amount: '1500', assigneeId: a.id, paidMonth: month },
    { familyId: fam.id, title: 'ইন্টারনেট', kind: 'BILL', category: 'utility', dueDay: Math.min(28, day + 2), amount: '800', assigneeId: o.id },
    { familyId: fam.id, title: 'আয়ানের স্কুল', kind: 'SCHOOL', category: 'school', dueDay: Math.min(28, day + 5), amount: '1500', assigneeId: a.id },
    { familyId: fam.id, title: 'ফ্রিজের কিস্তি (EMI)', kind: 'EMI', category: 'home', dueDay: 20, amount: '2200', assigneeId: o.id },
  ] });
  const g1 = await db.familyGoal.create({ data: { familyId: fam.id, title: 'ঈদের খরচ', icon: 'moon-star', target: '20000' } });
  const g2 = await db.familyGoal.create({ data: { familyId: fam.id, title: 'বাবা-মায়ের উমরাহ', icon: 'landmark', target: '400000' } });
  const g3 = await db.familyGoal.create({ data: { familyId: fam.id, title: 'মিমের সাইকেল', icon: 'bike', target: '9000', forMemberId: t.id, matchPct: 50 } });
  await db.familyDeposit.createMany({ data: [
    { goalId: g1.id, familyId: fam.id, memberId: o.id, memberName: o.name, amount: '6000', date: D(3) }, { goalId: g1.id, familyId: fam.id, memberId: a.id, memberName: a.name, amount: '4000', date: D(5) },
    { goalId: g2.id, familyId: fam.id, memberId: o.id, memberName: o.name, amount: '60000', date: D(1) }, { goalId: g2.id, familyId: fam.id, memberId: a.id, memberName: a.name, amount: '25000', date: D(2) },
    { goalId: g3.id, familyId: fam.id, memberId: t.id, memberName: t.name, amount: '1200', date: D(4) }, { goalId: g3.id, familyId: fam.id, memberId: userId, memberName: 'Match', amount: '600', match: true, date: D(4) },
  ] });
  const next = new Date(D(8)); next.setUTCDate(next.getUTCDate() + 7);
  await db.allowance.create({ data: { familyId: fam.id, memberId: t.id, fromWalletId: cash.id, amount: '200', period: 'WEEKLY', nextDate: next > new Date() ? next : new Date(today + 'T00:00:00Z') } });
  await db.spendRequest.createMany({ data: [
    { familyId: fam.id, memberId: t.id, amount: '500', category: 'school', reasonEnc: enc('বই কিনতে হবে — গণিত গাইড'), status: 'PENDING' },
    { familyId: fam.id, memberId: t.id, amount: '300', category: 'other', reasonEnc: enc('বন্ধুর জন্মদিনের উপহার'), status: 'APPROVED', walletId: cash.id, decidedBy: o.id, decidedAt: new Date() },
  ] });
  const ch = (title: any, icon: string, rota: string[], days: number[], reward: number) => ({ familyId: fam.id, title, icon, rota, days, reward });
  await db.familyChoreAssignment.createMany({ data: [
    ch({ en: 'Wash the dishes after dinner', bn: 'রাতের খাবারের পর থালা-বাসন ধোয়া' }, 'utensils', [o.id, a.id, t.id], [], 10),
    ch({ en: 'Water the plants', bn: 'গাছে পানি দেওয়া' }, 'sprout', [c.id, t.id], [], 5),
    ch({ en: 'Take out the rubbish', bn: 'ময়লা ফেলা' }, 'trash-2', [o.id, t.id], [1, 3, 5], 5),
    ch({ en: 'Family meeting (5 min)', bn: 'পারিবারিক বৈঠক (৫ মিনিট)' }, 'users', [o.id], [5], 0),
  ] });
}

/**
 * M32: WHO growth tables (imported once, then a medical reviewer approves them), EPI schedule, alert rules,
 * milestones and activity ideas (create-only; SEED_UPDATE=1 overwrites).
 */
export async function phase3Kids(db: any) {
  const over = process.env.SEED_UPDATE === '1';
  if (!(await db.growthStandard.count())) {
    const raw = JSON.parse(gunzipSync(readFileSync(join(__dirname, '..', '..', 'data', 'growth', 'who-growth.json.gz'))).toString());
    const rows: any[] = [];
    const add = (ind: string, sex: string, t: any) => t.lms.forEach((l: number[], i: number) => rows.push({ indicator: ind, sex, x: Math.round((t.start + i * t.step) * 10) / 10, l: l[0], m: l[1], s: l[2], source: raw.source, version: raw.version }));
    for (const [ind, bySex] of Object.entries(raw.standards) as any) for (const [sex, t] of Object.entries(bySex)) add(ind, sex, t);
    for (const [ind, bySex] of Object.entries(raw.reference) as any) for (const [sex, t] of Object.entries(bySex)) add(`ref_${ind}`, sex, t);
    for (let i = 0; i < rows.length; i += 2000) await db.growthStandard.createMany({ data: rows.slice(i, i + 2000), skipDuplicates: true });
    await db.appConfig.upsert({ where: { key: 'growth.standards' }, create: { key: 'growth.standards', value: { source: raw.source, version: raw.version, rows: rows.length, status: 'REVIEW' } }, update: {} });
  }
  const up = async (model: string, rows: any[]) => { for (const r of rows) if (over || !(await db[model].findUnique({ where: { id: r.id } }))) await db[model].upsert({ where: { id: r.id }, create: r, update: r }); };
  await up('vaccineScheduleItem', vaccines);
  await up('growthAlertRule', alertRules);
  await up('milestoneItem', milestones);
  await up('childActivityIdea', activityIdeas);
}

/** Demo: the demo family's youngest child gets a birth date, a year of readings, vaccines and milestones. Runs once. */
export async function phase3KidsDemo(db: any, userId: string) {
  const child = await db.childProfile.findFirst({ where: { parentUserId: userId }, orderBy: { createdAt: 'asc' } });
  if (!child || child.birthDate || (await db.growthReading.count({ where: { childId: child.id } }))) return;
  const today = new Date(); today.setUTCHours(0, 0, 0, 0);
  const birth = new Date(today); birth.setUTCDate(birth.getUTCDate() - 430);
  const at = (d: number) => new Date(birth.getTime() + d * 86_400_000);
  await db.childProfile.update({ where: { id: child.id }, data: { birthDate: birth, birthYear: birth.getUTCFullYear(), sex: 'MALE' } });
  const R: [number, number, number, number][] = [[3, 3.4, 50.5, 35.0], [32, 4.6, 54.8, 37.4], [62, 5.6, 58.3, 39.1], [122, 6.6, 63.4, 41.4], [183, 7.6, 67.3, 43.1], [274, 8.6, 71.4, 44.6], [366, 9.4, 75.3, 45.8], [425, 9.9, 78.0, 46.5]];
  for (const [d, w, h, hc] of R) await db.growthReading.create({ data: { childId: child.id, date: at(d), dataEnc: enc(JSON.stringify({ weightKg: w, heightCm: h, headCm: hc, lying: true, where: d % 2 ? 'CLINIC' : 'HOME' }))!, createdById: userId } });
  for (const v of vaccines.filter((x) => !x.optional && !x.sexOnly && x.ageDays <= 300)) await db.childVaccine.create({ data: { childId: child.id, itemId: v.id, givenOn: at(v.ageDays + 2), placeEnc: enc('মিরপুর EPI কেন্দ্র') } });
  for (const m of milestones.filter((x) => x.band <= 12 && !x.text.en.startsWith('Drinks from a cup'))) await db.childMilestone.create({ data: { childId: child.id, itemId: m.id } });
}

/** M38 content (create-only; SEED_UPDATE=1 overwrites): 20 plan templates, 50 reward ideas, 100 Kid Mode voice lines, stickers, brushing routine. */
export async function phase3Parent(db: any) {
  const over = process.env.SEED_UPDATE === '1';
  const up = async (model: string, rows: any[]) => { for (const r of rows) if (over || !(await db[model].findUnique({ where: { id: r.id } }))) await db[model].upsert({ where: { id: r.id }, create: r, update: r }); };
  await up('childPlanTemplate', planTemplates);
  await up('rewardIdea', rewardIdeas);
  await up('messageTemplate', kidVoice);
  await db.appConfig.upsert({ where: { key: 'kids.stickers' }, create: { key: 'kids.stickers', value: stickers }, update: over ? { value: stickers } : {} });
  for (const i of brushItems) if (over || !(await db.activityItem.findUnique({ where: { slug: i.slug } }))) await db.activityItem.upsert({ where: { slug: i.slug }, create: i, update: i });
  const { steps, ...r } = brushRoutine;
  const found = await db.guidedRoutine.findUnique({ where: { slug: r.slug } });
  if (!found || over) {
    if (found) await db.routineStep.deleteMany({ where: { routineId: found.id } });
    const id = found ? (await db.guidedRoutine.update({ where: { id: found.id }, data: r })).id : (await db.guidedRoutine.create({ data: r })).id;
    await db.routineStep.createMany({ data: steps.map((s: any) => ({ ...s, routineId: id })) });
  }
}

/**
 * M38 demo (runs once): Rafi's 7-year-old ফাহিম with a school-day and holiday plan, a week of ticks (homework mostly done
 * around 7 pm, which feeds the report's suggestion), stars, rewards, a praise and study items; Mim (teen) linked to Rafi
 * with parent tasks (one proposed, one change asked). Rafi's Kid Mode PIN is 1234.
 */
export async function phase3ParentDemo(db: any, userId: string) {
  if (await db.childProfile.findFirst({ where: { parentUserId: userId, name: 'ফাহিম' } })) return;
  const today = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Dhaka' })).toISOString().slice(0, 10);
  const D = (n: number) => new Date(Date.parse(`${today}T00:00:00Z`) + n * 86400000);
  const ds = (n: number) => D(n).toISOString().slice(0, 10);
  const birth = new Date(Date.parse(`${today}T00:00:00Z`)); birth.setUTCFullYear(birth.getUTCFullYear() - 7); birth.setUTCMonth(birth.getUTCMonth() - 2);
  const fahim = await db.childProfile.create({ data: { parentUserId: userId, name: 'ফাহিম', birthYear: birth.getUTCFullYear(), birthDate: birth, sex: 'MALE' } });
  const sk = `child:${fahim.id}`;
  const fam = await db.familyMember.findFirst({ where: { userId, role: 'OWNER', leftAt: null } });
  if (fam) await db.familyMember.create({ data: { familyId: fam.familyId, childId: fahim.id, role: 'CHILD', name: 'ফাহিম', relation: 'ছেলে' } });
  await db.user.update({ where: { id: userId }, data: { kidPinHash: await argon2.hash('1234') } });
  await db.kidSettings.create({ data: { subjectKey: sk } });
  const tasks: Record<string, any[]> = {};
  for (const dayType of ['SCHOOL', 'HOLIDAY']) {
    const t = planTemplates.find((x) => x.ageBand === '6-9' && x.dayType === dayType)!;
    const plan = await db.childTaskPlan.create({ data: { subjectKey: sk, dayType, templateId: t.id, createdById: userId } });
    tasks[dayType] = [];
    for (const [i, x] of (t.tasks as any[]).entries()) tasks[dayType].push(await db.childTask.create({ data: { planId: plan.id, subjectKey: sk, createdById: userId, sortOrder: i, status: 'ACCEPTED', title: x.title, emoji: x.emoji, time: x.time, category: x.category, stars: x.stars, doneMode: x.doneMode ?? 'TICK', routineSlug: x.routineSlug ?? null, key: !!x.key } }));
  }
  const dow = (n: number) => D(n).getUTCDay();
  const ledger: any[] = [];
  for (let n = -6; n <= 0; n++) {
    const list = [0, 1, 2, 3, 4].includes(dow(n)) ? tasks.SCHOOL : tasks.HOLIDAY;
    for (const [i, t] of list.entries()) {
      const study = t.category === 'STUDY';
      if (n === 0 && (t.time ?? '99') > '16:00') continue; // today: up to the afternoon
      if (study ? [-6, -4, -1].indexOf(n) < 0 : (i + n) % 5 === 0) continue;
      const [h, m] = (t.time ?? '12:00').split(':').map(Number);
      const doneAt = new Date(D(n).getTime() + ((study ? 19 : h) - 6) * 3600000 + (m + 10) * 60000);
      const log = await db.childTaskLog.create({ data: { taskId: t.id, subjectKey: sk, date: D(n), status: 'DONE', stars: t.stars, doneAt, confirmedBy: t.doneMode === 'CONFIRM' ? userId : null } });
      ledger.push({ subjectKey: sk, delta: t.stars, reason: 'TASK', refId: log.id, createdAt: doneAt });
    }
  }
  await db.starLedger.createMany({ data: ledger });
  const rw = async (title: any, emoji: string, stars: number, pocketTaka: number | null = null) => db.reward.create({ data: { subjectKey: sk, title, emoji, stars, pocketTaka, createdById: userId } });
  await rw({ en: 'An ice cream', bn: 'একটা আইসক্রিম' }, '🍦', 10);
  await rw({ en: '20 taka pocket money', bn: '২০ টাকা হাতখরচ' }, '💰', 25, 20);
  const park = await rw({ en: 'Sunday trip to the park', bn: 'রবিবার পার্কে যাওয়া' }, '🌳', 50);
  await rw({ en: 'A new book', bn: 'নতুন বই' }, '📚', 80);
  void park;
  await db.praise.create({ data: { subjectKey: sk, fromUserId: userId, fromName: 'Rafi', kind: 'STICKER', sticker: 'trophy' } });
  await db.homeworkItem.createMany({ data: [
    { subjectKey: sk, subject: 'বাংলা', title: 'পাঠ ৫: হাতের লেখা এক পৃষ্ঠা', due: D(1) },
    { subjectKey: sk, subject: 'গণিত', title: 'যোগ-বিয়োগ: অনুশীলনী ৩.২', due: D(2) },
    { subjectKey: sk, subject: 'English', title: 'Learn 10 new words', due: D(-1), done: true },
  ] });
  await db.examDate.createMany({ data: [{ subjectKey: sk, subject: 'গণিত', date: D(9), note: 'অর্ধবার্ষিক' }, { subjectKey: sk, subject: 'বাংলা', date: D(11), note: 'অর্ধবার্ষিক' }] });
  await db.readingLog.createMany({ data: [
    { subjectKey: sk, date: D(-5), book: 'ঠাকুরমার ঝুলি', pages: 8, minutes: 15 }, { subjectKey: sk, date: D(-3), book: 'ঠাকুরমার ঝুলি', pages: 10, minutes: 20 },
    { subjectKey: sk, date: D(-1), book: 'The Gruffalo', pages: 12, minutes: 15 },
  ] });
  // Mim (15) linked to Rafi. Parent tasks only; her own tasks stay in her personal list.
  const mim = await db.user.findUnique({ where: { email: 'mim@demo.dayscore.app' } });
  if (!mim || (await db.parentLink.findFirst({ where: { teenUserId: mim.id } }))) return;
  const mb = `${+today.slice(0, 4) - 15}-03-15`;
  await db.parentLink.create({ data: { parentUserId: userId, teenUserId: mim.id, status: 'ACTIVE', createdById: userId, endsAt: new Date(`${+mb.slice(0, 4) + 18}-03-15T00:00:00Z`) } });
  const tsk = `teen:${mim.id}`;
  await db.kidSettings.create({ data: { subjectKey: tsk } });
  const plan = await db.childTaskPlan.create({ data: { subjectKey: tsk, dayType: 'SCHOOL', templateId: 'kid-13-15-school', createdById: userId } });
  const picks = [['06:20', '🤲', 'Prayer or quiet time~নামাজ/প্রার্থনা বা শান্ত সময়', 'FAITH', 2, 'ACCEPTED', null], ['17:30', '📚', 'Homework, 60 minutes~হোমওয়ার্ক, ৬০ মিনিট', 'STUDY', 3, 'ACCEPTED', null], ['16:30', '🏃', 'Exercise or sport, 30 minutes~ব্যায়াম বা খেলা, ৩০ মিনিট', 'EXERCISE', 2, 'CHANGE_ASKED', 'বিকেলে কোচিং থাকে, সন্ধ্যা ৭টায় করি?'], ['21:30', '📵', 'Screen time only 60 minutes (my promise)~স্ক্রিন শুধু ৬০ মিনিট (আমার প্রতিজ্ঞা)', 'SCREEN', 1, 'PROPOSED', null], ['22:30', '😴', 'Lights off, sleep~বাতি নিভিয়ে ঘুম', 'SLEEP', 2, 'ACCEPTED', null]] as const;
  for (const [i, [time, emoji, s, category, stars, status, note]] of picks.entries()) {
    const [en, bn] = s.split('~');
    const t = await db.childTask.create({ data: { planId: plan.id, subjectKey: tsk, createdById: userId, sortOrder: i, time, emoji, title: { en, bn }, category, stars, status, teenNote: note } });
    if (status === 'ACCEPTED' && time < '08:00') { const l = await db.childTaskLog.create({ data: { taskId: t.id, subjectKey: tsk, date: D(0), status: 'DONE', stars } }); await db.starLedger.create({ data: { subjectKey: tsk, delta: stars, reason: 'TASK', refId: l.id } }); }
  }
  await db.starLedger.create({ data: { subjectKey: tsk, delta: 40, reason: 'TASK', refId: 'demo-week' } });
  await db.reward.create({ data: { subjectKey: tsk, title: { en: 'Cinema with friends', bn: 'বন্ধুদের সাথে সিনেমা' }, emoji: '🎟️', stars: 100, createdById: userId } });
  void ds;
}

/**
 * M33: prices from the Phase 3 PRD (২৯৯ / ২,৯৯৯) replace the Phase 1 placeholders once, family plans are added, store
 * product ids get defaults, and anyone already PREMIUM gets a Manual subscription so the entitlement service keeps them.
 */
export async function phase3Billing(db: any) {
  const L = (en: string, bn: string) => ({ en, bn });
  const m = await db.planDef.findUnique({ where: { code: 'PREMIUM_MONTHLY' } });
  if (m && m.priceBdt === 99) await db.planDef.update({ where: { code: 'PREMIUM_MONTHLY' }, data: { priceBdt: 299 } });
  const y = await db.planDef.findUnique({ where: { code: 'PREMIUM_YEARLY' } });
  if (y && y.priceBdt === 999) await db.planDef.update({ where: { code: 'PREMIUM_YEARLY' }, data: { priceBdt: 2999, features: [L('Everything in Premium', 'প্রিমিয়ামের সবকিছু'), L('2 months free', '২ মাস ফ্রি')] } });
  const extra = [
    { code: 'PREMIUM_MONTHLY', storeIds: { googlePlay: 'premium_monthly', appStore: 'app.dayscore.premium.monthly' }, sortOrder: 1, trialDays: 7 },
    { code: 'PREMIUM_YEARLY', storeIds: { googlePlay: 'premium_yearly', appStore: 'app.dayscore.premium.yearly' }, sortOrder: 2, trialDays: 7 },
  ];
  for (const e of extra) { const p = await db.planDef.findUnique({ where: { code: e.code } }); if (p && !Object.keys(p.storeIds ?? {}).length) await db.planDef.update({ where: { code: e.code }, data: { storeIds: e.storeIds, sortOrder: e.sortOrder, trialDays: e.trialDays } }); }
  const fam = [
    { code: 'FAMILY_MONTHLY', title: L('Family, monthly', 'ফ্যামিলি, মাসিক'), priceBdt: 499, period: 'MONTH', kind: 'FAMILY', sortOrder: 3, storeIds: { googlePlay: 'family_monthly', appStore: 'app.dayscore.family.monthly' },
      features: [L('Premium for up to 6 family members', '৬ জন পর্যন্ত পরিবারের সদস্যের জন্য প্রিমিয়াম'), L('Unlimited family wallets and budgets', 'যত খুশি পারিবারিক ওয়ালেট ও বাজেট'), L('One bill for everyone', 'সবার জন্য একটি বিল')] },
    { code: 'FAMILY_YEARLY', title: L('Family, yearly', 'ফ্যামিলি, বার্ষিক'), priceBdt: 4999, period: 'YEAR', kind: 'FAMILY', sortOrder: 4, storeIds: { googlePlay: 'family_yearly', appStore: 'app.dayscore.family.yearly' },
      features: [L('Everything in Family', 'ফ্যামিলির সবকিছু'), L('2 months free', '২ মাস ফ্রি')] },
    { code: 'ORG_SEAT', title: L('Institution seat', 'প্রতিষ্ঠানের সিট'), priceBdt: 100, period: 'MONTH', kind: 'SEAT', sortOrder: 9, storeIds: {}, active: true,
      features: [L('Premium and no ads for every member', 'প্রত্যেক সদস্যের জন্য প্রিমিয়াম ও বিজ্ঞাপনহীন'), L('Private circles and templates', 'নিজস্ব সার্কেল ও টেমপ্লেট'), L('Group reports, never personal data', 'দলের রিপোর্ট, ব্যক্তিগত তথ্য কখনো নয়')] },
  ];
  for (const f of fam) if (!(await db.planDef.findUnique({ where: { code: f.code } }))) await db.planDef.create({ data: f });
  await db.appConfig.upsert({ where: { key: 'billing' }, create: { key: 'billing', value: { familyMax: 6, gatewaysInApp: false, pendingMinutes: 90, webAppUrl: '' } }, update: {} });
  // Safe to repeat: only PREMIUM users with no subscription at all (set before M33, or seeded staff) get one.
  for (const u of await db.user.findMany({ where: { plan: 'PREMIUM' }, select: { id: true } })) {
    if (!(await db.subscription.findFirst({ where: { userId: u.id } }))) await db.subscription.create({ data: { userId: u.id, planCode: 'PREMIUM_MONTHLY', provider: 'MANUAL', status: 'ACTIVE', endsAt: null, meta: { note: 'Premium before payments went live (M33 migration)' } } });
  }
  const t = (await db.appConfig.findUnique({ where: { key: 'texts' } }))?.value ?? {};
  if (t['premium.note'] && /billing is live|চালু না হওয়া/i.test(JSON.stringify(t['premium.note']))) {
    await db.appConfig.update({ where: { key: 'texts' }, data: { value: { ...t, 'premium.note': L('Cancel any time. Store plans renew until you cancel in Google Play or the App Store; bKash, Nagad and card plans don\'t renew by themselves.', 'যেকোনো সময় বাতিল করুন। স্টোরের প্ল্যান বাতিল না করা পর্যন্ত নবায়ন হয়; বিকাশ, নগদ ও কার্ডের প্ল্যান নিজে থেকে নবায়ন হয় না।') } } });
  }
}

/**
 * M33 demo (runs once): a promo code and a demo school where Rafi is the admin, with 14 students in two classes and a
 * month of day summaries, so the institution report has something to show (Class 9 has 4 people and stays hidden).
 */
export async function phase3BillingDemo(db: any, userId: string) {
  if (!(await db.promoCode.findUnique({ where: { code: 'EID50' } }))) await db.promoCode.create({ data: { code: 'EID50', kind: 'PERCENT', value: 50, maxUses: 500, perUser: 1, note: 'Demo: half price' } });
  if (!(await db.promoCode.findUnique({ where: { code: 'TRY30' } }))) await db.promoCode.create({ data: { code: 'TRY30', kind: 'FREE_DAYS', value: 30, maxUses: 100, perUser: 1, note: 'Demo: 30 free days' } });
  if (await db.organization.findUnique({ where: { code: 'DSDEMO' } })) return;
  const now = new Date();
  const ends = new Date(now); ends.setUTCMonth(ends.getUTCMonth() + 12);
  const org = await db.organization.create({ data: { name: 'Dhaka Demo School', kind: 'SCHOOL', code: 'DSDEMO', seats: 20, seatPriceBdt: 100, vatPct: 15, vatNo: '000000000-0101', address: 'Dhanmondi, Dhaka', contactEmail: 'office@demo.dayscore.app', createdById: userId, endsAt: ends } });
  await db.orgSeat.create({ data: { orgId: org.id, userId, role: 'ADMIN', group: 'Teachers', joinedAt: new Date(now.getTime() - 40 * 86_400_000) } });
  const hash = (await db.user.findUnique({ where: { id: userId }, select: { passwordHash: true } }))?.passwordHash;
  let n = 7;
  const r = () => ((n = (n * 1103515245 + 12345) % 2147483648) / 2147483648);
  const names = ['Arif', 'Nabila', 'Sakib', 'Tasnim', 'Rumana', 'Fahad', 'Ishrat', 'Tanvir', 'Mehnaz', 'Rakib', 'Sumaiya', 'Jubayer', 'Afsana', 'Shihab'];
  for (let i = 0; i < names.length; i++) {
    const email = `student${i + 1}@demo.dayscore.app`;
    const u = (await db.user.findUnique({ where: { email } })) ?? (await db.user.create({ data: { email, name: names[i], passwordHash: hash, locale: 'bn', profile: { create: { onboardingDone: true } } } }));
    await db.orgSeat.create({ data: { orgId: org.id, userId: u.id, group: i < 10 ? 'Class 8' : 'Class 9', joinedAt: new Date(now.getTime() - 35 * 86_400_000) } });
    const keen = r();
    for (let d = 0; d < 30; d++) {
      if (r() > 0.35 + keen * 0.5) continue;
      const date = new Date(`${new Date(now.getTime() - d * 86_400_000).toISOString().slice(0, 10)}T00:00:00Z`);
      const total = 6, done = Math.min(total, Math.round(total * (0.3 + r() * 0.7)));
      await db.daySummary.upsert({ where: { userId_date: { userId: u.id, date } }, create: { userId: u.id, date, total, done, score: Math.round((done / total) * 100) }, update: {} });
    }
  }
  const cid = await db.circle.create({ data: { code: 'DSC8AA', name: 'Class 8 morning walk', emoji: '🏫', leaderId: userId, orgId: org.id } });
  await db.circleMember.create({ data: { circleId: cid.id, userId, role: 'LEADER' } });
  await db.circlePlan.create({ data: { circleId: cid.id } });
  const L = (s: string) => ({ en: s, bn: s });
  await db.routineTemplate.create({ data: { orgId: org.id, scope: 'DAY', name: { en: 'School day', bn: 'স্কুলের দিন' }, items: [
    { time: '06:30', title: { en: 'Wake up and wash', bn: 'ঘুম থেকে উঠে হাত-মুখ ধোয়া' }, category: 'SLEEP', weight: 4, icon: 'sunrise' },
    { time: '07:00', title: L('Breakfast'), category: 'FOOD', weight: 4, icon: 'utensils' },
    { time: '16:30', title: { en: 'Play outside 30 min', bn: 'বাইরে ৩০ মিনিট খেলা' }, category: 'FITNESS', weight: 5, icon: 'dumbbell' },
    { time: '19:00', title: { en: 'Homework', bn: 'বাড়ির কাজ' }, category: 'STUDY', weight: 6, icon: 'book' },
    { time: '22:00', title: { en: 'Sleep on time', bn: 'সময়মতো ঘুম' }, category: 'SLEEP', weight: 5, icon: 'bed' },
  ] } });
  const from = new Date(now.getTime() - 30 * 86_400_000);
  await db.orgInvoice.create({ data: { orgId: org.id, number: 'DS-DEMO-00001', seats: 20, unitBdt: 100, months: 12, subtotal: 24000, vatPct: 15, vat: 3600, total: 27600, status: 'PAID', periodFrom: from, periodTo: ends, paidAt: from, note: 'Demo: bank transfer' } });
}

/** M34: SMS patterns (create-only, admins edit them) and the built-in doctor-visit questions. */
export async function phase3Meds(db: any) {
  for (const { id, ...p } of smsPatterns) if (!(await db.smsParsePattern.findUnique({ where: { id } }))) await db.smsParsePattern.create({ data: { id, ...p } });
  if (!(await db.appConfig.findUnique({ where: { key: 'health.visitQuestions' } }))) await db.appConfig.create({ data: { key: 'health.visitQuestions', value: visitQuestions } });
}

/** Demo: Rafi's prescription, two medicines (one about to run out) and a visit with questions. */
export async function phase3MedsDemo(db: any, userId: string) {
  if (await db.prescription.findFirst({ where: { userId } })) return;
  const day = (n: number) => { const d = new Date(); d.setUTCHours(0, 0, 0, 0); d.setUTCDate(d.getUTCDate() + n); return d; };
  const rx = await db.prescription.create({ data: { userId, doctor: 'Dr. Farhana Rahman', date: day(-20), medsEnc: enc(JSON.stringify([
    { name: 'Vitamin D3 1000 IU', strength: '1000 IU', howTaken: '1 after lunch' }, { name: 'Omeprazole 20', strength: '20 mg', howTaken: '1 before breakfast', days: 30 },
  ])), notesEnc: enc('Check vitamin D again in 3 months.') } });
  const r1 = await db.reminder.create({ data: { userId, area: 'HEALTH', kind: 'MEDICINE', title: 'Omeprazole 20', times: ['07:30'] } });
  const s1 = await db.medicineStock.create({ data: { userId, nameEnc: enc('Omeprazole 20'), perDay: 1, pillsLeft: 24, countedAt: day(-20), warnDays: 5, pharmacy: 'Lazz Pharma, Dhanmondi', reminderId: r1.id, prescriptionId: rx.id } });
  await db.reminder.update({ where: { id: r1.id }, data: { refId: s1.id } });
  await db.medicineStock.create({ data: { userId, nameEnc: enc('Vitamin D3 1000 IU'), perDay: 1, pillsLeft: 60, countedAt: day(-20), warnDays: 7, prescriptionId: rx.id } });
  await db.doctorVisit.create({ data: { userId, date: day(-20), doctor: 'Dr. Farhana Rahman', place: 'Popular Diagnostic, Dhanmondi', reasonEnc: enc('Tired all day, acidity after meals'),
    questionsEnc: enc(JSON.stringify([{ q: 'What do you think is causing this?', done: true, answer: 'Low vitamin D and late dinners.' }, { q: 'When should I come for a follow-up?', done: true, answer: 'In 3 months.' }])),
    notesEnc: enc('Eat dinner before 9 pm. Walk 20 minutes in the morning sun.'), nextVisit: day(70), prescriptionId: rx.id } });
}

/** M35: Hajj/Umrah steps and duas (create-only, faith review queue) and the checklist. */
export async function phase3Faith(db: any) {
  for (const d of pilgrimageDuas) if (!(await db.dua.findUnique({ where: { id: d.id } }))) await db.dua.create({ data: { ...d, religionCode: 'ISLAM', status: 'REVIEW', sortOrder: 900 } });
  for (const { id, ...r } of pilgrimageRites) if (!(await db.pilgrimageRite.findUnique({ where: { id } }))) await db.pilgrimageRite.create({ data: { id, ...r, status: 'REVIEW' } });
  if (!(await db.appConfig.findUnique({ where: { key: 'faith.pilgrimage' } }))) await db.appConfig.create({ data: { key: 'faith.pilgrimage', value: { checklist: pilgrimageChecklist, sources: pilgrimageSources } } });
}

/** Demo: Rafi is making up some Fajr and Isha prayers. */
export async function phase3FaithDemo(db: any, userId: string) {
  if (await db.qadaPrayer.findFirst({ where: { userId } })) return;
  await db.qadaPrayer.create({ data: { userId, prayer: 'FAJR', owed: 40, made: 12, perDay: 1 } });
  await db.qadaPrayer.create({ data: { userId, prayer: 'ISHA', owed: 15, made: 9, perDay: 1 } });
}

/** M36: Hindi and Urdu interface languages. Create-only per string: admin edits are never overwritten. */
export async function phase3Locales(db: any) {
  const { readFileSync, existsSync } = await import('node:fs');
  const { join } = await import('node:path');
  const langs = [
    { code: 'hi', name: 'Hindi', nativeName: 'हिन्दी', rtl: false, featureKey: 'platform.languages.hi' },
    { code: 'ur', name: 'Urdu', nativeName: 'اردو', rtl: true, featureKey: 'platform.languages.ur' },
  ];
  for (const l of langs) {
    const f = join(process.cwd(), 'data', 'i18n', `${l.code}.json`);
    const strings: Record<string, string> = existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : {};
    const old = await db.uiLocale.findUnique({ where: { code: l.code } });
    if (!old) { await db.uiLocale.create({ data: { ...l, status: 'REVIEW', strings } }); continue; }
    const cur = old.strings as Record<string, string>;
    const add = Object.fromEntries(Object.entries(strings).filter(([k]) => !(k in cur)));
    if (Object.keys(add).length) await db.uiLocale.update({ where: { code: l.code }, data: { strings: { ...cur, ...add } } });
  }
}

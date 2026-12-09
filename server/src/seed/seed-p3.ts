/** Phase 3 content and accounts. Registry rows are created once (admin edits survive redeploys). */
import { cycleCoach, cycleGentleRoutine, cycleRules, cycleSymptoms } from './p3/cycle';
import * as argon2 from 'argon2';
import { presets, registry } from './p3/registry';
import { animationFor } from './p3/poses';
import { ceilingRules, chains, habitTracks } from './p3/progression';

/**
 * Phase 3 keys the owner wants ON once their milestone is built (decision 2026-12-09). Each key is switched on once,
 * recorded in AppConfig `p3.switchedOn`, so a later admin OFF is never undone by a redeploy.
 * Keys that need outside accounts (Play Billing, App Store, gateways, drug interactions, iOS, Apple Health) are not listed: they stay OFF until keys exist.
 */
export const BUILT: string[] = [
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
  const items = await db.activityItem.findMany({ where: { kind: { in: ['EXERCISE', 'KIDS'] } }, select: { slug: true, kind: true, formCue: true } });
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

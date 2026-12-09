/** Phase 3 content and accounts. Registry rows are created once (admin edits survive redeploys). */
import * as argon2 from 'argon2';
import { presets, registry } from './p3/registry';

/**
 * Phase 3 keys the owner wants ON once their milestone is built (decision 2026-12-09). Each key is switched on once,
 * recorded in AppConfig `p3.switchedOn`, so a later admin OFF is never undone by a redeploy.
 * Keys that need outside accounts (Play Billing, App Store, gateways, drug interactions, iOS, Apple Health) are not listed: they stay OFF until keys exist.
 */
export const BUILT: string[] = [
  'area.platform', 'area.progression', 'growth.experiments',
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

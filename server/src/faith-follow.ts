/**
 * Faith is opt-in (owner rule 2026-12-20): Home is the same for everyone, and faith tasks only join the day
 * (and the score) for people who chose to follow them. The choice lives in profile.settings.followFaith.
 * Accounts from before the switch that already picked a religion keep following until they change it.
 */
const NO_FAITH = ['NONE', 'OTHER', 'GENERAL'];

export function followsFaith(religionCode: string | null | undefined, settings: unknown): boolean {
  const s = (settings ?? {}) as { followFaith?: unknown };
  if (typeof s.followFaith === 'boolean') return s.followFaith;
  return !!religionCode && !NO_FAITH.includes(religionCode.toUpperCase());
}

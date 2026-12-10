/**
 * M33 pure rules: who is premium and why, what a plan costs after a promo, how store states map to ours, invoice sums
 * and the institution aggregates (groups under 10 people are never shown). No database or network here.
 */

export const ENTITLED = ['TRIAL', 'ACTIVE', 'GRACE', 'CANCELED'];
export type SubLike = { planCode: string; provider: string; status: string; endsAt: Date | null; userId?: string | null; familyId?: string | null; orgId?: string | null };
export type Source = 'PERSONAL' | 'FAMILY' | 'ORG' | 'GRANT';
export type Entitlement = { premium: boolean; source: Source | null; until: Date | null; status: string | null; provider: string | null; planCode: string | null };

/** A subscription gives premium while its status allows it and its end (if any) is ahead. CANCELED keeps premium to the period end. */
export function subActive(s: SubLike, now: Date): boolean {
  if (!ENTITLED.includes(s.status)) return false;
  if (s.endsAt == null) return s.status !== 'CANCELED';
  return s.endsAt.getTime() > now.getTime();
}

const later = (a: Date | null, b: Date | null) => (a == null || b == null ? null : a > b ? a : b);

/**
 * The best entitlement: own subscription first, then a family plan of the user's family, then an institution seat, then
 * day grants (referrals, promo free days, admin) on `premiumUntil`. "until" is the latest end among the winners' kind
 * (null = no end, e.g. a store renewal or a forever grant).
 */
export function entitlement(input: { now: Date; own: SubLike[]; family: SubLike[]; orgActive: { endsAt: Date | null }[]; premiumUntil: Date | null }): Entitlement {
  const { now } = input;
  const pick = (subs: SubLike[], source: Source): Entitlement | null => {
    const live = subs.filter((s) => subActive(s, now));
    if (!live.length) return null;
    live.sort((a, b) => (b.endsAt?.getTime() ?? Infinity) - (a.endsAt?.getTime() ?? Infinity));
    const best = live[0];
    return { premium: true, source, until: live.reduce<Date | null>((m, s) => later(m, s.endsAt), live[0].endsAt), status: best.status, provider: best.provider, planCode: best.planCode };
  };
  const own = pick(input.own, 'PERSONAL');
  if (own) return own;
  const fam = pick(input.family, 'FAMILY');
  if (fam) return fam;
  const org = input.orgActive.filter((o) => o.endsAt == null || o.endsAt > now);
  if (org.length) return { premium: true, source: 'ORG', until: org.reduce<Date | null>((m, o) => later(m, o.endsAt), org[0].endsAt), status: 'ACTIVE', provider: 'ORG', planCode: 'ORG_SEAT' };
  if (input.premiumUntil && input.premiumUntil > now) return { premium: true, source: 'GRANT', until: input.premiumUntil, status: 'ACTIVE', provider: 'GRANT', planCode: null };
  return { premium: false, source: null, until: null, status: null, provider: null, planCode: null };
}

export type PlanLike = { code: string; priceBdt: number; period: string; kind?: string; trialDays?: number; prices?: unknown; active?: boolean };
export type PromoLike = { code: string; kind: string; value: number; plans: string[]; maxUses: number | null; perUser: number; used: number; startsAt: Date | null; endsAt: Date | null; active: boolean };

/** Price of a plan in a country: the admin's country price, else the BDT price (BD) — other countries without a price can't buy on the web. */
export function priceFor(plan: PlanLike, country = 'BD'): { amount: number; currency: string } | null {
  const p = (plan.prices && typeof plan.prices === 'object' ? (plan.prices as Record<string, { amount?: number; currency?: string }>) : {})[country];
  if (p && Number.isInteger(p.amount) && (p.amount as number) > 0) return { amount: p.amount as number, currency: p.currency || 'BDT' };
  if (country === 'BD' && plan.priceBdt > 0) return { amount: plan.priceBdt, currency: 'BDT' };
  return null;
}

export const PROMO_ERR = { NOT_FOUND: 'NOT_FOUND', NOT_ACTIVE: 'NOT_ACTIVE', NOT_STARTED: 'NOT_STARTED', ENDED: 'ENDED', USED_UP: 'USED_UP', ALREADY_USED: 'ALREADY_USED', WRONG_PLAN: 'WRONG_PLAN' } as const;

/** Checks a promo for one user and plan; returns the error code or null. */
export function promoProblem(p: PromoLike | null, planCode: string, userUses: number, now: Date): string | null {
  if (!p) return PROMO_ERR.NOT_FOUND;
  if (!p.active) return PROMO_ERR.NOT_ACTIVE;
  if (p.startsAt && p.startsAt > now) return PROMO_ERR.NOT_STARTED;
  if (p.endsAt && p.endsAt <= now) return PROMO_ERR.ENDED;
  if (p.maxUses != null && p.used >= p.maxUses) return PROMO_ERR.USED_UP;
  if (userUses >= Math.max(1, p.perUser)) return PROMO_ERR.ALREADY_USED;
  if (p.plans.length && !p.plans.includes(planCode)) return PROMO_ERR.WRONG_PLAN;
  return null;
}

/** Amount to pay after a promo. FREE_DAYS codes don't change the price; they add days after payment (or alone, at 0). */
export function applyPromo(amount: number, p: Pick<PromoLike, 'kind' | 'value'> | null): { amount: number; discount: number; freeDays: number } {
  if (!p) return { amount, discount: 0, freeDays: 0 };
  if (p.kind === 'PERCENT') { const d = Math.min(amount, Math.round((amount * Math.min(100, Math.max(0, p.value))) / 100)); return { amount: amount - d, discount: d, freeDays: 0 }; }
  if (p.kind === 'AMOUNT') { const d = Math.min(amount, Math.max(0, p.value)); return { amount: amount - d, discount: d, freeDays: 0 }; }
  if (p.kind === 'FREE_DAYS') return { amount, discount: 0, freeDays: Math.max(0, p.value) };
  return { amount, discount: 0, freeDays: 0 };
}

/** Period end after paying for one period, counted from the later of now and the current end (paying early extends). */
export function extendPeriod(currentEnd: Date | null, now: Date, period: string, extraDays = 0): Date {
  const from = currentEnd && currentEnd > now ? new Date(currentEnd) : new Date(now);
  if (period === 'YEAR') from.setUTCFullYear(from.getUTCFullYear() + 1);
  else if (period === 'MONTH') from.setUTCMonth(from.getUTCMonth() + 1);
  else if (period === 'WEEK') from.setUTCDate(from.getUTCDate() + 7);
  from.setUTCDate(from.getUTCDate() + extraDays);
  return from;
}

/** Google Play subscriptionsv2 state -> ours. Grace keeps premium; account hold and pause do not. */
export function playState(s: string): string {
  switch (s) {
    case 'SUBSCRIPTION_STATE_ACTIVE': return 'ACTIVE';
    case 'SUBSCRIPTION_STATE_IN_GRACE_PERIOD': return 'GRACE';
    case 'SUBSCRIPTION_STATE_ON_HOLD': return 'ON_HOLD';
    case 'SUBSCRIPTION_STATE_PAUSED': return 'PAUSED';
    case 'SUBSCRIPTION_STATE_CANCELED': return 'CANCELED';
    case 'SUBSCRIPTION_STATE_EXPIRED': return 'EXPIRED';
    case 'SUBSCRIPTION_STATE_PENDING': return 'PENDING';
    default: return 'EXPIRED';
  }
}

/** App Store status (1 active, 2 expired, 3 billing retry, 4 grace, 5 revoked) -> ours. */
export function appleState(status: number, autoRenew: boolean): string {
  if (status === 1) return autoRenew ? 'ACTIVE' : 'CANCELED';
  if (status === 4) return 'GRACE';
  if (status === 3) return 'ON_HOLD';
  if (status === 5) return 'REVOKED';
  return 'EXPIRED';
}

/** VAT is added on top of the seat total and rounded to whole taka. */
export function invoiceTotals(seats: number, unitBdt: number, months: number, vatPct: number) {
  const subtotal = Math.max(0, seats) * Math.max(0, unitBdt) * Math.max(1, months);
  const vat = Math.round((subtotal * Math.max(0, vatPct)) / 100);
  return { subtotal, vat, total: subtotal + vat };
}

/** A member can take a seat while the org is active, not past its end, and has a free seat. */
export function seatProblem(org: { status: string; seats: number; endsAt: Date | null }, used: number, now: Date): string | null {
  if (org.status !== 'ACTIVE') return 'ORG_NOT_ACTIVE';
  if (org.endsAt && org.endsAt <= now) return 'ORG_ENDED';
  if (used >= org.seats) return 'NO_SEATS';
  return null;
}

export const MIN_GROUP = 10;
export type MemberStats = { group: string; activeDays7: number; doneDays30: number; trackedDays30: number; programsFinished: number };

/**
 * Org admin report: only counts and averages per group, and only for groups of 10 or more people (smaller groups are
 * merged into "Other" if that reaches 10, else hidden). Never per person, never health, cycle, money, mood or faith.
 */
export function orgAggregates(members: MemberStats[], min = MIN_GROUP) {
  const by = new Map<string, MemberStats[]>();
  for (const m of members) by.set(m.group || '', [...(by.get(m.group || '') ?? []), m]);
  const sum = (name: string, ms: MemberStats[]) => ({
    group: name, people: ms.length,
    activePct: Math.round((ms.filter((m) => m.activeDays7 > 0).length / ms.length) * 100),
    avgConsistency: Math.round((ms.reduce((a, m) => a + (m.trackedDays30 ? m.doneDays30 / m.trackedDays30 : 0), 0) / ms.length) * 100),
    programsFinished: ms.reduce((a, m) => a + m.programsFinished, 0),
  });
  const groups: ReturnType<typeof sum>[] = [];
  const small: MemberStats[] = [];
  let hidden = 0;
  for (const [g, ms] of [...by.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    if (ms.length >= min) groups.push(sum(g || 'All', ms)); else small.push(...ms);
  }
  if (small.length >= min && groups.length) groups.push(sum('Other', small)); else if (groups.length) hidden = small.length;
  const overall = members.length >= min ? sum('Everyone', members) : null;
  return { overall, groups: overall ? groups.filter((g) => !(groups.length === 1 && g.people === overall.people)) : [], hiddenPeople: overall ? hidden : members.length, min };
}

/** Org codes: 6 letters/digits without look-alikes. */
export function orgCode(rand: () => number = Math.random) {
  const A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  return Array.from({ length: 6 }, () => A[Math.floor(rand() * A.length)]).join('');
}

export function csvCell(v: unknown) {
  const s = v == null ? '' : String(v);
  // Neutralise spreadsheet formulas and quote everything.
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
}

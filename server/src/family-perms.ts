/**
 * Family permission matrix (Phase 3 Part 5.1). Pure, so the whole matrix is unit-tested.
 * Owner sets family-wide switches for adults; a member's own `permissions` can override them one by one.
 */
export type FRole = 'OWNER' | 'ADULT' | 'TEEN' | 'CHILD';
export type FSettings = { adultsEditOthers?: boolean; adultsManage?: boolean; adultsApprove?: boolean; adultRequestOver?: number | null; aiTotals?: boolean };
export type FMember = { id: string; role: FRole | string; userId?: string | null; childId?: string | null; permissions?: Record<string, boolean> | unknown; leftAt?: Date | null };
export type FWallet = { id: string; kind: string; memberId?: string | null; archived?: boolean };

const flag = (m: FMember, key: string, fallback: boolean | undefined) => {
  const p = (m.permissions ?? {}) as Record<string, boolean>;
  return typeof p[key] === 'boolean' ? p[key] : !!fallback;
};
const active = (m: FMember) => !m.leftAt;
export const isAdult = (m: FMember) => active(m) && (m.role === 'OWNER' || m.role === 'ADULT');

/** Shared wallets and budgets: owner and adults. Teens only see their own pocket money. */
export const canSeeShared = (m: FMember) => isAdult(m);

export function canSeeWallet(m: FMember, w: FWallet) {
  if (!active(m)) return false;
  if (isAdult(m)) return true;
  return m.role === 'TEEN' && w.kind === 'POCKET' && w.memberId === m.id;
}

/** Adding an entry. A SHARED wallet is a member's own account, shown read-only. Adults above the owner's limit must ask instead. */
export function canAddTo(m: FMember, w: FWallet, s: FSettings, amount = 0): boolean | 'ASK' {
  if (!active(m) || w.archived || w.kind === 'SHARED') return false;
  if (m.role === 'OWNER') return true;
  if (m.role === 'ADULT') {
    if (w.kind === 'POCKET' && w.memberId !== m.id) return false;
    if (s.adultRequestOver != null && amount > s.adultRequestOver && w.kind !== 'POCKET') return 'ASK';
    return true;
  }
  if (m.role === 'TEEN') return w.kind === 'POCKET' && w.memberId === m.id;
  return false;
}

/** Edit or delete an entry: your own always (adults, teens), someone else's only the owner, or adults the owner allowed. */
export function canEditEntry(m: FMember, entryMemberId: string, s: FSettings) {
  if (!active(m) || m.role === 'CHILD') return false;
  if (entryMemberId === m.id) return true;
  if (m.role === 'OWNER') return true;
  return m.role === 'ADULT' && flag(m, 'editOthers', s.adultsEditOthers);
}

/** Create or change budgets, bills, goals, allowances, chores and wallets. */
export function canManage(m: FMember, s: FSettings) {
  if (m.role === 'OWNER') return active(m);
  return m.role === 'ADULT' && active(m) && flag(m, 'manage', s.adultsManage);
}

/** Approve a spend request; nobody approves their own. */
export function canApprove(m: FMember, s: FSettings, requesterId?: string) {
  if (!active(m) || requesterId === m.id) return false;
  if (m.role === 'OWNER') return true;
  return m.role === 'ADULT' && flag(m, 'approve', s.adultsApprove);
}

/** Teens can always ask; adults only when the owner set a limit. */
export function canRequest(m: FMember, s: FSettings) {
  if (!active(m)) return false;
  if (m.role === 'TEEN') return true;
  return m.role === 'ADULT' && s.adultRequestOver != null;
}

/** Another member's private (personal) wallets are never visible, not even to the owner. */
export const canSeePrivate = (m: FMember, otherUserId: string) => !!m.userId && m.userId === otherUserId;

/** Child profiles and the growth chart: the owner, or a parent of that child. */
export function canManageChild(m: FMember, child: { parentUserId: string }) {
  if (!active(m)) return false;
  if (m.role === 'OWNER') return true;
  return m.role === 'ADULT' && !!m.userId && m.userId === child.parentUserId;
}

/** Roles, removal and family settings are the owner's. */
export const canAdminMembers = (m: FMember) => active(m) && m.role === 'OWNER';

/** Any adult or teen can leave at once and the owner cannot block it; an owner with others still in must hand over first. */
export function canLeave(m: FMember, activeOthers: number): boolean | 'TRANSFER' {
  if (!active(m) || m.role === 'CHILD') return false;
  if (m.role === 'OWNER' && activeOthers > 0) return 'TRANSFER';
  return true;
}

/** Pocket-money chores: the reward is posted only after a parent (owner or adult) confirms. */
export const canConfirmChore = (m: FMember, doerId: string) => isAdult(m) && m.id !== doerId;

/** Settle-up between adults: equal share of SPLIT expenses; returns minimal transfers. */
export function settleUp(adults: { id: string; name: string }[], paid: { memberId: string; amount: number }[]) {
  if (adults.length < 2) return { total: 0, share: 0, balances: [], transfers: [] as { from: string; to: string; amount: number }[] };
  const total = paid.reduce((s, p) => s + p.amount, 0);
  const share = total / adults.length;
  const bal = adults.map((a) => ({ id: a.id, name: a.name, paid: paid.filter((p) => p.memberId === a.id).reduce((s, p) => s + p.amount, 0) }));
  const net = bal.map((b) => ({ ...b, net: Math.round((b.paid - share) * 100) / 100 }));
  const cred = net.filter((n) => n.net > 0.005).map((n) => ({ ...n })).sort((a, b) => b.net - a.net);
  const debt = net.filter((n) => n.net < -0.005).map((n) => ({ ...n, net: -n.net })).sort((a, b) => b.net - a.net);
  const transfers: { from: string; to: string; amount: number }[] = [];
  for (const d of debt) for (const c of cred) {
    if (d.net <= 0.005) break;
    const x = Math.min(d.net, c.net);
    if (x > 0.005) { transfers.push({ from: d.id, to: c.id, amount: Math.round(x * 100) / 100 }); d.net -= x; c.net -= x; }
  }
  return { total, share: Math.round(share * 100) / 100, balances: net, transfers };
}

/** Budget alerts at 80% and 100% per category; returns the newly crossed level or null. */
export function budgetLevel(spent: number, limit: number, already?: number): 80 | 100 | null {
  if (limit <= 0) return null;
  const pct = (spent / limit) * 100;
  const lvl = pct >= 100 ? 100 : pct >= 80 ? 80 : null;
  if (!lvl || (already ?? 0) >= lvl) return null;
  return lvl;
}

/** Next allowance date after `d` (yyyy-mm-dd). */
export function nextAllowance(d: string, period: string) {
  const t = new Date(d + 'T00:00:00Z');
  if (period === 'MONTHLY') t.setUTCMonth(t.getUTCMonth() + 1); else t.setUTCDate(t.getUTCDate() + 7);
  return t.toISOString().slice(0, 10);
}

/** Today's chore doer from the rota: rotates by day number from the chore's creation date. */
export function rotaFor(rota: string[], date: string, start: string) {
  if (!rota.length) return null;
  const n = Math.round((Date.parse(date) - Date.parse(start)) / 86_400_000);
  return rota[((n % rota.length) + rota.length) % rota.length];
}

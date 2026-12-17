/**
 * Pure rules for the medicine assistant (Phase 3 M34) and the SMS money parser. No database, no clock of their own,
 * so they are easy to test. The app never suggests a dose: these only count pills the user typed.
 */

const DAY = 86_400_000;

export type Stock = { pillsLeft: number; perDay: number; countedAt: Date; warnDays: number; lastWarnAt?: Date | null; active?: boolean };

/** Estimated pills on hand now: the last count minus what the schedule used since. Never below zero. */
export function pillsNow(s: Stock, now: Date) {
  const days = Math.max(0, (now.getTime() - s.countedAt.getTime()) / DAY);
  return Math.max(0, Math.round((s.pillsLeft - s.perDay * days) * 10) / 10);
}

/**
 * Whole days the pills last at the current rate (0 = runs out today). Null when there is no daily use, or when the
 * pills were never counted (warnDays 0: a medicine added in onboarding by name and time only).
 */
export function daysLeft(s: Stock, now: Date) {
  if (!(s.perDay > 0) || s.warnDays === 0) return null;
  return Math.floor(pillsNow(s, now) / s.perDay);
}

export function runOutDate(s: Stock, now: Date) {
  const d = daysLeft(s, now);
  return d === null ? null : new Date(now.getTime() + d * DAY);
}

/** Warn once when the stock enters the warning window; again only after a refill or recount resets lastWarnAt. */
export function shouldWarn(s: Stock, now: Date) {
  if (s.active === false) return false;
  const d = daysLeft(s, now);
  if (d === null || d > s.warnDays) return false;
  return !s.lastWarnAt || s.lastWarnAt < s.countedAt;
}

const BN = '০১২৩৪৫৬৭৮৯';
export const bnNum = (n: number | string) => String(n).replace(/\d/g, (d) => BN[+d]);

/** "৫ দিনে শেষ হবে" / "Runs out in 5 days" (0 = today). */
export function refillLine(name: string, d: number) {
  if (d <= 0) return { en: `${name} runs out today`, bn: `${name} আজ শেষ হবে` };
  return { en: `${name} runs out in ${d} day${d === 1 ? '' : 's'}`, bn: `${name} ${bnNum(d)} দিনে শেষ হবে` };
}

// ---- SMS parser ---------------------------------------------------------------------------------------------------------

export type SmsPattern = { id: string; sender: string; senderIds: string[]; txType: string; regex: string; label: unknown; category?: string; active?: boolean; sortOrder?: number };
export type SmsResult = {
  patternId: string; sender: string; txType: 'INCOME' | 'EXPENSE' | 'TRANSFER'; label: unknown; category: string;
  amount: number; fee: number; balance: number | null; party: string; trxId: string;
};

export const MAX_SMS = 1200;

/** Bangla digits to ASCII, and odd spaces to plain ones. */
export function normalizeSms(s: string) {
  return String(s ?? '').slice(0, MAX_SMS).replace(/[০-৯]/g, (d) => String(BN.indexOf(d))).replace(/[   ]/g, ' ').replace(/\r/g, '');
}

/** "1,234.50" or "1234" to a number; null when it is not a sane amount. */
export function money(v: string | undefined) {
  if (!v) return null;
  const n = Number(v.replace(/,/g, '').trim());
  return Number.isFinite(n) && n >= 0 && n < 1e10 ? Math.round(n * 100) / 100 : null;
}

/** Shows only the end of a phone or account number: 01712345678 -> …678. */
export function maskParty(p: string) {
  const s = p.trim();
  if (/^\+?[\d\s-]{7,}$/.test(s)) return `…${s.replace(/\D/g, '').slice(-3)}`;
  return s.slice(0, 40);
}

/** Compiles an admin regex; null when it does not compile or is too long to be safe. */
export function compile(regex: string) {
  if (!regex || regex.length > 600) return null;
  try { return new RegExp(regex, 'is'); } catch { return null; }
}

/**
 * Tries each active pattern (sender hint first) and returns the first that yields an amount. The text is never kept:
 * callers pass it in and only get the parsed fields back.
 */
export function parseSms(text: string, patterns: SmsPattern[], senderHint?: string): SmsResult | null {
  const t = normalizeSms(text);
  if (t.trim().length < 8) return null;
  const hint = (senderHint ?? '').trim().toLowerCase();
  const low = t.toLowerCase();
  // The sender the user named comes first, then a sender whose name appears in the text, then the rest in order.
  const rank = (p: SmsPattern) => {
    const names = [p.sender, ...p.senderIds].map((x) => x.toLowerCase());
    if (hint && names.includes(hint)) return 0;
    return names.some((x) => x.length > 2 && low.includes(x)) ? 1 : 2;
  };
  const sorted = patterns.filter((p) => p.active !== false).sort((a, b) => rank(a) - rank(b) || (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
  for (const p of sorted) {
    const re = compile(p.regex);
    const m = re?.exec(t);
    const g = m?.groups ?? {};
    const amount = money(g.amount ?? g.amount2);
    if (!m || amount === null || amount === 0) continue;
    const txType = (['INCOME', 'EXPENSE', 'TRANSFER'].includes(p.txType) ? p.txType : 'EXPENSE') as SmsResult['txType'];
    return {
      patternId: p.id, sender: p.sender, txType, label: p.label, category: p.category ?? '',
      amount, fee: money(g.fee) ?? 0, balance: money(g.balance), party: maskParty(g.party ?? ''), trxId: (g.trxId ?? '').trim().slice(0, 40),
    };
  }
  return null;
}

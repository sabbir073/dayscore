/**
 * M52 (Master Part H.3): which story and which wisdom card a person sees. Pure rules, no database.
 * Stories and cards are reviewed text; nothing is generated here or by the AI helper.
 */
export const VIRTUES = ['HONESTY', 'PATIENCE', 'KINDNESS', 'HARD_WORK', 'PARENTS'] as const;
export const SITUATIONS = ['SICK', 'PREGNANT', 'RECOVERY', 'EXAM', 'MISSED', 'ANY'] as const;
export type Situation = (typeof SITUATIONS)[number];

export type StoryRow = { id: string; religionCode: string; sortOrder: number };
export type CardRow = { id: string; religionCode: string | null; situation: string; sortOrder: number };

const dayNo = (date: string) => Math.floor(Date.parse(`${date}T00:00:00Z`) / 86_400_000);

/** A story belongs to the person when it is for everyone (ALL) or for their own faith. No faith chosen = only ALL. */
export function storiesFor<T extends StoryRow>(rows: T[], religion: string | null): T[] {
  return rows.filter((r) => r.religionCode === 'ALL' || (!!religion && r.religionCode === religion)).sort((a, b) => a.sortOrder - b.sortOrder || a.id.localeCompare(b.id));
}

/**
 * Today's story: unread ones first, in order, own-faith and general stories taking turns by the day number; when all
 * are read the list starts again. The same person gets the same story all day.
 */
export function storyOfDay<T extends StoryRow>(rows: T[], religion: string | null, read: string[], date: string): T | null {
  const mine = storiesFor(rows, religion);
  if (!mine.length) return null;
  const unread = mine.filter((r) => !read.includes(r.id));
  const pool = unread.length ? unread : mine;
  return pool[dayNo(date) % pool.length];
}

export type Facts = { sick?: boolean; pregnant?: boolean; recovery?: boolean; examSoon?: boolean; missedYesterday?: number };

/** The one situation that matters most today. Health comes before plans; "missed" needs three or more items. */
export function situationOf(f: Facts): Situation {
  if (f.sick) return 'SICK';
  if (f.pregnant) return 'PREGNANT';
  if (f.recovery) return 'RECOVERY';
  if (f.examSoon) return 'EXAM';
  if ((f.missedYesterday ?? 0) >= 3) return 'MISSED';
  return 'ANY';
}

/** A card for the situation, from the person's faith or the general set; falls back to ANY. Changes each day. */
export function wisdomOfDay<T extends CardRow>(rows: T[], religion: string | null, situation: Situation, date: string): T | null {
  const mine = rows.filter((r) => !r.religionCode || (!!religion && r.religionCode === religion)).sort((a, b) => a.sortOrder - b.sortOrder || a.id.localeCompare(b.id));
  const exact = mine.filter((r) => r.situation === situation);
  const pool = exact.length ? exact : mine.filter((r) => r.situation === 'ANY');
  return pool.length ? pool[dayNo(date) % pool.length] : null;
}

/** Reading time from the words, 180 words a minute, at least 1. */
export function minutesOf(text: string): number {
  return Math.max(1, Math.round(text.trim().split(/\s+/).filter(Boolean).length / 180));
}

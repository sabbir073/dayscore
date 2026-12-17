/**
 * M52 (Master Part H.4): travel mode. On the days of a trip the person is a member of, the day follows the trip:
 * prayer times are worked out for the destination, exercise items rest (never "missed"), and Home shows the trip day.
 */
import { addDays, dstr, toDate, todayStr } from './common';
import { validZone } from './travel-places';

export type TripDay = { id: string; title: string; destination: string; day: number; days: number; placeSlug: string | null; tz?: string | null };

/** The trip that covers this date, if any. With two overlapping trips the one that started later wins. */
export function tripOn(tours: { id: string; title: string; destination: string; placeSlug: string | null; startDate: string; endDate: string; timezone?: string | null; lat?: number | null; lng?: number | null }[], date: string): TripDay | null {
  const hit = tours.filter((t) => t.startDate <= date && date <= t.endDate).sort((a, b) => b.startDate.localeCompare(a.startDate))[0];
  if (!hit) return null;
  const span = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);
  return { id: hit.id, title: hit.title, destination: hit.destination, placeSlug: hit.placeSlug, tz: hit.timezone ?? null, day: span(hit.startDate, date) + 1, days: span(hit.startDate, hit.endDate) + 1 };
}

/** Looks the trip up for a person, with the destination's coordinates when the place is in the catalog. */
export async function tripFor(db: any, userId: string, date: string): Promise<(TripDay & { lat?: number; lng?: number }) | null> {
  const rows = await db.tour.findMany({
    where: { members: { some: { userId } }, startDate: { lte: toDate(date) }, endDate: { gte: toDate(date) } },
    select: { id: true, title: true, destination: true, placeSlug: true, startDate: true, endDate: true, timezone: true, lat: true, lng: true },
  }).catch(() => []);
  const trip = tripOn(rows.map((t: any) => ({ ...t, startDate: dstr(t.startDate), endDate: dstr(t.endDate) })), date);
  if (!trip) return null;
  const place = trip.placeSlug ? await db.tourPlace.findUnique({ where: { slug: trip.placeSlug }, select: { lat: true, lng: true } }).catch(() => null) : null;
  const own = rows.find((t: any) => t.id === trip.id);
  return { ...trip, ...(place ? { lat: place.lat, lng: place.lng } : own?.lat != null && own?.lng != null ? { lat: own.lat, lng: own.lng } : {}) };
}

/**
 * The clock a person's day runs on: the trip's zone while that place's own date is inside the trip, else home. Decided
 * by the place's date, so the last trip day does not end early (or late) because home is hours ahead.
 */
export function tripClock(tours: { timezone: string | null; startDate: string; endDate: string }[], homeTz: string, at = new Date()): { tz: string; today: string } {
  for (const t of tours) {
    if (!validZone(t.timezone)) continue;
    const there = todayStr(t.timezone, at);
    if (t.startDate <= there && there <= t.endDate) return { tz: t.timezone, today: there };
  }
  return { tz: homeTz, today: todayStr(homeTz, at) };
}

export { addDays };

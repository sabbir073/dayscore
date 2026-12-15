/**
 * Places abroad that people from Bangladesh often travel to (umrah and hajj, treatment, work, family, holidays), with
 * their time zone and coordinates. A tour whose destination matches one of these follows that place's clock and prayer
 * times (Part J 20.7: "prayer-time and qibla switch to destination city"). Pure data; admin can still set a zone by hand.
 */
export type Abroad = { names: string[]; tz: string; lat: number; lng: number };

export const ABROAD: Abroad[] = [
  { names: ['makkah', 'mecca', 'মক্কা', 'umrah', 'উমরাহ', 'ওমরাহ', 'hajj', 'হজ'], tz: 'Asia/Riyadh', lat: 21.4225, lng: 39.8262 },
  { names: ['madinah', 'medina', 'মদিনা'], tz: 'Asia/Riyadh', lat: 24.4672, lng: 39.6111 },
  { names: ['jeddah', 'জেদ্দা'], tz: 'Asia/Riyadh', lat: 21.4858, lng: 39.1925 },
  { names: ['riyadh', 'রিয়াদ'], tz: 'Asia/Riyadh', lat: 24.7136, lng: 46.6753 },
  { names: ['dubai', 'দুবাই'], tz: 'Asia/Dubai', lat: 25.2048, lng: 55.2708 },
  { names: ['abu dhabi', 'আবুধাবি', 'আবু ধাবি'], tz: 'Asia/Dubai', lat: 24.4539, lng: 54.3773 },
  { names: ['doha', 'qatar', 'দোহা', 'কাতার'], tz: 'Asia/Qatar', lat: 25.2854, lng: 51.531 },
  { names: ['kuwait', 'কুয়েত'], tz: 'Asia/Kuwait', lat: 29.3759, lng: 47.9774 },
  { names: ['muscat', 'oman', 'মাস্কাট', 'ওমান'], tz: 'Asia/Muscat', lat: 23.588, lng: 58.3829 },
  { names: ['bahrain', 'manama', 'বাহরাইন'], tz: 'Asia/Bahrain', lat: 26.2285, lng: 50.586 },
  { names: ['kolkata', 'calcutta', 'কলকাতা'], tz: 'Asia/Kolkata', lat: 22.5726, lng: 88.3639 },
  { names: ['delhi', 'দিল্লি'], tz: 'Asia/Kolkata', lat: 28.6139, lng: 77.209 },
  { names: ['chennai', 'চেন্নাই'], tz: 'Asia/Kolkata', lat: 13.0827, lng: 80.2707 },
  { names: ['vellore', 'ভেলোর'], tz: 'Asia/Kolkata', lat: 12.9165, lng: 79.1325 },
  { names: ['mumbai', 'মুম্বাই'], tz: 'Asia/Kolkata', lat: 19.076, lng: 72.8777 },
  { names: ['bangalore', 'bengaluru', 'ব্যাঙ্গালোর', 'বেঙ্গালুরু'], tz: 'Asia/Kolkata', lat: 12.9716, lng: 77.5946 },
  { names: ['hyderabad', 'হায়দরাবাদ'], tz: 'Asia/Kolkata', lat: 17.385, lng: 78.4867 },
  { names: ['darjeeling', 'দার্জিলিং'], tz: 'Asia/Kolkata', lat: 27.041, lng: 88.2663 },
  { names: ['shillong', 'শিলং'], tz: 'Asia/Kolkata', lat: 25.5788, lng: 91.8933 },
  { names: ['agartala', 'আগরতলা'], tz: 'Asia/Kolkata', lat: 23.8315, lng: 91.2868 },
  { names: ['ajmer', 'আজমির'], tz: 'Asia/Kolkata', lat: 26.4499, lng: 74.6399 },
  { names: ['kathmandu', 'nepal', 'কাঠমান্ডু', 'নেপাল'], tz: 'Asia/Kathmandu', lat: 27.7172, lng: 85.324 },
  { names: ['thimphu', 'bhutan', 'থিম্পু', 'ভুটান'], tz: 'Asia/Thimphu', lat: 27.4728, lng: 89.639 },
  { names: ['bangkok', 'thailand', 'ব্যাংকক', 'থাইল্যান্ড'], tz: 'Asia/Bangkok', lat: 13.7563, lng: 100.5018 },
  { names: ['kuala lumpur', 'malaysia', 'কুয়ালালামপুর', 'মালয়েশিয়া'], tz: 'Asia/Kuala_Lumpur', lat: 3.139, lng: 101.6869 },
  { names: ['singapore', 'সিঙ্গাপুর'], tz: 'Asia/Singapore', lat: 1.3521, lng: 103.8198 },
  { names: ['maldives', 'male', 'মালদ্বীপ'], tz: 'Indian/Maldives', lat: 4.1755, lng: 73.5093 },
  { names: ['colombo', 'sri lanka', 'কলম্বো', 'শ্রীলঙ্কা'], tz: 'Asia/Colombo', lat: 6.9271, lng: 79.8612 },
  { names: ['istanbul', 'turkey', 'ইস্তাম্বুল', 'তুরস্ক'], tz: 'Europe/Istanbul', lat: 41.0082, lng: 28.9784 },
  { names: ['london', 'লন্ডন'], tz: 'Europe/London', lat: 51.5074, lng: -0.1278 },
  { names: ['new york', 'নিউইয়র্ক', 'নিউ ইয়র্ক'], tz: 'America/New_York', lat: 40.7128, lng: -74.006 },
  { names: ['toronto', 'টরন্টো'], tz: 'America/Toronto', lat: 43.6532, lng: -79.3832 },
  { names: ['sydney', 'সিডনি'], tz: 'Australia/Sydney', lat: -33.8688, lng: 151.2093 },
  { names: ['tokyo', 'টোকিও'], tz: 'Asia/Tokyo', lat: 35.6762, lng: 139.6503 },
  { names: ['rome', 'italy', 'রোম', 'ইতালি'], tz: 'Europe/Rome', lat: 41.9028, lng: 12.4964 },
];

const clean = (s: string) => (s ?? '').normalize('NFC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();
/** The place a free-text destination names, by whole words ("Umrah 2027: Makkah and Madinah" → Makkah). The first name found in the text wins. */
export function matchAbroad(destination: string): Abroad | null {
  const text = ` ${clean(destination)} `;
  let best: { at: number; place: Abroad } | null = null;
  for (const place of ABROAD) for (const n of place.names) {
    const at = text.indexOf(` ${clean(n)} `);
    if (at >= 0 && (!best || at < best.at)) best = { at, place };
  }
  return best?.place ?? null;
}
export function validZone(tz: unknown): tz is string {
  if (typeof tz !== 'string' || !/^[A-Za-z_]+\/[A-Za-z_+-]+(\/[A-Za-z_]+)?$/.test(tz)) return false;
  try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); return true; } catch { return false; }
}
/** Zone and coordinates to store on a tour: nothing for a place in the Bangladesh catalog, the match for a known place abroad. */
export function tourPlaceFor(destination: string, placeSlug: string | null | undefined, given?: { timezone?: unknown }): { timezone: string | null; lat: number | null; lng: number | null } {
  if (placeSlug) return { timezone: null, lat: null, lng: null };
  const m = matchAbroad(destination);
  const tz = validZone(given?.timezone) ? given!.timezone as string : m?.tz ?? null;
  return { timezone: tz === 'Asia/Dhaka' ? null : tz, lat: m?.lat ?? null, lng: m?.lng ?? null };
}

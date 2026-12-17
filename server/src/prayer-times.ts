/**
 * Part K.2 "prayers keep their real time": the five daily prayer times for a date and place, from the standard solar
 * formulas (sun declination and equation of time, low-precision almanac series). Same methods as the app's adhan_dart
 * settings: Karachi (default in Bangladesh), MWL, Umm al-Qura, Egypt, Dubai, Singapore; Hanafi or Shafi Asr.
 */

const METHODS: Record<string, { fajr: number; isha: number | { minutes: number } }> = {
  KARACHI: { fajr: 18, isha: 18 }, MWL: { fajr: 18, isha: 17 }, EGYPT: { fajr: 19.5, isha: 17.5 },
  UMM_AL_QURA: { fajr: 18.5, isha: { minutes: 90 } }, DUBAI: { fajr: 18.2, isha: 18.2 }, SINGAPORE: { fajr: 20, isha: 18 },
};

const rad = (d: number) => (d * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;
const fix = (a: number, b: number) => ((a % b) + b) % b;

function sun(jd: number) {
  const D = jd - 2451545.0;
  const g = fix(357.529 + 0.98560028 * D, 360);
  const q = fix(280.459 + 0.98564736 * D, 360);
  const L = fix(q + 1.915 * Math.sin(rad(g)) + 0.02 * Math.sin(rad(2 * g)), 360);
  const e = 23.439 - 0.00000036 * D;
  const RA = fix(deg(Math.atan2(Math.cos(rad(e)) * Math.sin(rad(L)), Math.cos(rad(L)))) / 15, 24);
  return { decl: deg(Math.asin(Math.sin(rad(e)) * Math.sin(rad(L)))), eqt: q / 15 - RA };
}

/** Prayer times as 'HH:MM' local clock strings for [date] ('YYYY-MM-DD'), at [lat],[lng] with UTC offset [tz] hours. */
export function prayerTimes(date: string, opts: { lat?: number; lng?: number; tz?: number; method?: string; madhab?: string } = {}) {
  const lat = opts.lat ?? 23.8103, lng = opts.lng ?? 90.4125, tz = opts.tz ?? 6;
  const m = METHODS[opts.method ?? 'KARACHI'] ?? METHODS.KARACHI;
  const [y, mo, d] = date.split('-').map(Number);
  const jd = Date.UTC(y, mo - 1, d) / 86_400_000 + 2440587.5 - lng / 360;
  const at = (t: number) => sun(jd + t / 24);
  const noon = (t: number) => fix(12 - at(t).eqt, 24);
  // Hour angle (hours) at which the sun is [angle] degrees below the horizon (negative = above).
  const hourAngle = (angle: number, t: number) => {
    const { decl } = at(t);
    const v = (-Math.sin(rad(angle)) - Math.sin(rad(decl)) * Math.sin(rad(lat))) / (Math.cos(rad(decl)) * Math.cos(rad(lat)));
    return deg(Math.acos(Math.max(-1, Math.min(1, v)))) / 15;
  };
  const asrAngle = (t: number) => {
    const { decl } = at(t);
    const f = opts.madhab === 'SHAFI' ? 1 : 2;
    return -deg(Math.atan(1 / (f + Math.tan(rad(Math.abs(lat - decl))))));
  };
  // Two passes refine each time with the sun's position at that time.
  const solve = (fn: (t: number) => number, guess: number) => fn(fn(guess));
  const dhuhr = solve((t) => noon(t), 12);
  const fajr = solve((t) => noon(t) - hourAngle(m.fajr, t), 5);
  const sunrise = solve((t) => noon(t) - hourAngle(0.833, t), 6);
  const asr = solve((t) => noon(t) + hourAngle(asrAngle(t), t), 15);
  const maghrib = solve((t) => noon(t) + hourAngle(0.833, t), 18);
  const isha = typeof m.isha === 'number' ? solve((t) => noon(t) + hourAngle(m.isha as number, t), 19.5) : maghrib + m.isha.minutes / 60;
  const clock = (h: number, add = 0) => {
    const x = Math.round(fix(h + tz - lng / 15, 24) * 60) + add;
    const v = fix(x, 1440);
    return `${String(Math.floor(v / 60)).padStart(2, '0')}:${String(v % 60).padStart(2, '0')}`;
  };
  // adhan-style safety minutes: dhuhr +1 (after the zenith), maghrib after sunset.
  return { fajr: clock(fajr), sunrise: clock(sunrise), dhuhr: clock(dhuhr, 1), asr: clock(asr), maghrib: clock(maghrib), isha: clock(isha) };
}

/** UTC offset in hours of an IANA zone on a date (Asia/Dhaka = 6). */
export function tzOffset(zone: string, date: string) {
  try {
    const d = new Date(`${date}T12:00:00Z`);
    const local = new Date(d.toLocaleString('en-US', { timeZone: zone }));
    const utc = new Date(d.toLocaleString('en-US', { timeZone: 'UTC' }));
    return Math.round(((local.getTime() - utc.getTime()) / 3_600_000) * 4) / 4;
  } catch {
    return 6;
  }
}

const KEYS = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'] as const;
/** Which of the five prayers a task is, from its template id or English title. */
export function prayerKey(t: { templateId?: string | null; title?: unknown }): (typeof KEYS)[number] | null {
  const id = t.templateId?.replace(/^tpl_/, '');
  if (id && (KEYS as readonly string[]).includes(id)) return id as (typeof KEYS)[number];
  const en = String((t.title as { en?: string } | null)?.en ?? '').toLowerCase();
  return KEYS.find((k) => en.startsWith(k) || en.startsWith(k === 'dhuhr' ? 'zuhr' : k)) ?? null;
}

import { FESTIVAL_ACCENTS } from './festival-accents';
import { OWN_LIMITS } from './own-lists';
/**
 * M54 (Master L.2): the one list of every setting the server or the app reads from AppConfig. Admin → Settings draws
 * an editor for each entry; settings.spec.ts (`admin:coverage`) fails when code reads a key that is not listed here.
 * `def` is what applies while the row is missing. `owner: true` needs SUPER_ADMIN (prices, budgets, eligibility, AI).
 */
import { PREG_RULES } from './pregnancy';
import { BENEFIT_DEFAULTS } from './diet-chart';
import { LOOP_DEFAULTS } from './loop';
import { BMI_CUTS } from './lifeplan';

export type Setting = { key: string; page: string; label: string; note: string; def?: unknown; owner?: boolean; readOnly?: boolean };

export const HOME_LAYOUT = {
  sections: [
    { key: 'score', on: true }, { key: 'now', on: true }, { key: 'mood', on: true }, { key: 'banners', on: true }, { key: 'daylist', on: true },
    { key: 'circles', on: true }, { key: 'companion', on: true }, { key: 'tiles', on: true }, { key: 'survey', on: true }, { key: 'lesson', on: true }, { key: 'story', on: true }, { key: 'wisdom', on: true },
  ],
  tabs: {
    home: { bn: 'হোম', en: 'Home' }, plan: { bn: 'প্ল্যান', en: 'Plan' }, companion: { bn: 'সঙ্গী', en: 'Companion' },
    report: { bn: 'রিপোর্ট', en: 'Report' }, profile: { bn: 'প্রোফাইল', en: 'Profile' },
  },
};

export const SETTINGS: Setting[] = [
  { key: 'home.layout', page: 'Home layout', label: 'Home sections and tab names', note: 'Order of the Home sections (top to bottom), which ones show, and the name under each bottom tab.', def: HOME_LAYOUT },
  { key: 'app', page: 'App', label: 'App basics', note: 'Name, support email and default language.' },
  { key: 'app.version', page: 'App', label: 'App version and update notice', note: 'Latest and minimum version, store link and the note in the update dialog.', def: { latest: '1.0.0', min: '1.0.0', url: '', note: { bn: '', en: '' } } },
  { key: 'theme', page: 'Design', label: 'Brand colours', note: 'Main colours the app reads at launch.' },
  { key: 'texts', page: 'Texts', label: 'App texts', note: 'Short texts by key, Bangla and English.' },
  { key: 'money.ownLists', page: 'Money', label: 'Own categories and items', note: 'How many categories and bazar items one person may add, and the units offered for a bazar item.', def: OWN_LIMITS },
  { key: 'popups', page: 'Popups', label: 'Popup limits', note: 'How many admin popups one person may see in a day.', def: { maxPerDay: 2 } },
  { key: 'pregnancy.rules', page: 'Pregnancy', label: 'Pregnancy rules', note: 'Kick-count target, contraction rule, weight-gain ranges, BP and sugar limits, visit weeks and Td doses. Change only with a doctor\'s advice.', def: PREG_RULES },
  { key: 'loop.defaults', page: 'Daily loop', label: 'Reminders, deadlines and late credit', note: 'Daily push budget, early-reminder lead times (minutes), window deadlines, repeat policy and the share of points for a late tick.', def: LOOP_DEFAULTS },
  { key: 'festival.accents', page: 'Faith', label: 'Festival greetings and accent colours', note: 'Per festival (its id without the year): the greeting on Home, the accent colour (#RRGGBB) and an icon. tone SOLEMN shows a quiet line and no colour.', def: FESTIVAL_ACCENTS },
  { key: 'streak.freezes', page: 'Daily loop', label: 'Streak freezes', note: 'Free and premium freezes per month.', def: { free: 2, premium: 4 } },
  { key: 'whyByCategory', page: 'Messages', label: '"Why this matters" lines', note: 'One line per plan category.' },
  { key: 'identitySuggestions', page: 'Messages', label: 'Identity lines', note: 'Suggested "I am someone who..." lines by area.' },
  { key: 'fitnessLines', page: 'Messages', label: 'Fitness coaching lines', note: 'Lines shown during runs and workouts.' },
  { key: 'prayerAlerts', page: 'Notifications', label: 'Prayer alert sounds and modes', note: 'The sounds and modes offered for prayer alerts.' },
  { key: 'nutrition', page: 'Nutrition', label: 'Diet targets, floors and benefit tags', note: 'Largest daily deficit, calorie floors, and the amount of each nutrient a meal needs before its benefit chip shows (benefits).', def: { maxDeficit: 500, kcalFloorMen: 1500, kcalFloorWomen: 1200, benefits: BENEFIT_DEFAULTS } },
  { key: 'portionWords', page: 'Nutrition', label: 'Portion words', note: 'Household measures (handful, cup...) in grams.' },
  { key: 'lifeplan.bmi', page: 'Health rules', label: 'BMI cut-offs', note: 'Under / normal / over limits used by the life analysis and popups.', def: BMI_CUTS },
  { key: 'conditions', page: 'Health rules', label: 'Health conditions list', note: 'The conditions a person can pick.' },
  { key: 'health.visitQuestions', page: 'Health rules', label: 'Doctor-visit questions', note: 'Suggested questions by visit type.' },
  { key: 'safety', page: 'Safety', label: 'Safety sheet', note: 'Red-flag signs and the help contacts shown on the safety sheet.' },
  { key: 'growth.standards', page: 'Kids', label: 'WHO growth tables', note: 'Managed on the Kids page (needs a medical approval).', readOnly: true },
  { key: 'kids.stickers', page: 'Kids', label: 'Kid stickers', note: 'Stickers a parent can give.' },
  { key: 'family.categories', page: 'Family', label: 'Family money categories', note: 'Categories for shared spending.' },
  { key: 'family.allowancePresets', page: 'Family', label: 'Pocket money presets', note: 'Suggested amounts by age.' },
  { key: 'faith.pilgrimage', page: 'Faith', label: 'Hajj and Umrah sources', note: 'Source note shown with the rites.' },
  { key: 'quran.display', page: 'Faith', label: 'Quran reader defaults', note: 'Default view, font size and translations.' },
  { key: 'review', page: 'Faith', label: 'Review switches', note: 'Which content has passed review.' },
  { key: 'zakat', page: 'Faith', label: 'Zakat numbers', note: 'Rate, nisab weights and metal prices.' },
  { key: 'learnChecks', page: 'Faith', label: 'Lesson check questions', note: 'Quiz questions by lesson.' },
  { key: 'occasionPresets', page: 'Money', label: 'Occasion budgets', note: 'Preset occasions with their length.' },
  { key: 'savingsPresets', page: 'Money', label: 'Savings goal presets', note: 'Preset goals with target amounts.' },
  { key: 'routineQuiz', page: 'Plans', label: 'Routine quiz', note: 'Questions that pick a starting routine.' },
  { key: 'weather', page: 'Home layout', label: 'Weather card fallback', note: 'Text shown when no live weather is set up.' },
  { key: 'social', page: 'Community', label: 'Circle and chat limits', note: 'Circle size, circles per person, nudges a day.' },
  { key: 'board', page: 'Community', label: 'Leaderboard rules', note: 'Minimum days and score to appear.' },
  { key: 'referral', page: 'Growth', label: 'Referral reward', note: 'Reward days, qualifying days and the monthly cap.', owner: true },
  { key: 'ads', page: 'Growth', label: 'Ad units and limits', note: 'Ad unit ids and how often ads show.', owner: true },
  { key: 'limits', page: 'AI', label: 'Free and premium limits', note: 'AI messages a day per plan and other plan limits.', owner: true },
  { key: 'billing', page: 'Payments', label: 'Billing options', note: 'Family size, pending time and the web checkout link.', owner: true },
  { key: 'eligibility.rules', page: 'Eligibility', label: 'Who sees which feature', note: 'Overrides of the built-in audience rules, by feature key.', def: {}, owner: true },
  { key: 'p3.switchedOn', page: 'Features', label: 'Features switched on by releases', note: 'Kept by the system so a redeploy never undoes an admin OFF.', readOnly: true },
];

export const settingOf = (key: string) => SETTINGS.find((s) => s.key === key) ?? null;

/** A new value must keep the outer shape (list stays a list, group stays a group) so a typo cannot break the app. */
export function shapeError(next: unknown, like: unknown): string | null {
  if (next === null || next === undefined) return 'The value is empty';
  if (like === null || like === undefined) return null;
  if (Array.isArray(like) !== Array.isArray(next)) return Array.isArray(like) ? 'This setting must stay a list' : 'This setting must stay a group of fields';
  if (typeof like !== typeof next) return `This setting must stay a ${typeof like}`;
  if (!Array.isArray(like) && typeof like === 'object') {
    for (const [k, v] of Object.entries(like as object)) {
      const n = (next as any)[k];
      if (n === undefined || n === null) continue;
      if (typeof v === 'number' && typeof n !== 'number') return `"${k}" must be a number`;
      if (typeof v === 'boolean' && typeof n !== 'boolean') return `"${k}" must be on or off`;
    }
  }
  return JSON.stringify(next).length > 400_000 ? 'The value is too large' : null;
}

export type SettingChange = { path: string; before: unknown; after: unknown };

/**
 * L.2 preview: every field that differs between the live value and a draft, as "a.b.2" paths.
 * Lists of plain values are compared whole; lists of groups are compared item by item.
 */
export function settingChanges(before: unknown, after: unknown, path = '', out: SettingChange[] = []): SettingChange[] {
  const same = JSON.stringify(before) === JSON.stringify(after);
  if (same) return out;
  const obj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
  const groups = (v: unknown): v is unknown[] => Array.isArray(v) && v.some((x) => x && typeof x === 'object');
  if (obj(before) && obj(after)) {
    for (const k of [...new Set([...Object.keys(before), ...Object.keys(after)])]) settingChanges(before[k], after[k], path ? `${path}.${k}` : k, out);
  } else if (groups(before) && groups(after)) {
    for (let i = 0; i < Math.max(before.length, after.length); i++) settingChanges(before[i], after[i], `${path}.${i + 1}`, out);
  } else out.push({ path: path || 'value', before: before ?? null, after: after ?? null });
  return out;
}

/** Roles that see drafts in the app (L.2 "preview"). */
export const PREVIEW_ROLES = ['SUPER_ADMIN', 'ADMIN', 'QA_TESTER'];

/**
 * M54 (Master L.1): the pages a popup can be put on and, for pointer tips, the elements on each page.
 * The app tags the same widgets with these keys (app/lib/ui/popup_host.dart, `UiKey`); ui-keys.spec.ts fails when the
 * two lists differ, so a key picked in admin always exists in the app.
 */
import { L, l } from './common';

export type PageDef = { route: string; name: L; keys: { key: string; name: L }[] };

export const PAGES: PageDef[] = [
  { route: '/home', name: l('Home', 'হোম'), keys: [
    { key: 'home.done', name: l('Done button on the "now" card', '"এখন যা করার" কার্ডের শেষ বোতাম') },
    { key: 'home.score', name: l('Today\'s score', 'আজকের স্কোর') },
    { key: 'home.bell', name: l('Notifications bell', 'নোটিফিকেশন ঘণ্টা') },
    { key: 'home.daylist', name: l('Day list', 'দিনের তালিকা') },
    { key: 'home.add', name: l('Add a task', 'কাজ যোগ') },
    { key: 'home.voice', name: l('Voice entry button', 'বলে লেখার বোতাম') },
  ] },
  { route: '/plan', name: l('Plan', 'পরিকল্পনা'), keys: [
    { key: 'plan.new', name: l('New plan button', 'নতুন পরিকল্পনা বোতাম') },
  ] },
  { route: '/companion', name: l('Companion', 'সঙ্গী'), keys: [
    { key: 'companion.input', name: l('Message box', 'বার্তা লেখার ঘর') },
    { key: 'companion.menu', name: l('Menu', 'মেনু') },
  ] },
  { route: '/report', name: l('Report', 'রিপোর্ট'), keys: [] },
  { route: '/profile', name: l('Profile', 'প্রোফাইল'), keys: [{ key: 'profile.settings', name: l('Settings', 'সেটিংস') }] },
  { route: '/room', name: l('Motivation room', 'মোটিভেশন রুম'), keys: [] },
  { route: '/diet/chart', name: l('Diet chart', 'ডায়েট চার্ট'), keys: [] },
  { route: '/gym/setup', name: l('Gym plan setup', 'জিম প্ল্যান সেটআপ'), keys: [] },
  { route: '/gym/session', name: l('Gym session (popups never show while it runs)', 'জিম সেশন (চলাকালে পপআপ দেখায় না)'), keys: [] },
  { route: '/health/medicines', name: l('Medicines', 'ওষুধ'), keys: [{ key: 'meds.add', name: l('Add medicine', 'ওষুধ যোগ') }] },
  { route: '/sick', name: l('Sick-day care (popups never show here)', 'অসুস্থ দিনের যত্ন (এখানে পপআপ দেখায় না)'), keys: [] },
  { route: '/faith', name: l('Faith', 'ধর্ম'), keys: [] },
  { route: '/quran', name: l('Quran', 'কুরআন'), keys: [] },
  { route: '/finance', name: l('Money', 'টাকা'), keys: [{ key: 'finance.add', name: l('Add income or expense', 'আয় বা খরচ যোগ') }] },
  { route: '/trips', name: l('Tours', 'ট্যুর'), keys: [] },
  { route: '/community', name: l('Community', 'কমিউনিটি'), keys: [] },
  { route: '/fitness', name: l('Fitness', 'ফিটনেস'), keys: [] },
  { route: '/plan/builder', name: l('Plan builder', 'প্ল্যান বিল্ডার'), keys: [] },
  { route: '/life', name: l('Onboarding questions (only popups that target this page)', 'শুরুর প্রশ্ন (শুধু এই পেজের পপআপ)'), keys: [] },
  { route: '/settings', name: l('Settings', 'সেটিংস'), keys: [] },
  { route: '/premium', name: l('Premium (popups never show on payment)', 'প্রিমিয়াম (পেমেন্টে পপআপ দেখায় না)'), keys: [] },
];

/** L.1 rule 7: never over these, whatever admin picked. `/life` and `/onboarding` only take popups that name them. */
export const NEVER_ROUTES = ['/sick', '/safety', '/gym/session', '/fitness/session', '/play', '/guide', '/activity', '/exercise', '/run', '/premium', '/checkout', '/subscription', '/kid-mode', '/off'];
export const ONLY_IF_TARGETED = ['/life', '/onboarding', '/splash', '/welcome', '/signin', '/signup', '/auth', '/forgot', '/verify', '/verify-email'];

/** Events the app reports to PopupHost (trigger "after an event"). */
export const EVENTS: { key: string; name: L }[] = [
  { key: 'plan_saved', name: l('First plan saved', 'প্রথম পরিকল্পনা সেভ') },
  { key: 'missed3', name: l('Three missed items', 'তিনটি কাজ বাদ') },
  { key: 'gym_done', name: l('First gym session finished', 'প্রথম জিম সেশন শেষ') },
  { key: 'festival', name: l('A festival day', 'উৎসবের দিন') },
  { key: 'app_update', name: l('After an app update', 'অ্যাপ আপডেটের পর') },
  { key: 'day_closed', name: l('Day closed at night', 'রাতে দিন শেষ করা') },
  { key: 'med_added', name: l('A medicine was added', 'ওষুধ যোগ হয়েছে') },
];

export const POSES = ['wave', 'joy', 'calm', 'worried', 'sad'];

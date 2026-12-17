'use client';

import { Bug, FlaskConical, Languages, Film, Image as ImageIcon, Building2, MessageSquareText, CreditCard, KeyRound, ToggleRight, Apple, Bell, BookOpen, CalendarDays, Check, Flame, HeartPulse, Home, LayoutGrid, LogOut, Moon, PlayCircle, Plus, Search, Settings, ShieldCheck, Sparkles, Trash2, User, Users as UsersIcon, Wallet, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { REVIEWERS, Session, api, getSession, signIn, signOut } from '@/lib/api';
import { FeaturesPage } from './p3/features';
import { IntegrationsPage } from './p3/integrations';
import { AnimationsPage } from './p3/animations';
import { QuranPage } from './p3/quran';
import { KidsPage } from './p3/kids';
import { BillingPage, OrgsPage } from './p3/billing';
import { SmsPatternsPage } from './p3/sms';
import { OnboardingPage } from './p3/onboarding';
import { PopupsPage } from './p3/popups';
import { CrashesPage } from './p3/crashes';
import { ControlsPage } from './p3/controls';
import { ChatPhotosPage, DishPhotosPage, WeekPicturesPage, VideosPage } from './p3/media';
import { ExperimentsPage, LanguagesPage } from './p3/platform';
import { CoveragePage, QaPage, ShareFunnelPage } from './p3/qa';
import { Cell, Drawer, Header, LANG, StatusPill, isText, lx, nice, setLang as setUiLang, t, useLoad, when } from '@/lib/ui';


type Page = { qa?: boolean; reviewer?: boolean; key: string; label: [string, string]; icon: any; content?: string; sub?: [string, string]; filter?: { field: string; values: string[] } };
const PAGES: Page[] = [
  { key: 'overview', label: ['Overview', 'সারসংক্ষেপ'], icon: Home },
  { key: 'users', label: ['Users', 'ব্যবহারকারী'], icon: User },
  { qa: true, key: 'qa', label: ['QA and verify', 'QA ও যাচাই'], icon: ShieldCheck },
  { key: 'crashes', label: ['Crash reports', 'ক্র্যাশ রিপোর্ট'], icon: Bug },
  { key: 'features', label: ['Feature control', 'ফিচার নিয়ন্ত্রণ'], icon: ToggleRight },
  { key: 'integrations', label: ['Integrations and keys', 'ইন্টিগ্রেশন ও কী'], icon: KeyRound },
  { key: 'billing', label: ['Payments', 'পেমেন্ট'], icon: CreditCard },
  { key: 'orgs', label: ['Institutions', 'প্রতিষ্ঠান'], icon: Building2 },
  { key: 'sms', label: ['SMS patterns', 'SMS প্যাটার্ন'], icon: MessageSquareText },
  { key: 'onboarding', label: ['Onboarding questions', 'অনবোর্ডিং প্রশ্ন'], icon: MessageSquareText },
  { key: 'popups', label: ['Popups', 'পপআপ'], icon: MessageSquareText },
  { key: 'controls', label: ['App controls', 'অ্যাপ কন্ট্রোল'], icon: Settings },
  { key: 'experiments', label: ['Experiments', 'পরীক্ষা (A/B)'], icon: FlaskConical },
  { key: 'languages', label: ['Languages', 'ভাষা'], icon: Languages },
  { key: 'task-templates', label: ['Task library', 'কাজের তালিকা'], icon: Check, content: 'task-templates', sub: ['Tasks the app can suggest to users.', 'অ্যাপ যে কাজগুলো সাজেস্ট করে।'], filter: { field: 'category', values: ['FAITH', 'FITNESS', 'FOOD', 'STUDY', 'MIND', 'FAMILY'] } },
  { key: 'programs', label: ['Programs', 'প্রোগ্রাম'], icon: LayoutGrid, content: 'programs', sub: ['Multi-day plans users can join.', 'ব্যবহারকারীরা যে পরিকল্পনায় যোগ দেন।'], filter: { field: 'status', values: ['PUBLISHED', 'REVIEW', 'DRAFT'] } },
  { key: 'faith', label: ['Faith content', 'ধর্মীয় কনটেন্ট'], icon: Moon, content: 'faith', sub: ['Duas, verses and reminders, by religion. Every item needs a reference.', 'দোয়া, আয়াত ও স্মরণ। প্রতিটির সূত্র লাগবে।'], filter: { field: 'religionCode', values: ['ISLAM', 'HINDUISM', 'BUDDHISM', 'CHRISTIANITY', 'OTHER'] } },
  { key: 'messages', label: ['Companion messages', 'সঙ্গীর বার্তা'], icon: Sparkles, content: 'messages', sub: ['Short notes shown on the Home screen.', 'হোম স্ক্রিনে দেখানো ছোট বার্তা।'], filter: { field: 'moment', values: ['MORNING', 'AFTERNOON', 'EVENING', 'NIGHT', 'LOW_SCORE'] } },
  { reviewer: true, key: 'quran', label: ['Quran', 'কুরআন'], icon: BookOpen },
  { reviewer: true, key: 'kids', label: ['Child growth data', 'শিশুর বৃদ্ধির ডেটা'], icon: HeartPulse },
  { reviewer: true, key: 'review', label: ['Review queue', 'যাচাইয়ের সারি'], icon: ShieldCheck },
  { key: 'routines', label: ['Guided routines', 'গাইডেড রুটিন'], icon: PlayCircle, content: 'routines', sub: ['Routines the player runs, step by step. Steps live under Settings → Routine steps.', 'প্লেয়ারে চলা রুটিন। ধাপগুলো সেটিংস → রুটিনের ধাপে।'], filter: { field: 'type', values: ['EXERCISE', 'STRETCH', 'BREATHING', 'PRAYER', 'FACE', 'KIDS', 'RECOVERY'] } },
  { key: 'videos', label: ['Activity videos', 'অ্যাক্টিভিটির ভিডিও'], icon: Film },
  { key: 'dish-photos', label: ['Dish photos', 'রান্নার ছবি'], icon: ImageIcon },
  { key: 'week-pictures', label: ['Weekly baby pictures', 'সপ্তাহের বাচ্চার ছবি'], icon: ImageIcon },
  { key: 'chat-photos', label: ['Chat photos', 'চ্যাটের ছবি'], icon: ImageIcon },
  { key: 'coverage', label: ['How-to media', 'কীভাবে-করবেন মিডিয়া'], icon: Film },
  { key: 'share-funnel', label: ['Share funnel', 'শেয়ার ফানেল'], icon: Sparkles },
  { reviewer: true, key: 'hadith', label: ['Hadith', 'হাদিস'], icon: BookOpen, content: 'hadith', sub: ['Daily hadith with collection, number and grade. New ones wait for a faith reviewer.', 'সংকলন, নম্বর ও মানসহ দৈনিক হাদিস। নতুনগুলো ধর্মীয় যাচাইকারীর অপেক্ষায়।'], filter: { field: 'status', values: ['PUBLISHED', 'REVIEW', 'DRAFT'] } },
  { reviewer: true, key: 'animations', label: ['Exercise animations', 'ব্যায়ামের অ্যানিমেশন'], icon: PlayCircle },
  { key: 'activities', label: ['Activity library', 'অ্যাক্টিভিটি'], icon: Flame, content: 'activities', sub: ['Single moves, breaths and prayer steps used by routines.', 'রুটিনে ব্যবহৃত একক নড়াচড়া, শ্বাস ও নামাজের ধাপ।'], filter: { field: 'kind', values: ['EXERCISE', 'STRETCH', 'BREATHING', 'PRAYER', 'FACE', 'KIDS', 'RECOVERY'] } },
  { key: 'foods', label: ['Food library', 'খাবারের তালিকা'], icon: Apple, content: 'foods', sub: ['Bangladeshi foods with nutrition per 100 g and condition tags.', 'বাংলাদেশি খাবার, প্রতি ১০০ গ্রামে পুষ্টি ও রোগভিত্তিক ট্যাগ।'], filter: { field: 'group', values: ['GRAIN', 'PULSE', 'VEGETABLE', 'LEAFY', 'FRUIT', 'FISH', 'MEAT', 'EGG_DAIRY', 'DISH', 'SNACK', 'SWEET', 'DRINK'] } },
  { key: 'conditions', label: ['Health rules', 'স্বাস্থ্য নিয়ম'], icon: HeartPulse, content: 'conditions', sub: ['What the app changes for each condition. Must be approved by a medical reviewer.', 'প্রতিটি রোগে অ্যাপ কী বদলায়। চিকিৎসা-যাচাইকারীর অনুমোদন লাগবে।'], filter: { field: 'status', values: ['PUBLISHED', 'REVIEW', 'DRAFT'] } },
  { key: 'care-guides', label: ['Care guides', 'যত্নের গাইড'], icon: HeartPulse, content: 'care-guides', sub: ['Sick-day guides: hospital signs first, then home care, food and when to see a doctor.', 'অসুস্থ দিনের গাইড: আগে হাসপাতালের লক্ষণ, তারপর ঘরের যত্ন, খাবার ও কখন ডাক্তার।'] },
  { key: 'generic-info', label: ['Medicine notes', 'ওষুধের তথ্য'], icon: HeartPulse, content: 'generic-info', sub: ['The short "what it is for" line shown for each medicine generic. A medical reviewer should check each one.', 'প্রতিটি জেনেরিকের জন্য দেখানো ছোট "কী কাজে লাগে" লাইন। চিকিৎসা-যাচাইকারীর দেখা দরকার।'], filter: { field: 'status', values: ['PUBLISHED', 'REVIEW', 'DRAFT'] } },
  { key: 'faith-stories', label: ['Stories of good people', 'ভালো মানুষের গল্প'], icon: HeartPulse, content: 'faith-stories', sub: ['Short stories with one lesson and a small action. Stories from a faith stay in REVIEW and are hidden in the app until a faith reviewer sets them to PUBLISHED. A reference is required.', 'এক শিক্ষা ও এক ছোট কাজসহ ছোট গল্প। ধর্মীয় গল্প REVIEW অবস্থায় থাকে, ধর্ম-যাচাইকারী PUBLISHED না করা পর্যন্ত অ্যাপে দেখা যায় না। সূত্র লাগবেই।'], filter: { field: 'status', values: ['PUBLISHED', 'REVIEW', 'DRAFT'] } },
  { key: 'wisdom-cards', label: ['Wisdom cards', 'প্রজ্ঞার কথা'], icon: HeartPulse, content: 'wisdom-cards', sub: ['One saying per situation: MISSED, RECOVERY, EXAM, SICK, PREGNANT or ANY. Leave the religion empty for a saying everyone sees. A reference is required.', 'পরিস্থিতি অনুযায়ী একটি বাণী: MISSED, RECOVERY, EXAM, SICK, PREGNANT বা ANY। সবার জন্য হলে ধর্ম ফাঁকা রাখুন। সূত্র লাগবেই।'], filter: { field: 'status', values: ['PUBLISHED', 'REVIEW', 'DRAFT'] } },
  { key: 'pregnancy-weeks', label: ['Pregnancy weeks', 'গর্ভকালের সপ্তাহ'], icon: HeartPulse, content: 'pregnancy-weeks', sub: ['Week-by-week notes for weeks 4 to 42: size comparison, the baby, the mother. A medical reviewer should check each one.', 'সপ্তাহ ৪ থেকে ৪২-এর খবর: আকারের তুলনা, বাচ্চা, মা। চিকিৎসা-যাচাইকারীর দেখা দরকার।'], filter: { field: 'status', values: ['PUBLISHED', 'REVIEW', 'DRAFT'] } },
  { key: 'pregnancy-content', label: ['Pregnancy guides', 'গর্ভকালের গাইড'], icon: HeartPulse, content: 'pregnancy-content', sub: ['Danger signs, symptoms, food check, exercise, hospital bag, after-birth care and faith notes. A row with tag DANGER opens the red card with 999. Faith rows stay hidden until published.', 'বিপদচিহ্ন, উপসর্গ, খাবার, ব্যায়াম, হাসপাতালের ব্যাগ, প্রসবের পরের যত্ন ও ধর্মীয় নোট। DANGER ট্যাগের সারি ৯৯৯-সহ লাল কার্ড খোলে। ধর্মীয় সারি প্রকাশ না করা পর্যন্ত লুকানো থাকে।'], filter: { field: 'kind', values: ['DANGER', 'MOTHER_DANGER', 'NEWBORN_DANGER', 'SYMPTOM', 'FOOD', 'EXERCISE', 'BAG', 'POSTPARTUM', 'SPACING', 'FAITH'] } },
  { key: 'duas', label: ['Dua book', 'দোয়ার বই'], icon: Moon, content: 'duas', sub: ['Duas with Arabic, meaning and a reference.', 'আরবি, অর্থ ও সূত্রসহ দোয়া।'], filter: { field: 'status', values: ['PUBLISHED', 'REVIEW', 'DRAFT'] } },
  { key: 'circle-templates', label: ['Circle plans', 'সার্কেল প্ল্যান'], icon: UsersIcon, content: 'circle-templates', sub: ['Ready plans people pick when they start a circle.', 'সার্কেল শুরুর সময় বাছাইয়ের তৈরি প্ল্যান।'] },
  { key: 'personas', label: ['Life templates', 'জীবনের টেমপ্লেট'], icon: LayoutGrid, content: 'personas', sub: ['Starter days for homemakers, students, office workers and more.', 'গৃহিণী, শিক্ষার্থী, অফিসকর্মী ও অন্যদের শুরুর দিন।'] },
  { key: 'fin-categories', label: ['Finance', 'হিসাব'], icon: Wallet, content: 'fin-categories', sub: ['Spending and income categories.', 'খরচ ও আয়ের খাত।'] },
  { key: 'plans', label: ['Plans and billing', 'প্ল্যান ও বিলিং'], icon: Flame, content: 'plans', sub: ['Premium plans and prices. Store billing is not connected yet.', 'প্রিমিয়াম প্ল্যান ও মূল্য। স্টোর বিলিং এখনো যুক্ত নয়।'] },
  { key: 'broadcasts', label: ['Broadcasts', 'ব্রডকাস্ট'], icon: Bell, content: 'broadcasts', sub: ['Messages for groups of users. Phone notifications are not connected yet.', 'ব্যবহারকারীদের জন্য বার্তা। ফোন নোটিফিকেশন এখনো যুক্ত নয়।'] },
  { key: 'audit', label: ['Audit log', 'অডিট লগ'], icon: CalendarDays },
  { key: 'settings', label: ['Settings', 'সেটিংস'], icon: Settings },
];
const MORE: [string, [string, string]][] = [
  ['config', ['App settings', 'অ্যাপ সেটিংস']], ['religions', ['Religions', 'ধর্ম']], ['professions', ['Professions', 'পেশা']],
  ['exercises', ['Exercises', 'ব্যায়াম']], ['program-steps', ['Program steps', 'প্রোগ্রামের ধাপ']], ['lessons', ['Daily lessons', 'দৈনিক পাঠ']], ['survey', ['Survey', 'জরিপ']],
  ['achievements', ['Badges', 'ব্যাজ']], ['help', ['Help lines', 'সহায়তা']],
  ['routine-steps', ['Routine steps', 'রুটিনের ধাপ']], ['gym', ['Gym exercises', 'জিমের ব্যায়াম']], ['dishes', ['Dishes', 'রান্না']], ['ayahs', ['Quran ayahs', 'কুরআনের আয়াত']],
  ['reading-plans', ['Reading plans', 'পড়ার পরিকল্পনা']], ['festivals', ['Festivals', 'উৎসব']], ['articles', ['Self-care articles', 'নিজের যত্নের লেখা']], ['quotes', ['Quotes', 'উক্তি']],
  ['areas', ['Life areas', 'জীবনের দিক']], ['routine-templates', ['Daily routines', 'দৈনিক রুটিন']], ['list-templates', ['Lists and chores', 'তালিকা ও কাজ']], ['bazar-staples', ['Bazar staples', 'বাজারের জিনিস']],
  ['milestones', ['Milestone rules', 'মাইলস্টোন নিয়ম']], ['share-templates', ['Share cards', 'শেয়ার কার্ড']],
  ['cycle-rules', ['Cycle rules', 'চক্রের নিয়ম']], ['cycle-symptoms', ['Cycle symptoms and red flags', 'চক্রের লক্ষণ ও সতর্কতা']], ['family-templates', ['Family templates', 'পরিবারের ধরন']],
  ['vaccine-schedule', ['Vaccine schedule', 'টিকার সূচি']], ['milestone-items', ['Milestones', 'মাইলস্টোন']], ['growth-alert-rules', ['Growth alert rules', 'বৃদ্ধির সতর্কতার নিয়ম']], ['child-activities', ['Play ideas', 'খেলার আইডিয়া']], ['child-plan-templates', ['Child plan templates', 'শিশুর রুটিন টেমপ্লেট']], ['reward-ideas', ['Reward ideas', 'পুরস্কারের আইডিয়া']], ['pilgrimage-rites', ['Hajj and Umrah steps', 'হজ ও উমরাহর ধাপ']],
  ['progression-chains', ['Progression chains', 'অগ্রগতির ধারা']], ['chain-steps', ['Chain levels', 'ধারার লেভেল']], ['goal-ceilings', ['Goal ceilings and limits', 'লক্ষ্যের সীমা']], ['habit-tracks', ['Habit journeys', 'অভ্যাসের যাত্রা']],
];

// ---- Sign in --------------------------------------------------------------------------------------------------------
function Login({ onDone }: { onDone: (s: Session) => void }) {
  const [email, setEmail] = useState(''); const [password, setPassword] = useState(''); const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  return (
    <div className="login">
      <form className="card" onSubmit={async (e) => { e.preventDefault(); setBusy(true); setError(''); try { onDone(await signIn(email, password)); } catch (x: any) { setError(x.message); } setBusy(false); }}>
        <div className="brand" style={{ padding: '0 0 6px' }}><div className="ring" /><span>DayScore Admin</span></div>
        <p className="sub" style={{ marginTop: 0 }}>Sign in with your admin account.</p>
        <label className="f"><span>Email</span><input className="input" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
        <label className="f"><span>Password</span><input className="input" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required /></label>
        {error && <div className="err">{error}</div>}
        <button className="btn" style={{ width: '100%' }} disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
    </div>
  );
}

// ---- Overview -------------------------------------------------------------------------------------------------------
function Overview({ go }: { go: (k: string) => void }) {
  const { data: o, error } = useLoad<any>('/admin/overview');
  const drafts = useLoad<any[]>('/admin/c/faith?status=REVIEW');
  const progDrafts = useLoad<any[]>('/admin/c/programs?status=DRAFT');
  const sys = useLoad<any>('/admin/system');
  if (error) return <div className="err">{error}</div>;
  if (!o) return <div className="sub">{t('Loading…', 'লোড হচ্ছে…')}</div>;
  const max = Math.max(1, ...o.perDay.map((d: any) => d.activeUsers));
  return (
    <>
      <Header title={t('Overview', 'সারসংক্ষেপ')} sub={new Date().toLocaleDateString(LANG === 'bn' ? 'bn-BD' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} />
      <div className="grid g4">
        <div className="card stat"><span className="sub">{t('Active users today', 'আজ সক্রিয়')}</span><b>{o.activeToday}</b><span className="pill">{o.users} {t('accounts', 'অ্যাকাউন্ট')}</span></div>
        <div className="card stat"><span className="sub">{t('Average day score', 'গড় দিনের স্কোর')}</span><b>{o.avgScoreToday}</b><span className="pill ok">{t('today', 'আজ')}</span></div>
        <div className="card stat"><span className="sub">{t('New this week', 'এ সপ্তাহে নতুন')}</span><b>{o.newThisWeek}</b><span className="pill info">{t('sign-ups', 'নিবন্ধন')}</span></div>
        <div className="card stat"><span className="sub">{t('Premium members', 'প্রিমিয়াম সদস্য')}</span><b>{o.premium}</b><span className="pill warn">{o.users ? Math.round((o.premium / o.users) * 100) : 0}% {t('of all', 'মোটের')}</span></div>
      </div>
      <div className="grid g2" style={{ marginTop: 16 }}>
        <div className="card"><h2>{t('Daily active users · last 7 days', 'দৈনিক সক্রিয় ব্যবহারকারী · গত ৭ দিন')}</h2>
          <div className="bars">{o.perDay.map((d: any) => (<div key={d.date}><span>{d.activeUsers}</span><i style={{ height: `${(d.activeUsers / max) * 78}%` }} /><span>{d.date.slice(5)}</span></div>))}</div>
        </div>
        <div className="card"><h2>{t('Needs attention', 'নজর দিন')}</h2>
          <div className="note warn"><b>{progDrafts.data?.length ?? 0} {t('program drafts', 'প্রোগ্রাম খসড়া')}</b><span className="sub">{t('Waiting to publish', 'প্রকাশের অপেক্ষায়')}</span></div>
          <div className="note info"><b>{drafts.data?.length ?? 0} {t('faith items in review', 'ধর্মীয় লেখা পর্যালোচনায়')}</b><span className="sub">{t('References to verify', 'সূত্র যাচাই করুন')}</span></div>
          <div className="note ok"><b>{t('System', 'সিস্টেম')}: {sys.data ? nice(sys.data.api.status.toLowerCase()) : '…'}</b><span className="sub">{sys.data ? `${t('Database', 'ডেটাবেস')} ${sys.data.database.size} · ${sys.data.database.ms} ms` : ''}</span></div>
        </div>
      </div>
      <Overview2 go={go} />
      <div className="card" style={{ marginTop: 16 }}>
        <div className="row spread"><h2>{t('Newest users', 'নতুন ব্যবহারকারী')}</h2><button className="btn soft sm" onClick={() => go('users')}>{t('View all', 'সব দেখুন')}</button></div>
        <div className="tablewrap"><table><thead><tr><th>{t('Name', 'নাম')}</th><th>{t('Plan', 'প্ল্যান')}</th><th>{t('Joined', 'যোগদান')}</th></tr></thead>
          <tbody>{o.recent.map((u: any) => (<tr key={u.id}><td>{u.name}</td><td><StatusPill v={u.plan} /></td><td>{when(u.createdAt)}</td></tr>))}</tbody></table></div>
      </div>
    </>
  );
}

function Overview2({ go }: { go: (k: string) => void }) {
  const { data: o } = useLoad<any>('/admin/overview2');
  if (!o) return null;
  return (
    <>
      <div className="grid g4" style={{ marginTop: 16 }}>
        <div className="card stat"><span className="sub">{t('Active circles', 'সক্রিয় সার্কেল')}</span><b>{o.circles}</b><span className="pill">{o.members} {t('members', 'সদস্য')}</span></div>
        <div className="card stat"><span className="sub">{t('Guided sessions', 'গাইডেড সেশন')}</span><b>{o.sessions}</b><span className="pill ok">{o.sessionsToday} {t('today', 'আজ')}</span></div>
        <div className="card stat"><span className="sub">{t('Invites', 'আমন্ত্রণ')}</span><b>{o.referrals}</b><span className="pill info">{o.referralsQualified} {t('stayed 3 days', '৩ দিন ছিলেন')}</span></div>
        <div className="card stat"><span className="sub">{t('Share cards', 'শেয়ার কার্ড')}</span><b>{o.shareCards}</b><span className="pill">{o.linkOpens} {t('link opens', 'লিংক খোলা')}</span></div>
      </div>
      <div className="grid g2" style={{ marginTop: 16 }}>
        <div className="card"><h2>{t('Most played routines', 'সবচেয়ে বেশি চালানো রুটিন')}</h2>
          {o.topRoutines.length === 0 && <div className="sub">{t('No sessions yet.', 'এখনো কোনো সেশন নেই।')}</div>}
          {o.topRoutines.map((r: any, i: number) => (<div key={i} className="row spread" style={{ padding: '6px 0' }}><span>{lx(r.title)}</span><b>{r.count}</b></div>))}
        </div>
        <div className="card"><h2>{t('Phase 2 checks', 'ফেজ ২ যাচাই')}</h2>
          <div className="note warn"><b>{o.reviewQueue} {t('health rules not approved', 'স্বাস্থ্য নিয়ম অনুমোদিত নয়')}</b><span className="sub">{t('Shown to users as general guidance until a doctor approves them', 'ডাক্তার অনুমোদন না দেওয়া পর্যন্ত সাধারণ পরামর্শ হিসেবে দেখানো হয়')}</span><button className="btn soft sm" style={{ marginTop: 8 }} onClick={() => go('review')}>{t('Open review queue', 'যাচাইয়ের সারি খুলুন')}</button></div>
          <div className="note info"><b>{o.friendships} {t('friendships', 'বন্ধুত্ব')}</b><span className="sub">{o.adsToday} {t('ads shown today (ads are off unless the flag is on)', 'আজ দেখানো বিজ্ঞাপন (ফ্ল্যাগ চালু না থাকলে বন্ধ)')}</span></div>
        </div>
      </div>
    </>
  );
}

// ---- Review queue (medical and faith reviewers) -----------------------------------------------------------------------
const QUEUE_NAMES: Record<string, [string, string]> = { conditions: ['Health rules', 'স্বাস্থ্য নিয়ম'], foods: ['Foods', 'খাবার'], activities: ['Activities', 'অ্যাক্টিভিটি'], prayers: ['Prayer steps', 'নামাজের ধাপ'], duas: ['Duas', 'দোয়া'], articles: ['Articles', 'লেখা'], 'islamic-articles': ['Islamic articles', 'ইসলামিক লেখা'], hadith: ['Hadith', 'হাদিস'], 'cycle-rules': ['Cycle rules', 'চক্রের নিয়ম'], vaccines: ['Vaccines', 'টিকা'], 'milestone-items': ['Child milestones', 'শিশুর মাইলস্টোন'], 'growth-rules': ['Growth alerts', 'বৃদ্ধির সতর্কতা'], pilgrimage: ['Hajj and Umrah', 'হজ ও উমরাহ'] };
function Review({ toast }: { toast: (s: string) => void }) {
  const { data, error, reload } = useLoad<Record<string, any[]>>('/admin/review');
  const [tab, setTab] = useState('conditions');
  const rows = data?.[tab] ?? [];
  const idOf = (r: any) => (tab === 'activities' || tab === 'prayers' ? r.slug : r.id);
  const approve = async (r: any) => {
    if (!confirm(t('Approve this item as reviewed? Your name is recorded.', 'যাচাই করা হয়েছে বলে অনুমোদন দেবেন? আপনার নাম রাখা হবে।'))) return;
    try { await api(`/admin/review/${tab}/${encodeURIComponent(idOf(r))}/approve`, 'POST', {}); toast(t('Approved', 'অনুমোদিত')); reload(); } catch (e: any) { toast(e.message); }
  };
  return (
    <>
      <Header title={t('Review queue', 'যাচাইয়ের সারি')} sub={t('Health and faith content waiting for a qualified reviewer. Approving publishes it with your name.', 'যোগ্য যাচাইকারীর অপেক্ষায় স্বাস্থ্য ও ধর্মীয় কনটেন্ট। অনুমোদনে আপনার নামসহ প্রকাশ হয়।')} />
      <div className="chips">{Object.keys(QUEUE_NAMES).filter((k) => !data || k in data).map((k) => (<button key={k} className={`chip ${tab === k ? 'on' : ''}`} onClick={() => setTab(k)}>{t(QUEUE_NAMES[k][0], QUEUE_NAMES[k][1])} · {data?.[k]?.length ?? 0}</button>))}</div>
      <div className="card">
        {error && <div className="err">{error}</div>}
        {data && rows.length === 0 && <div className="sub">{t('All reviewed.', 'সব যাচাই হয়েছে।')}</div>}
        {rows.length > 0 && (<div className="tablewrap"><table><thead><tr><th>{t('Item', 'আইটেম')}</th><th>{t('Status', 'অবস্থা')}</th><th>{t('Sources', 'সূত্র')}</th><th /></tr></thead>
          <tbody>{rows.map((r) => (<tr key={idOf(r)}><td><b>{lx(r.title ?? r.name)}</b><div className="sub">{idOf(r)}</div></td><td>{r.status ? <StatusPill v={r.status} /> : <span className="sub">—</span>}</td>
            <td className="sub">{Array.isArray(r.sources) ? r.sources.map((x: any) => x.name ?? x).join(', ') : r.reference ?? '—'}</td>
            <td><button className="btn sm" onClick={() => approve(r)}><Check size={15} /> {t('Approve', 'অনুমোদন')}</button></td></tr>))}</tbody></table></div>)}
      </div>
    </>
  );
}

// ---- Users ----------------------------------------------------------------------------------------------------------
function Users({ me, toast }: { me: Session['user']; toast: (s: string) => void }) {
  const [q, setQ] = useState(''); const [filter, setFilter] = useState(''); const [page, setPage] = useState(1); const [open, setOpen] = useState<string | null>(null);
  const list = useLoad<any>(`/admin/users?page=${page}&filter=${filter}&q=${encodeURIComponent(q)}`);
  const detail = useLoad<any>(open ? `/admin/users/${open}` : null);
  const canEdit = ['ADMIN', 'SUPER_ADMIN'].includes(me.role);
  const patch = async (body: any) => { try { await api(`/admin/users/${open}`, 'PATCH', body); toast(t('Saved', 'সেভ হয়েছে')); detail.reload(); list.reload(); } catch (e: any) { toast(e.message); } };
  const u = detail.data;
  return (
    <>
      <Header title={t('Users', 'ব্যবহারকারী')} sub={list.data ? `${list.data.total} ${t('accounts', 'অ্যাকাউন্ট')}` : ''}>
        <div style={{ position: 'relative', width: 260 }}><Search size={16} style={{ position: 'absolute', left: 12, top: 13, opacity: .5 }} /><input className="input" style={{ paddingLeft: 36 }} placeholder={t('Search name or email', 'নাম বা ইমেইল খুঁজুন')} value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} /></div>
      </Header>
      <div className="chips">{[['', t('All', 'সব')], ['premium', t('Premium', 'প্রিমিয়াম')], ['new', t('New this week', 'এ সপ্তাহে নতুন')], ['inactive', t('Inactive 30 days', '৩০ দিন নিষ্ক্রিয়')]].map(([k, l]) => (<button key={k} className={`chip ${filter === k ? 'on' : ''}`} onClick={() => { setFilter(k); setPage(1); }}>{l}</button>))}</div>
      <div className="card">
        {list.error && <div className="err">{list.error}</div>}
        <div className="tablewrap"><table>
          <thead><tr><th>{t('User', 'ব্যবহারকারী')}</th><th>{t('Email', 'ইমেইল')}</th><th>{t('Plan', 'প্ল্যান')}</th><th>{t('Role', 'ভূমিকা')}</th><th>{t('Status', 'অবস্থা')}</th><th>{t('Score today', 'আজকের স্কোর')}</th><th>{t('Last active', 'সর্বশেষ সক্রিয়')}</th></tr></thead>
          <tbody>{list.data?.rows.map((r: any) => (<tr key={r.id} className="click" onClick={() => setOpen(r.id)}><td><b>{r.name}</b></td><td>{r.email ?? r.phone}</td><td><StatusPill v={r.plan} /></td><td>{nice(r.role.toLowerCase())}</td><td><StatusPill v={r.status} /></td><td>{r.todayScore}</td><td>{when(r.lastActiveAt)}</td></tr>))}</tbody>
        </table></div>
        {list.data && list.data.pages > 1 && (<div className="row" style={{ marginTop: 12, justifyContent: 'flex-end' }}><button className="btn ghost sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>{t('Previous', 'আগের')}</button><span className="sub">{page} / {list.data.pages}</span><button className="btn ghost sm" disabled={page >= list.data.pages} onClick={() => setPage(page + 1)}>{t('Next', 'পরের')}</button></div>)}
      </div>
      {open && (
        <Drawer title={u?.name ?? '…'} onClose={() => setOpen(null)}>
          {detail.error && <div className="err">{detail.error}</div>}
          {u && (<>
            <div className="card kv">
              <span>{t('Email', 'ইমেইল')}</span><b>{u.email ?? '—'}</b><span>{t('Phone', 'ফোন')}</span><b>{u.phone ?? '—'}</b>
              <span>{t('Plan', 'প্ল্যান')}</span><div><StatusPill v={u.plan} /></div><span>{t('Status', 'অবস্থা')}</span><div><StatusPill v={u.status} /></div>
              <span>{t('Role', 'ভূমিকা')}</span><b>{nice(u.role.toLowerCase())}</b><span>{t('Joined', 'যোগদান')}</span><b>{when(u.createdAt)}</b>
              <span>{t('Score today', 'আজকের স্কোর')}</span><b>{u.todayScore}</b><span>{t('Day streak', 'টানা দিন')}</span><b>{u.streak ?? 0}</b>
              <span>{t('Programs running', 'চলমান প্রোগ্রাম')}</span><b>{u.programsRunning}</b><span>{t('Companion messages today', 'আজ সঙ্গীর বার্তা')}</span><b>{u.aiMessagesToday}</b>
              <span>{t('City', 'শহর')}</span><b>{u.profile?.city ?? '—'}</b>
            </div>
            <p className="sub">{t('Notes, mood entries and money records are private and never shown here.', 'নোট, মেজাজ ও হিসাবের তথ্য ব্যক্তিগত, এখানে কখনো দেখানো হয় না।')}</p>
            {canEdit && (<div className="card" style={{ marginTop: 12 }}><h2>{t('Actions', 'কাজ')}</h2>
              <div className="row" style={{ marginTop: 12 }}>
                <button className="btn soft sm" onClick={() => patch({ plan: u.plan === 'PREMIUM' ? 'FREE' : 'PREMIUM' })}>{u.plan === 'PREMIUM' ? t('Move to Free', 'ফ্রি করুন') : t('Give Premium', 'প্রিমিয়াম দিন')}</button>
                <button className={`btn sm ${u.status === 'ACTIVE' ? 'danger' : 'soft'}`} onClick={() => patch({ status: u.status === 'ACTIVE' ? 'BLOCKED' : 'ACTIVE' })}>{u.status === 'ACTIVE' ? t('Block account', 'অ্যাকাউন্ট ব্লক') : t('Unblock', 'আনব্লক')}</button>
                <button className="btn ghost sm" onClick={async () => { try { await api(`/admin/users/${u.id}/sessions/all`, 'DELETE'); toast(t('Signed out everywhere', 'সব ডিভাইস থেকে সাইন আউট')); detail.reload(); } catch (e: any) { toast(e.message); } }}>{t('Sign out all devices', 'সব ডিভাইস সাইন আউট')}</button>
              </div>
              {me.role === 'SUPER_ADMIN' && u.id !== me.id && (<label className="f" style={{ marginTop: 14, marginBottom: 0 }}><span>{t('Role', 'ভূমিকা')}</span><select className="input" value={u.role} onChange={(e) => patch({ role: e.target.value })}>{['USER', 'MODERATOR', 'ADMIN', 'SUPER_ADMIN'].map((r) => <option key={r} value={r}>{nice(r.toLowerCase())}</option>)}</select></label>)}
            </div>)}
            <div className="card" style={{ marginTop: 12 }}><h2>{t('Devices', 'ডিভাইস')}</h2>
              <table><tbody>{u.sessions.length === 0 && <tr><td className="sub">{t('No signed-in devices', 'কোনো ডিভাইস নেই')}</td></tr>}{u.sessions.map((s: any) => (<tr key={s.id}><td>{s.deviceName}</td><td className="sub">{when(s.lastSeenAt)}</td></tr>))}</tbody></table>
            </div>
          </>)}
        </Drawer>
      )}
    </>
  );
}

// ---- Content (one screen for every admin-managed list) ---------------------------------------------------------------
const HIDE = ['createdAt', 'updatedAt', 'reviewedById'];
const ENUMS: Record<string, string[]> = {
  status: ['DRAFT', 'REVIEW', 'PUBLISHED'], category: ['FAITH', 'FITNESS', 'FOOD', 'SLEEP', 'PHONE', 'STUDY', 'WORK', 'MIND', 'FAMILY', 'FINANCE', 'HEALTH', 'PERSONAL'],
  timeOfDay: ['MORNING', 'MIDDAY', 'AFTERNOON', 'EVENING', 'NIGHT', 'ANY'], type: ['PRAYER_GUIDE', 'VERSE', 'HADITH', 'READING', 'LESSON', 'DUA', 'REFLECTION'],
};
function Editor({ name, idKey, row, template, onClose, onSaved, toast }: { name: string; idKey: string; row: any | null; template: any; onClose: () => void; onSaved: () => void; toast: (s: string) => void }) {
  const base = useMemo(() => {
    if (row) return row;
    const blank: any = {};
    for (const [k, v] of Object.entries(template ?? {})) {
      if (HIDE.includes(k) || (k === 'id' && idKey === 'id')) continue;
      blank[k] = isText(v) ? { en: '', bn: '' } : typeof v === 'boolean' ? false : typeof v === 'number' ? 0 : v && typeof v === 'object' ? (Array.isArray(v) ? [] : {}) : ENUMS[k]?.includes(v as string) ? v : v === null ? null : '';
    }
    return blank;
  }, [row, template, idKey]);
  const [v, setV] = useState<any>(() => JSON.parse(JSON.stringify(base)));
  const [json, setJson] = useState<Record<string, string>>({});
  const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  const set = (k: string, x: any) => setV((p: any) => ({ ...p, [k]: x }));
  const save = async () => {
    setBusy(true); setError('');
    try {
      const body: any = {};
      for (const k of Object.keys(v)) {
        if (HIDE.includes(k)) continue;
        let val = v[k];
        if (k in json) { try { val = JSON.parse(json[k]); } catch { throw new Error(`${nice(k)}: ${t('not valid JSON', 'JSON ঠিক নেই')}`); } }
        if (!row || JSON.stringify(val) !== JSON.stringify(base[k])) body[k] = val;
      }
      if (row) await api(`/admin/c/${name}/${encodeURIComponent(row[idKey])}`, 'PATCH', body); else await api(`/admin/c/${name}`, 'POST', body);
      toast(t('Saved', 'সেভ হয়েছে')); onSaved();
    } catch (e: any) { setError(e.message); }
    setBusy(false);
  };
  const remove = async () => {
    if (!confirm(t('Delete this item? This cannot be undone.', 'এটি মুছবেন? এটি আর ফেরানো যাবে না।'))) return;
    try { await api(`/admin/c/${name}/${encodeURIComponent(row[idKey])}`, 'DELETE'); toast(t('Deleted', 'মুছে ফেলা হয়েছে')); onSaved(); } catch (e: any) { setError(e.message); }
  };
  return (
    <Drawer title={row ? t('Edit item', 'সম্পাদনা') : t('New item', 'নতুন')} onClose={onClose}>
      {Object.keys(v).filter((k) => !HIDE.includes(k)).map((k) => {
        const x = v[k]; const locked = !!row && k === idKey;
        if (typeof x === 'boolean') return (<div key={k} className="row spread" style={{ marginBottom: 14 }}><b>{nice(k)}</b><button type="button" className={`toggle ${x ? 'on' : ''}`} onClick={() => set(k, !x)} aria-label={nice(k)} /></div>);
        if (isText(x)) return (<div key={k}><label className="f"><span>{nice(k)} · English</span><textarea className="input" style={{ minHeight: 44 }} rows={String(x.en ?? '').length > 70 ? 4 : 1} value={x.en ?? ''} onChange={(e) => set(k, { ...x, en: e.target.value })} /></label><label className="f"><span>{nice(k)} · বাংলা</span><textarea className="input" style={{ minHeight: 44 }} rows={String(x.bn ?? '').length > 70 ? 4 : 1} value={x.bn ?? ''} onChange={(e) => set(k, { ...x, bn: e.target.value })} /></label></div>);
        if (x && typeof x === 'object') return (<label key={k} className="f"><span>{nice(k)} (JSON)</span><textarea className="input" style={{ fontFamily: 'monospace', minHeight: 120 }} value={json[k] ?? JSON.stringify(x, null, 2)} onChange={(e) => setJson((p) => ({ ...p, [k]: e.target.value }))} /></label>);
        if (typeof x === 'number') return (<label key={k} className="f"><span>{nice(k)}</span><input className="input" type="number" value={x} onChange={(e) => set(k, Number(e.target.value))} /></label>);
        if (ENUMS[k]?.includes(x)) return (<label key={k} className="f"><span>{nice(k)}</span><select className="input" value={x} onChange={(e) => set(k, e.target.value)}>{ENUMS[k].map((o) => <option key={o} value={o}>{nice(o.toLowerCase())}</option>)}</select></label>);
        return (<label key={k} className="f"><span>{nice(k)}</span><input className="input" value={x ?? ''} disabled={locked} onChange={(e) => set(k, e.target.value === '' && base[k] === null ? null : e.target.value)} /></label>);
      })}
      {error && <div className="err">{error}</div>}
      <div className="row spread" style={{ marginTop: 8 }}>
        <button className="btn" disabled={busy} onClick={save}>{busy ? t('Saving…', 'সেভ হচ্ছে…') : t('Save', 'সেভ করুন')}</button>
        {row && <button className="btn ghost sm" onClick={remove}><Trash2 size={15} /> {t('Delete', 'মুছুন')}</button>}
      </div>
    </Drawer>
  );
}
function Content({ name, title, sub, filter, toast, embedded }: { name: string; title: string; sub?: string; filter?: Page['filter']; toast: (s: string) => void; embedded?: boolean }) {
  const [f, setF] = useState(''); const [q, setQ] = useState(''); const [edit, setEdit] = useState<any | undefined>(undefined);
  const { data, error, reload } = useLoad<any[]>(`/admin/c/${name}${f && filter ? `?${filter.field}=${f}` : ''}`);
  useEffect(() => { setF(''); setQ(''); setEdit(undefined); }, [name]);
  const rows = (data ?? []).filter((r) => !q || JSON.stringify(r).toLowerCase().includes(q.toLowerCase()));
  const first = data?.[0];
  const idKey = first ? (['id', 'code', 'key', 'week'].find((k) => k in first) ?? 'id') : 'id';
  const cols = useMemo(() => {
    if (!first) return [];
    const keys = Object.keys(first).filter((k) => !HIDE.includes(k) && k !== 'id' && !/Id$/.test(k));
    const lead = ['title', 'name', 'body', 'question', 'key', 'code', 'description'].filter((k) => keys.includes(k));
    const rest = keys.filter((k) => !lead.includes(k) && (first[k] === null || typeof first[k] !== 'object'));
    return [...lead.slice(0, 2), ...rest].slice(0, 7);
  }, [first]);
  return (
    <>
      {embedded ? <div className="row spread" style={{ marginBottom: 12 }}><h2>{title}</h2><button className="btn sm" onClick={() => setEdit(null)}><Plus size={15} /> {t('New', 'নতুন')}</button></div> : (
        <Header title={title} sub={sub}>
          <div style={{ position: 'relative', width: 220 }}><Search size={16} style={{ position: 'absolute', left: 12, top: 13, opacity: .5 }} /><input className="input" style={{ paddingLeft: 36 }} placeholder={t('Search', 'খুঁজুন')} value={q} onChange={(e) => setQ(e.target.value)} /></div>
          <button className="btn" onClick={() => setEdit(null)}><Plus size={16} /> {t('New', 'নতুন')}</button>
        </Header>)}
      {filter && (<div className="chips"><button className={`chip ${f === '' ? 'on' : ''}`} onClick={() => setF('')}>{t('All', 'সব')}</button>{filter.values.map((x) => (<button key={x} className={`chip ${f === x ? 'on' : ''}`} onClick={() => setF(x)}>{nice(x.toLowerCase())}</button>))}</div>)}
      <div className="card">
        {error && <div className="err">{error}</div>}
        {data && rows.length === 0 && <div className="sub">{t('Nothing here yet.', 'এখানে এখনো কিছু নেই।')}</div>}
        {rows.length > 0 && (<div className="tablewrap"><table>
          <thead><tr>{cols.map((c) => <th key={c}>{nice(c)}</th>)}</tr></thead>
          <tbody>{rows.map((r) => (<tr key={String(r[idKey])} className="click" onClick={() => setEdit(r)}>{cols.map((c, i) => <td key={c}>{i === 0 ? <b><Cell k={c} v={r[c]} /></b> : <Cell k={c} v={r[c]} />}</td>)}</tr>))}</tbody>
        </table></div>)}
        {data && <div className="sub" style={{ marginTop: 10 }}>{rows.length} {t('items', 'টি')}</div>}
      </div>
      {edit !== undefined && <Editor key={edit ? String(edit[idKey]) : 'new'} name={name} idKey={idKey} row={edit} template={first} toast={toast} onClose={() => setEdit(undefined)} onSaved={() => { setEdit(undefined); reload(); }} />}
    </>
  );
}

// ---- Audit and settings ---------------------------------------------------------------------------------------------
function Audit() {
  const { data, error } = useLoad<any[]>('/admin/audit');
  return (
    <>
      <Header title={t('Audit log', 'অডিট লগ')} sub={t('Every change made by an admin, newest first.', 'অ্যাডমিনের প্রতিটি পরিবর্তন, নতুনটি আগে।')} />
      <div className="card">{error && <div className="err">{error}</div>}
        {data?.length === 0 && <div className="sub">{t('No changes yet.', 'এখনো কোনো পরিবর্তন নেই।')}</div>}
        <div className="tablewrap"><table><thead><tr><th>{t('When', 'কখন')}</th><th>{t('Action', 'কাজ')}</th><th>{t('Target', 'লক্ষ্য')}</th><th>{t('Item', 'আইটেম')}</th><th>{t('Admin', 'অ্যাডমিন')}</th><th></th></tr></thead>
          <tbody>{data?.map((a) => (<tr key={a.id}><td>{when(a.createdAt)}</td><td><StatusPill v={a.action} /></td><td>{nice(a.entity)}</td><td className="sub">{a.entityId}</td><td className="sub">{a.actorId}</td>
            <td>{['create', 'update', 'delete'].includes(a.action) && !['user', 'popup', 'setting', 'feature', 'integration'].includes(a.entity) && <button className="btn ghost sm" onClick={async () => { if (!confirm(t('Put this item back to how it was before this change?', 'এই পরিবর্তনের আগের অবস্থায় ফেরাবেন?'))) return; try { await api(`/admin/rollback/${a.id}`, 'POST'); alert(t('Rolled back', 'ফেরানো হয়েছে')); } catch (e: any) { alert(e.message); } }}>{t('Roll back', 'ফেরান')}</button>}</td></tr>))}</tbody></table></div>
      </div>
    </>
  );
}
function SettingsPage({ toast }: { toast: (s: string) => void }) {
  const [tab, setTab] = useState('config');
  const sys = useLoad<any>('/admin/system');
  const label = MORE.find((m) => m[0] === tab)![1];
  return (
    <>
      <Header title={t('Settings', 'সেটিংস')} sub={t('App-wide options and the smaller content lists.', 'অ্যাপের সাধারণ সেটিংস ও ছোট তালিকাগুলো।')} />
      {sys.data && (<div className="grid g4" style={{ marginBottom: 16 }}>
        <div className="card stat"><span className="sub">API</span><b style={{ fontSize: 20 }}>{nice(sys.data.api.status.toLowerCase())}</b><span className="sub">{t('Up', 'চালু')} {Math.round(sys.data.api.uptimeSeconds / 60)} min · Node {sys.data.api.node}</span></div>
        <div className="card stat"><span className="sub">{t('Database', 'ডেটাবেস')}</span><b style={{ fontSize: 20 }}>{nice(sys.data.database.status.toLowerCase())}</b><span className="sub">{sys.data.database.size} · {sys.data.database.ms} ms</span></div>
        <div className="card stat"><span className="sub">{t('Companion', 'সঙ্গী')}</span><b style={{ fontSize: 20 }}>{nice(sys.data.ai.provider)}</b><span className="sub">{t('Reply source', 'উত্তরের উৎস')}</span></div>
      </div>)}
      <div className="chips">{MORE.map(([k, l]) => (<button key={k} className={`chip ${tab === k ? 'on' : ''}`} onClick={() => setTab(k)}>{t(l[0], l[1])}</button>))}</div>
      <Content name={tab} title={t(label[0], label[1])} toast={toast} embedded />
    </>
  );
}

// ---- Shell ----------------------------------------------------------------------------------------------------------
export default function Admin() {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [page, setPage] = useState('overview');
  const [lang, setLang] = useState<'en' | 'bn'>('en');
  const [msg, setMsg] = useState('');
  setUiLang(lang);
  const toast = useCallback((s: string) => { setMsg(s); setTimeout(() => setMsg(''), 2600); }, []);
  const go = useCallback((k: string) => { setPage(k); window.location.hash = k; }, []);
  useEffect(() => {
    setSession(getSession());
    setLang((localStorage.getItem('dayscore-admin-lang') as 'en' | 'bn') ?? 'en');
    const fromHash = () => { const h = window.location.hash.slice(1); if (PAGES.some((p) => p.key === h)) setPage(h); };
    fromHash();
    const out = () => setSession(null);
    window.addEventListener('hashchange', fromHash); window.addEventListener('dayscore-signed-out', out);
    return () => { window.removeEventListener('hashchange', fromHash); window.removeEventListener('dayscore-signed-out', out); };
  }, []);
  if (session === undefined) return null;
  if (!session) return <Login onDone={setSession} />;
  const reviewerOnly = REVIEWERS.includes(session.user.role);
  const qaOnly = session.user.role === 'QA_TESTER';
  const pages = PAGES.filter((x) => (qaOnly ? x.qa : !reviewerOnly || (x.reviewer && x.key !== 'hadith') || (x.key === 'hadith' && session.user.role === 'REVIEWER_FAITH')));
  const p = pages.find((x) => x.key === page) ?? pages[0];
  return (
    <div className="app">
      <aside className="side">
        <div className="brand"><div className="ring" /><span>DayScore Admin</span></div>
        {pages.map((x) => (<button key={x.key} className={`nav ${x.key === p.key ? 'on' : ''}`} onClick={() => go(x.key)} title={x.label[0]}><x.icon size={18} /><span className="label">{t(x.label[0], x.label[1])}</span></button>))}
        <div style={{ borderTop: '1px solid var(--border)', margin: '14px 0' }} />
        <button className="nav" onClick={() => { const n = lang === 'en' ? 'bn' : 'en'; setLang(n); localStorage.setItem('dayscore-admin-lang', n); }} title="Language"><BookOpen size={18} /><span className="label">{lang === 'en' ? 'বাংলা' : 'English'}</span></button>
        <button className="nav" onClick={async () => { await signOut(); setSession(null); }} title="Sign out"><LogOut size={18} /><span className="label">{t('Sign out', 'সাইন আউট')}</span></button>
        <div className="sub label" style={{ padding: '10px 12px' }}>{session.user.name}<br />{nice(session.user.role.toLowerCase())}</div>
      </aside>
      <main className="main">
        {p.key === 'overview' && <Overview go={go} />}
        {p.key === 'users' && <Users me={session.user} toast={toast} />}
        {p.content && <Content name={p.content} title={t(p.label[0], p.label[1])} sub={p.sub && t(p.sub[0], p.sub[1])} filter={p.filter} toast={toast} />}
        {p.key === 'review' && <Review toast={toast} />}
        {p.key === 'integrations' && <IntegrationsPage toast={toast} />}
        {p.key === 'features' && <FeaturesPage me={session.user} toast={toast} />}
        {p.key === 'animations' && <AnimationsPage toast={toast} />}
        {p.key === 'quran' && <QuranPage toast={toast} />}
        {p.key === 'kids' && <KidsPage toast={toast} />}
        {p.key === 'billing' && <BillingPage toast={toast} />}
        {p.key === 'orgs' && <OrgsPage toast={toast} />}
        {p.key === 'sms' && <SmsPatternsPage toast={toast} />}
        {p.key === 'onboarding' && <OnboardingPage toast={toast} />}
        {p.key === 'popups' && <PopupsPage toast={toast} />}
        {p.key === 'crashes' && <CrashesPage toast={toast} />}
        {p.key === 'controls' && <ControlsPage me={session.user} toast={toast} />}
        {p.key === 'videos' && <VideosPage toast={toast} />}
        {p.key === 'dish-photos' && <DishPhotosPage toast={toast} />}
        {p.key === 'week-pictures' && <WeekPicturesPage toast={toast} />}
        {p.key === 'experiments' && <ExperimentsPage toast={toast} />}
        {p.key === 'languages' && <LanguagesPage toast={toast} />}
        {p.key === 'chat-photos' && <ChatPhotosPage toast={toast} />}
        {p.key === 'qa' && <QaPage toast={toast} />}
        {p.key === 'coverage' && <CoveragePage toast={toast} />}
        {p.key === 'share-funnel' && <ShareFunnelPage />}
        {p.key === 'audit' && <Audit />}
        {p.key === 'settings' && <SettingsPage toast={toast} />}
      </main>
      {msg && <div className="toast">{msg}</div>}
    </div>
  );
}

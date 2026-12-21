import { BadRequestException, Body, Controller, Get, Injectable, Post } from '@nestjs/common';
import { L, Uid, dstr, toDate } from './common';
import { DayService } from './days';
import { Db } from './db';
import { Feature } from './features';
import { P2 } from './p2';
import { Checkin, Episode, recovering, sickPlan, sickState, sinceDate } from './sick';

const RISK_LINE: Record<string, L> = {
  DIABETES_T2: { en: 'With diabetes, illness can move sugar quickly. Please see your doctor today, follow the sick-day plan they gave you, and check your sugar more often.', bn: 'ডায়াবেটিস থাকলে অসুখে সুগার দ্রুত ওঠানামা করে। আজই ডাক্তার দেখান, তাঁর দেওয়া অসুস্থ দিনের প্ল্যান মানুন, আর সুগার বারবার মাপুন।' },
  PREGNANCY: { en: 'In pregnancy, please see your doctor today for any illness.', bn: 'গর্ভাবস্থায় যেকোনো অসুখে আজই ডাক্তার দেখান।' },
  AGE_65: { en: 'After 65, illness can turn serious faster. Please see a doctor today.', bn: '৬৫-র পর অসুখ দ্রুত জটিল হতে পারে। আজই ডাক্তার দেখান।' },
  DEFAULT: { en: 'With your health condition, illness is riskier. Please see your doctor today.', bn: 'আপনার স্বাস্থ্য সমস্যার কারণে অসুখ বেশি ঝুঁকির। আজই ডাক্তার দেখান।' },
};
const REASON_LINE: Record<string, L> = {
  DAYS: { en: 'This has gone on longer than it should at home. Please see a doctor.', bn: 'ঘরে সামলানোর সময় পেরিয়ে গেছে। এবার ডাক্তার দেখান।' },
  WORSE: { en: 'You said you feel worse. Please see a doctor today, and call 999 for any danger sign above.', bn: 'আপনি জানিয়েছেন খারাপ লাগছে। আজই ডাক্তার দেখান; উপরের কোনো বিপদ চিহ্ন থাকলে ৯৯৯-এ কল করুন।' },
  HIGH_TEMP: { en: 'A temperature of 40°C or more needs a doctor today.', bn: '৪০°সে বা তার বেশি জ্বরে আজই ডাক্তার দেখাতে হবে।' },
};

@Injectable()
export class SickService {
  constructor(private db: Db, private days: DayService, private p2: P2) {}

  /** The open episode, or the one that ended most recently (for the watch days and the gentle return). */
  async current(uid: string) {
    return (await this.db.sickEpisode.findFirst({ where: { userId: uid, endedAt: null }, orderBy: { startedAt: 'desc' } })) ?? (await this.db.sickEpisode.findFirst({ where: { userId: uid, endedAt: { gte: new Date(Date.now() - 4 * 86_400_000) } }, orderBy: { endedAt: 'desc' } }));
  }
  private local(d: Date, tz: string) { return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d); }

  async state(uid: string) {
    const { today, user, profile } = await this.days.ctx(uid);
    const row = await this.current(uid);
    const guides = (await this.db.careGuide.findMany({ where: { status: 'PUBLISHED' }, orderBy: { order: 'asc' } }));
    const list = guides.map((g) => ({ id: g.id, title: g.title, icon: g.icon }));
    if (!row) return { active: false, recovering: false, guides: list };
    const tz = profile.timezone ?? 'Asia/Dhaka';
    const e: Episode = { feel: row.feel, since: dstr(row.since), startedOn: this.local(row.startedAt, tz), endedOn: row.endedAt ? this.local(row.endedAt, tz) : null, checkins: (row.checkins as Checkin[]) ?? [] };
    const guide = guides.find((g) => g.id === row.feel) ?? guides.find((g) => g.id === 'other') ?? null;
    const person = await this.p2.person(uid);
    const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', hour12: false }).format(new Date())) % 24;
    const s = sickState(e, { doctorAfterDays: guide?.doctorAfterDays ?? 3, watchDays: guide?.watchDays ?? 0 }, today, hour, person);
    const back = recovering(e.endedOn, today);
    if (e.endedOn && !s.watching && !back) return { active: false, recovering: false, guides: list };
    const soft = guide?.softDishes?.length ? await this.db.dish.findMany({ where: { id: { in: guide.softDishes }, status: 'PUBLISHED' }, select: { id: true, name: true } }) : [];
    const safety = ((await this.db.appConfig.findUnique({ where: { key: 'safety' } }))?.value ?? {}) as Record<string, unknown>;
    return {
      active: !e.endedOn, recovering: back, watching: s.watching, watchLeft: s.watchLeft, guides: list,
      episode: { id: row.id, feel: row.feel, since: e.since, day: s.day, checkins: e.checkins.slice(-6) },
      guide: guide && { id: guide.id, title: guide.title, icon: guide.icon, hospital: guide.hospital, homeCare: guide.homeCare, food: guide.food, doctorWhen: guide.doctorWhen, sources: guide.sources },
      doctorCard: s.doctorCard ? { reason: s.doctorReason, text: s.doctorReason === 'RISK' ? RISK_LINE[s.risk ?? ''] ?? RISK_LINE.DEFAULT : REASON_LINE[s.doctorReason ?? 'DAYS'], diabetic: person.conditions.has('DIABETES_T2') } : null,
      safety: s.safety ? { emergency: '999', sheet: safety } : null, ask: s.ask,
      plan: e.endedOn ? [] : sickPlan({ wake: profile.wakeTime ?? '06:30', sleep: profile.sleepTime ?? '22:30', breakfast: profile.breakfastTime ?? '08:00', lunch: profile.lunchTime ?? '13:30', dinner: profile.dinnerTime ?? '20:30' }, row.feel),
      softMeals: soft, paused: { en: 'Exercise, fasting challenges and hard goals are paused. Your streak is safe.', bn: 'ব্যায়াম, রোজার চ্যালেঞ্জ ও কঠিন লক্ষ্য বিরতিতে। আপনার ধারাবাহিকতা নিরাপদ।' },
      note: { en: 'This is general care advice, not a diagnosis. I never suggest a dose: follow the label, your pharmacist or your doctor.', bn: 'এটি সাধারণ যত্নের পরামর্শ, রোগ নির্ণয় নয়। আমি কখনো ওষুধের মাত্রা বলি না: প্যাকেটের নির্দেশ, ফার্মাসিস্ট বা ডাক্তারের কথা মানুন।' },
      lang: user.locale === 'en' ? 'en' : 'bn',
    };
  }
}

@Controller('health/sick-care')
export class SickController {
  constructor(private db: Db, private days: DayService, private sick: SickService) {}

  @Feature('health.sickCare') @Get() state(@Uid() uid: string) { return this.sick.state(uid); }

  /** Two taps: what you feel and since when. Sick-day mode starts: the plan rests and the streak freezes. */
  @Feature('health.sickCare') @Post('start') async start(@Uid() uid: string, @Body() b: { feel: string; since?: string }) {
    const guide = await this.db.careGuide.findFirst({ where: { id: String(b?.feel ?? ''), status: 'PUBLISHED' } });
    if (!guide) throw new BadRequestException('Choose what you feel');
    const { today } = await this.days.ctx(uid);
    const since = sinceDate(String(b?.since ?? 'TODAY'), today);
    await this.db.sickEpisode.updateMany({ where: { userId: uid, endedAt: null }, data: { endedAt: new Date() } });
    await this.db.sickEpisode.create({ data: { userId: uid, feel: guide.id, since: toDate(since) } });
    await this.db.healthProfile.upsert({ where: { userId: uid }, create: { userId: uid, sick: true, sickSince: new Date() }, update: { sick: true, sickSince: new Date() } });
    await this.days.recompute(uid, today);
    return this.sick.state(uid);
  }

  /** Morning and evening: better, same or worse (with a temperature if the person took one). */
  @Feature('health.sickCare') @Post('checkin') async checkin(@Uid() uid: string, @Body() b: { state: string; temp?: number }) {
    const st = String(b?.state ?? '').toUpperCase();
    if (!['BETTER', 'SAME', 'WORSE'].includes(st)) throw new BadRequestException('Choose how you feel');
    const row = await this.sick.current(uid);
    if (!row) throw new BadRequestException('Sick-day mode is not on');
    const { today, profile } = await this.days.ctx(uid);
    const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: profile.timezone ?? 'Asia/Dhaka', hour: '2-digit', hour12: false }).format(new Date())) % 24;
    const temp = Number(b?.temp);
    const c: Checkin = { at: new Date().toISOString(), date: today, part: hour < 14 ? 'MORNING' : 'EVENING', state: st as Checkin['state'], temp: Number.isFinite(temp) && temp >= 34 && temp <= 43 ? Math.round(temp * 10) / 10 : null };
    await this.db.sickEpisode.update({ where: { id: row.id }, data: { checkins: [...((row.checkins as Checkin[]) ?? []), c].slice(-60) as object[] } });
    return this.sick.state(uid);
  }

  /** "সুস্থ হয়েছি": sick-day mode ends and the normal plan returns over 2 lighter days. */
  @Feature('health.sickCare') @Post('recover') async recover(@Uid() uid: string) {
    await this.db.sickEpisode.updateMany({ where: { userId: uid, endedAt: null }, data: { endedAt: new Date() } });
    await this.db.healthProfile.updateMany({ where: { userId: uid }, data: { sick: false, sickSince: null } });
    const { today } = await this.days.ctx(uid);
    await this.days.recompute(uid, today);
    return this.sick.state(uid);
  }
}

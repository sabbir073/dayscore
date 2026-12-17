/**
 * Phase 3 M36 — Privacy center (`/me/privacy`): download everything (JSON + a short PDF summary), delete one area
 * (cycle, health, money, child data) or the whole account, the consent log, devices and sessions, and who can see what.
 * Also the daily purge of accounts whose 30-day delete grace has ended (nothing did that before).
 */
import { BadRequestException, Body, Controller, Delete, Get, Injectable, Logger, NotFoundException, OnModuleInit, Param, Post, Res } from '@nestjs/common';
import type { Response } from 'express';
import { AuthUser, Me, Uid } from './common';
import { Db } from './db';
import { Feature } from './features';
import { dec } from './sealed';

type L = { en: string; bn: string };
const AREA_TABLES: Record<string, string[]> = {
  cycle: ['CycleSettings', 'CycleLog', 'QadaFast'],
  health: ['HealthProfile', 'VitalLog', 'Prescription', 'MedicineStock', 'DoctorVisit', 'PlanDecision', 'FoodLog', 'Meal', 'WaterLog', 'SleepLog', 'MoodLog', 'PregnancyLog', 'AntenatalVisit', 'PregnancyProfile'],
  money: ['Transaction', 'Budget', 'Bill', 'SavingsGoal', 'SavingsDeposit', 'Account', 'Debt', 'OccasionBudget', 'RecurringRule', 'ZakatCalc', 'BazarPlan', 'PriceMemory', 'SmsImport', 'ShoppingItem', 'FinCategory', 'UserCategoryPref', 'UserItem'],
};
export const AREAS: { key: string; label: L; what: L }[] = [
  { key: 'cycle', label: { en: 'Cycle', bn: 'পিরিয়ড' }, what: { en: 'Cycle settings, daily logs and missed fasts.', bn: 'পিরিয়ডের সেটিংস, দৈনিক লগ ও কাজা রোজা।' } },
  { key: 'health', label: { en: 'Health', bn: 'স্বাস্থ্য' }, what: { en: 'Health profile, conditions, vitals, medicines, prescriptions, doctor visits, food, water, sleep and mood logs.', bn: 'স্বাস্থ্য প্রোফাইল, রোগ, ভাইটাল, ওষুধ, প্রেসক্রিপশন, ডাক্তার ভিজিট, খাবার, পানি, ঘুম ও মনের লগ।' } },
  { key: 'money', label: { en: 'Money', bn: 'হিসাব' }, what: { en: 'Transactions, budgets, bills, savings, debts, accounts, bazar lists and SMS imports.', bn: 'লেনদেন, বাজেট, বিল, সঞ্চয়, ধার, অ্যাকাউন্ট, বাজারের তালিকা ও SMS ইমপোর্ট।' } },
  { key: 'children', label: { en: 'Child data', bn: 'শিশুর তথ্য' }, what: { en: 'Child profiles you made, growth, vaccines, milestones, plans, stars and photos.', bn: 'আপনার তৈরি শিশু প্রোফাইল, বৃদ্ধি, টিকা, মাইলস্টোন, পরিকল্পনা, তারা ও ছবি।' } },
];
const CHILD_ID_TABLES = ['GrowthReading', 'ChildVaccine', 'ChildMilestone', 'BabyLog'];
const SUBJECT_TABLES = ['KidSettings', 'ChildTaskPlan', 'ChildTask', 'ChildTaskLog', 'StarLedger', 'Reward', 'RewardClaim', 'Praise', 'HomeworkItem', 'ExamDate', 'ReadingLog'];
const HIDDEN_COLS = new Set(['refreshHash', 'pushToken', 'passwordHash', 'secretEnc', 'bytes']);
const q = (t: string) => `"${t.replace(/"/g, '')}"`;
export const CONSENT_KINDS: Record<string, L> = {
  TERMS: { en: 'Terms and privacy policy', bn: 'শর্তাবলি ও প্রাইভেসি নীতি' },
  HEALTH: { en: 'Health data use', bn: 'স্বাস্থ্য তথ্যের ব্যবহার' },
  CYCLE: { en: 'Cycle tracking', bn: 'পিরিয়ড ট্র্যাকিং' },
  FOOD_PHOTO: { en: 'Plate photos to the AI helper', bn: 'খাবারের ছবি AI সহায়কে পাঠানো' },
  AI: { en: 'AI coach replies', bn: 'AI কোচের উত্তর' },
  ADS_PERSONAL: { en: 'Personalised ads', bn: 'ব্যক্তিগত বিজ্ঞাপন' },
  CHILD_DATA: { en: 'Child data as a parent', bn: 'অভিভাবক হিসেবে শিশুর তথ্য' },
  NOTIFICATIONS: { en: 'Phone notifications', bn: 'ফোনের নোটিফিকেশন' },
};

/** Writes one consent event. Safe to call from anywhere; never throws. */
export async function logConsent(db: Db, userId: string, kind: string, granted: boolean, source = 'app') {
  await db.consentLog.create({ data: { userId, kind, granted, source } }).catch(() => undefined);
}

/** Tiny PDF writer for the English summary (Helvetica, one or more A4 pages). Non-Latin text is left out of the PDF; the JSON has everything. */
export function textPdf(title: string, lines: string[]): Buffer {
  const ascii = (s: string) => s.replace(/[^\x20-\x7E]/g, '').replace(/([\\()])/g, '\\$1');
  const perPage = 48;
  const pages: string[][] = [];
  for (let i = 0; i < Math.max(1, lines.length); i += perPage) pages.push(lines.slice(i, i + perPage));
  const objs: string[] = [];
  const add = (s: string) => { objs.push(s); return objs.length; };
  const catalog = add(''); const pagesObj = add(''); const font = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  const kids: number[] = [];
  pages.forEach((pl, pi) => {
    const body = [`BT /F1 16 Tf 50 790 Td (${ascii(title)}) Tj ET`, ...pl.map((l, i) => `BT /F1 10 Tf 50 ${760 - i * 15} Td (${ascii(l)}) Tj ET`), `BT /F1 8 Tf 50 30 Td (Page ${pi + 1} of ${pages.length}) Tj ET`].join('\n');
    const content = add(`<< /Length ${Buffer.byteLength(body)} >>\nstream\n${body}\nendstream`);
    kids.push(add(`<< /Type /Page /Parent ${pagesObj} 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 ${font} 0 R >> >> /Contents ${content} 0 R >>`));
  });
  objs[catalog - 1] = `<< /Type /Catalog /Pages ${pagesObj} 0 R >>`;
  objs[pagesObj - 1] = `<< /Type /Pages /Kids [${kids.map((k) => `${k} 0 R`).join(' ')}] /Count ${kids.length} >>`;
  let out = '%PDF-1.4\n';
  const offs: number[] = [];
  objs.forEach((o, i) => { offs.push(Buffer.byteLength(out)); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = Buffer.byteLength(out);
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offs.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objs.length + 1} /Root ${catalog} 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(out, 'latin1');
}

@Injectable()
export class Privacy implements OnModuleInit {
  private log = new Logger('Privacy');
  private tables: { name: string; cols: string[] }[] | null = null;
  constructor(private db: Db) {}
  onModuleInit() {
    setTimeout(() => void this.purge().catch((e) => this.log.warn(`purge: ${e}`)), 60_000);
    setInterval(() => void this.purge().catch((e) => this.log.warn(`purge: ${e}`)), 6 * 3600_000);
  }

  /** Every public table with a "userId" column (found at run time, so new tables are covered without code changes). */
  async userTables() {
    if (this.tables) return this.tables;
    const rows = await this.db.$queryRawUnsafe<{ table_name: string; column_name: string }[]>(
      `SELECT table_name, column_name FROM information_schema.columns WHERE table_schema = current_schema() AND table_name IN (SELECT table_name FROM information_schema.columns WHERE table_schema = current_schema() AND column_name = 'userId') AND table_name NOT LIKE '\\_%'`);
    const m = new Map<string, string[]>();
    for (const r of rows) m.set(r.table_name, [...(m.get(r.table_name) ?? []), r.column_name]);
    this.tables = [...m].map(([name, cols]) => ({ name, cols })).sort((a, b) => a.name.localeCompare(b.name));
    return this.tables;
  }

  private clean(row: Record<string, any>) {
    const o: Record<string, any> = {};
    for (const [k, v] of Object.entries(row)) {
      if (HIDDEN_COLS.has(k)) continue;
      if (k.endsWith('Enc') && typeof v === 'string') { o[k.slice(0, -3)] = dec(v); continue; }
      o[k] = typeof v === 'bigint' ? Number(v) : Buffer.isBuffer(v) || v instanceof Uint8Array ? `(${(v as Uint8Array).length} bytes)` : v;
    }
    return o;
  }
  private async children(uid: string) { return this.db.childProfile.findMany({ where: { parentUserId: uid } }); }

  /** Everything the app holds about this person, table by table, with sealed values opened. */
  async exportAll(uid: string) {
    const out: Record<string, any[]> = {};
    for (const t of await this.userTables()) {
      const rows = await this.db.$queryRawUnsafe<any[]>(`SELECT * FROM ${q(t.name)} WHERE "userId" = $1 LIMIT 20000`, uid).catch(() => []);
      if (rows.length) out[t.name] = rows.map((r) => this.clean(r));
    }
    const user = await this.db.user.findUnique({ where: { id: uid } });
    const kids = await this.children(uid);
    const child: Record<string, any> = {};
    for (const c of kids) {
      const sk = `child:${c.id}`;
      const part: Record<string, any[]> = { profile: [this.clean(c as any)] };
      for (const t of CHILD_ID_TABLES) part[t] = (await this.db.$queryRawUnsafe<any[]>(`SELECT * FROM ${q(t)} WHERE "childId" = $1`, c.id).catch(() => [])).map((r) => this.clean(r));
      for (const t of SUBJECT_TABLES) part[t] = (await this.db.$queryRawUnsafe<any[]>(`SELECT * FROM ${q(t)} WHERE "subjectKey" = $1`, sk).catch(() => [])).map((r) => this.clean(r));
      child[c.name] = part;
    }
    const teen = `teen:${uid}`;
    const mine: Record<string, any[]> = {};
    for (const t of SUBJECT_TABLES) { const r = await this.db.$queryRawUnsafe<any[]>(`SELECT * FROM ${q(t)} WHERE "subjectKey" = $1`, teen).catch(() => []); if (r.length) mine[t] = r.map((x) => this.clean(x)); }
    return {
      exportedAt: new Date(), format: 'DayScore data export v1',
      note: 'Sealed health, cycle and child values are shown opened. Photos and voice notes are listed by size only.',
      account: user ? this.clean(user as any) : null, data: out, childProfiles: child, asTeen: mine,
    };
  }

  async counts(uid: string) {
    const c: Record<string, number> = {};
    for (const [area, tables] of Object.entries(AREA_TABLES)) {
      let n = 0;
      for (const t of tables) n += Number((await this.db.$queryRawUnsafe<{ n: bigint }[]>(`SELECT count(*) AS n FROM ${q(t)} WHERE "userId" = $1`, uid).catch(() => [{ n: 0n }]))[0]?.n ?? 0);
      c[area] = n;
    }
    c.children = await this.db.childProfile.count({ where: { parentUserId: uid } });
    return c;
  }

  async deleteChild(id: string) {
    const sk = `child:${id}`;
    for (const t of CHILD_ID_TABLES) await this.db.$executeRawUnsafe(`DELETE FROM ${q(t)} WHERE "childId" = $1`, id).catch(() => undefined);
    for (const t of [...SUBJECT_TABLES].reverse()) await this.db.$executeRawUnsafe(`DELETE FROM ${q(t)} WHERE "subjectKey" = $1`, sk).catch(() => undefined);
    await this.db.privateBlob.deleteMany({ where: { ownerKey: sk } });
    await this.db.kidModeSession.deleteMany({ where: { childProfileId: id } }).catch(() => undefined);
    await this.db.parentLink.deleteMany({ where: { childProfileId: id } }).catch(() => undefined);
    await this.db.familyMember.deleteMany({ where: { childId: id } }).catch(() => undefined);
    await this.db.childProfile.delete({ where: { id } }).catch(() => undefined);
  }

  async deleteArea(uid: string, area: string) {
    if (area === 'children') { for (const c of await this.children(uid)) await this.deleteChild(c.id); return; }
    const tables = AREA_TABLES[area];
    if (!tables) throw new BadRequestException('Unknown area');
    // several passes so child rows go before the rows they point to
    let left = [...tables];
    for (let pass = 0; pass < 4 && left.length; pass++) {
      const failed: string[] = [];
      for (const t of left) await this.db.$executeRawUnsafe(`DELETE FROM ${q(t)} WHERE "userId" = $1`, uid).catch(() => failed.push(t));
      left = failed;
    }
    if (area === 'health') await this.db.privateBlob.deleteMany({ where: { ownerKey: { in: [`rx:${uid}`, `food:${uid}`] } } });
    // M50: the family codes she gave out and the pregnancy items in her day list go with the pregnancy data.
    if (area === 'health') { await this.db.pregnancyMember.deleteMany({ where: { ownerId: uid } }); await this.db.userTask.deleteMany({ where: { userId: uid, source: 'preg' } }); }
    if (left.length) this.log.warn(`deleteArea ${area}: could not clear ${left.join(', ')}`);
  }

  /** Removes an account and everything it owns. Used by the purge after the 30-day grace. */
  async eraseUser(uid: string) {
    for (const c of await this.children(uid)) await this.deleteChild(c.id);
    for (const t of SUBJECT_TABLES) await this.db.$executeRawUnsafe(`DELETE FROM ${q(t)} WHERE "subjectKey" = $1`, `teen:${uid}`).catch(() => undefined);
    await this.db.pregnancyMember.deleteMany({ where: { ownerId: uid } }).catch(() => undefined);
    await this.db.privateBlob.deleteMany({ where: { ownerKey: { in: [`rx:${uid}`, `food:${uid}`, `parent:${uid}`, `teen:${uid}`] } } });
    let left = (await this.userTables()).map((t) => t.name).filter((n) => n !== 'User');
    for (let pass = 0; pass < 5 && left.length; pass++) {
      const failed: string[] = [];
      for (const t of left) await this.db.$executeRawUnsafe(`DELETE FROM ${q(t)} WHERE "userId" = $1`, uid).catch(() => failed.push(t));
      left = failed;
    }
    await this.db.user.delete({ where: { id: uid } });
  }

  async purge() {
    const due = await this.db.user.findMany({ where: { deleteAfter: { lt: new Date() } }, select: { id: true }, take: 50 });
    for (const u of due) await this.eraseUser(u.id).then(() => this.log.log(`erased account ${u.id}`)).catch((e) => this.log.warn(`erase ${u.id}: ${e}`));
  }
}

@Controller('me/privacy')
export class PrivacyController {
  constructor(private db: Db, private p: Privacy) {}

  @Feature('platform.privacyCenter') @Get() async overview(@Me() me: AuthUser) {
    const uid = me.id;
    const [user, counts, consents, sessions, circles, fams, seats, links] = await Promise.all([
      this.db.user.findUnique({ where: { id: uid }, select: { createdAt: true, deleteAfter: true, email: true } }),
      this.p.counts(uid),
      this.db.consentLog.findMany({ where: { userId: uid }, orderBy: { createdAt: 'desc' }, take: 100 }),
      this.db.session.findMany({ where: { userId: uid, revokedAt: null }, orderBy: { lastSeenAt: 'desc' }, select: { id: true, deviceName: true, platform: true, city: true, createdAt: true, lastSeenAt: true } }),
      this.db.circleMember.findMany({ where: { userId: uid, status: 'ACTIVE' }, select: { circle: { select: { id: true, name: true } } } }),
      this.db.familyMember.findMany({ where: { userId: uid, leftAt: null }, select: { role: true, family: { select: { name: true } } } }),
      this.db.orgSeat.findMany({ where: { userId: uid, status: 'ACTIVE' }, select: { orgId: true, role: true } }),
      this.db.parentLink.findMany({ where: { teenUserId: uid, status: 'ACTIVE' }, select: { parentUserId: true, sharedScopes: true } }),
    ]);
    const orgs = seats.length ? await this.db.organization.findMany({ where: { id: { in: seats.map((s) => s.orgId) } }, select: { id: true, name: true } }) : [];
    const parents = links.length ? await this.db.user.findMany({ where: { id: { in: links.map((l) => l.parentUserId!).filter(Boolean) } }, select: { name: true } }) : [];
    const sid = me.sid;
    // the account creation date stands in for the terms consent of accounts made before the log existed
    const log = consents.map((c) => ({ id: c.id, kind: c.kind, label: CONSENT_KINDS[c.kind] ?? { en: c.kind, bn: c.kind }, granted: c.granted, at: c.createdAt }));
    if (user && !consents.some((c) => c.kind === 'TERMS')) log.push({ id: 'terms', kind: 'TERMS', label: CONSENT_KINDS.TERMS, granted: true, at: user.createdAt });
    const hp = await this.db.healthProfile.findUnique({ where: { userId: uid }, select: { consentAt: true } });
    if (hp?.consentAt && !consents.some((c) => c.kind === 'HEALTH')) log.push({ id: 'health', kind: 'HEALTH', label: CONSENT_KINDS.HEALTH, granted: true, at: hp.consentAt });
    const cs = await this.db.cycleSettings.findUnique({ where: { userId: uid }, select: { consentAt: true } }).catch(() => null);
    if (cs?.consentAt && !consents.some((c) => c.kind === 'CYCLE')) log.push({ id: 'cycle', kind: 'CYCLE', label: CONSENT_KINDS.CYCLE, granted: true, at: cs.consentAt });
    log.sort((a, b) => +new Date(b.at) - +new Date(a.at));
    const sees: { who: L; what: L }[] = [];
    for (const c of circles) sees.push({ who: { en: `Circle: ${c.circle.name}`, bn: `সার্কেল: ${c.circle.name}` }, what: { en: 'Your name, daily score and streak, and messages you send there. Never health, cycle or money.', bn: 'আপনার নাম, দিনের স্কোর ও ধারা, এবং সেখানে পাঠানো বার্তা। স্বাস্থ্য, পিরিয়ড বা টাকার তথ্য কখনো না।' } });
    for (const f of fams) sees.push({ who: { en: `Family: ${f.family.name}`, bn: `পরিবার: ${f.family.name}` }, what: { en: 'Shared family budget, chores, bazar and notes you add to the family. Your personal money and tasks stay private.', bn: 'পরিবারের যৌথ বাজেট, কাজ, বাজার ও পরিবারে যোগ করা নোট। ব্যক্তিগত টাকা ও কাজ গোপন থাকে।' } });
    for (const o of orgs) sees.push({ who: { en: `Institution: ${o.name}`, bn: `প্রতিষ্ঠান: ${o.name}` }, what: { en: 'Only group totals (how many are active, average score). Never your own entries.', bn: 'শুধু দলের মোট হিসাব (কতজন সক্রিয়, গড় স্কোর)। আপনার নিজের তথ্য কখনো না।' } });
    for (const p of parents) sees.push({ who: { en: `Parent: ${p.name}`, bn: `অভিভাবক: ${p.name}` }, what: { en: 'Only the tasks your parent gave you and their score. Never your personal tasks, notes or mood.', bn: 'শুধু অভিভাবকের দেওয়া কাজ ও তার স্কোর। আপনার ব্যক্তিগত কাজ, নোট বা মন কখনো না।' } });
    return {
      email: user?.email, deleteAfter: user?.deleteAfter,
      areas: AREAS.map((a) => ({ ...a, count: counts[a.key] ?? 0 })),
      consents: log, sessions: sessions.map((s) => ({ ...s, current: s.id === sid })), sees,
      admins: { en: 'DayScore staff never see your cycle, health values, notes or money entries in the admin dashboard.', bn: 'DayScore-এর কর্মীরা অ্যাডমিন ড্যাশবোর্ডে আপনার পিরিয়ড, স্বাস্থ্যের মান, নোট বা টাকার হিসাব দেখেন না।' },
    };
  }

  @Feature('platform.privacyCenter') @Get('export') async exportJson(@Uid() uid: string, @Res() res: Response) {
    const data = await this.p.exportAll(uid);
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="dayscore-data-${new Date().toISOString().slice(0, 10)}.json"`);
    res.end(JSON.stringify(data, null, 1));
  }

  @Feature('platform.privacyCenter') @Get('summary.pdf') async summary(@Uid() uid: string, @Res() res: Response) {
    const d = await this.p.exportAll(uid);
    const a: any = d.account ?? {};
    const lines = [
      `Exported: ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC`, `Account email: ${a.email ?? '-'}`, `Member since: ${a.createdAt instanceof Date ? a.createdAt.toISOString().slice(0, 10) : String(a.createdAt ?? '').slice(0, 10)}`, `Plan: ${a.plan ?? '-'}`, '',
      'What we hold, by table (rows):',
      ...Object.entries(d.data).map(([k, v]) => `  ${k}: ${v.length}`),
      '', `Child profiles you manage: ${Object.keys(d.childProfiles).length}`,
      ...Object.values(d.childProfiles).map((c: any, i) => `  Child ${i + 1}: born ${c.profile[0]?.birthYear ?? '-'}, ${Object.values(c).reduce((s: number, v: any) => s + (Array.isArray(v) ? v.length : 0), 0)} rows`),
      '', 'The JSON file from the same screen has every value. Names and texts in Bangla appear only there.',
      'To delete an area or the whole account, open Me > Privacy center in the app.',
    ];
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename="dayscore-summary.pdf"');
    res.end(textPdf('DayScore - your data summary', lines));
  }

  /** Delete one area now. The app asks the person to type the area name first. */
  @Feature('platform.privacyCenter') @Post('delete') async deleteArea(@Uid() uid: string, @Body() b: { area: string; confirm?: boolean }) {
    if (!AREAS.some((a) => a.key === b?.area)) throw new BadRequestException('Unknown area');
    if (b.confirm !== true) throw new BadRequestException('Please confirm first');
    await this.p.deleteArea(uid, b.area);
    if (b.area === 'cycle') await logConsent(this.db, uid, 'CYCLE', false, 'privacy-center');
    if (b.area === 'health') await logConsent(this.db, uid, 'HEALTH', false, 'privacy-center');
    if (b.area === 'children') await logConsent(this.db, uid, 'CHILD_DATA', false, 'privacy-center');
    return { ok: true, counts: await this.p.counts(uid) };
  }

  @Feature('platform.privacyCenter') @Post('consent') async consent(@Uid() uid: string, @Body() b: { kind: string; granted: boolean }) {
    if (!CONSENT_KINDS[b?.kind] || b.kind === 'TERMS') throw new BadRequestException('Unknown consent');
    await logConsent(this.db, uid, b.kind, !!b.granted, 'privacy-center');
    if (b.kind === 'HEALTH' && !b.granted) await this.db.healthProfile.updateMany({ where: { userId: uid }, data: { consentAt: null } });
    if (b.kind === 'CYCLE' && !b.granted) await this.db.cycleSettings.updateMany({ where: { userId: uid }, data: { enabled: false } }).catch(() => undefined);
    return { ok: true };
  }

  @Feature('platform.privacyCenter') @Delete('sessions/:id') async signOut(@Uid() uid: string, @Param('id') id: string) {
    const s = await this.db.session.findFirst({ where: { id, userId: uid } });
    if (!s) throw new NotFoundException('Not found');
    await this.db.session.update({ where: { id }, data: { revokedAt: new Date() } });
    return { ok: true };
  }

  /** Take back a pending account delete (signing in also does this). */
  @Feature('platform.privacyCenter') @Post('keep-account') async keep(@Uid() uid: string) {
    await this.db.user.update({ where: { id: uid }, data: { deleteAfter: null } });
    return { ok: true };
  }
}

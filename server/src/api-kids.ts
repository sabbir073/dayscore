import { BadRequestException, Body, Controller, Delete, ForbiddenException, Get, Injectable, NotFoundException, OnModuleDestroy, OnModuleInit, Param, Patch, Post, Query } from '@nestjs/common';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { ADMIN_ROLES, AuthUser, DATE_RE, L, Me, Roles, Uid, addDays, dstr, toDate, todayStr } from './common';
import { Db } from './db';
import { Feature, FeatureExempt, Features } from './features';
import { DAYS_PER_MONTH, Point, Sex, Table, Tables, ageForChart, alerts, curves, evaluate, milestoneConcern, nextCheck, vaccineStatus } from './growth-engine';
import { childAccessFor } from './kids-access';
import { dec, enc } from './sealed';

/**
 * Child growth, vaccines and development (Phase 3 Part 6). Child records are sensitive: readings and places are sealed,
 * only the child's parents (and family adults the owner allows) can open them, and nothing here reaches circles, boards,
 * share cards, ads, analytics or AI prompts.
 */
const STEP: Record<string, number> = { wfl: 0.1, wfh: 0.1 };
const XKIND: Record<string, string> = { wfa: 'day', lhfa: 'day', hcfa: 'day', bfa: 'day', wfl: 'length', wfh: 'height', ref_wfa: 'month', ref_hfa: 'month', ref_bfa: 'month' };
const csvCell = (s: unknown) => `"${String(s ?? '').replace(/"/g, '""')}"`;

/** WHO tables in memory: from GrowthStandard rows, or the bundled data file before the seed has run. */
@Injectable()
export class GrowthTables {
  private cache: Tables | null = null;
  private at = 0;
  constructor(private db: Db) {}
  static fromFile(): Tables {
    const raw = JSON.parse(gunzipSync(readFileSync(join(__dirname, '..', 'data', 'growth', 'who-growth.json.gz'))).toString());
    const t: Tables = { ...raw.standards };
    for (const [k, v] of Object.entries(raw.reference)) t[`ref_${k}`] = v as any;
    return t;
  }
  async get(): Promise<Tables> {
    if (this.cache && Date.now() - this.at < 3600_000) return this.cache;
    const rows = await this.db.growthStandard.findMany({ orderBy: [{ indicator: 'asc' }, { sex: 'asc' }, { x: 'asc' }] });
    if (!rows.length) { this.cache = GrowthTables.fromFile(); this.at = Date.now(); return this.cache; }
    const t: Tables = {};
    for (const r of rows) {
      const tb = ((t[r.indicator] ??= {})[r.sex] ??= { x: XKIND[r.indicator] ?? 'day', start: r.x, step: STEP[r.indicator] ?? 1, lms: [] } as Table);
      tb.lms.push([r.l, r.m, r.s]);
    }
    this.cache = t; this.at = Date.now();
    return t;
  }
  invalidate() { this.cache = null; }
}

type Child = { id: string; parentUserId: string; name: string; birthYear: number; birthDate: Date | null; sex: string | null; gestationWeeks: number | null };

@Injectable()
export class Kids implements OnModuleInit, OnModuleDestroy {
  private timer?: NodeJS.Timeout;
  constructor(private db: Db, private tables: GrowthTables) {}

  onModuleInit() {
    if (process.env.NODE_ENV === 'test') return;
    this.timer = setInterval(() => { void this.reminders(); }, 3600_000);
    this.timer.unref?.();
  }
  onModuleDestroy() { if (this.timer) clearInterval(this.timer); }

  /** The child if this person may open the record; otherwise 404 (never reveal that it exists). */
  async open(uid: string, id: string): Promise<{ child: Child; parent: boolean }> {
    const child = await this.db.childProfile.findUnique({ where: { id } });
    if (!child) throw new NotFoundException('Child not found');
    if (child.parentUserId === uid) return { child, parent: true };
    // M38: a co-parent who joined with the child's code manages the child like the first parent.
    if (await this.db.parentLink.findFirst({ where: { parentUserId: uid, childProfileId: id, status: 'ACTIVE' } })) return { child, parent: true };
    const me = await this.db.familyMember.findFirst({ where: { userId: uid, leftAt: null } });
    const cm = me ? await this.db.familyMember.findFirst({ where: { familyId: me.familyId, childId: id, leftAt: null } }) : null;
    if (!childAccessFor(uid, child, me ? { child: cm, me } : null)) throw new NotFoundException('Child not found');
    return { child, parent: false };
  }

  /** Every child this person can open: own profiles, plus family children the owner allowed. */
  async mine(uid: string) {
    const own = await this.db.childProfile.findMany({ where: { parentUserId: uid }, orderBy: { createdAt: 'asc' } });
    const me = await this.db.familyMember.findFirst({ where: { userId: uid, leftAt: null } });
    let fam: Child[] = [];
    if (me) {
      const cms = await this.db.familyMember.findMany({ where: { familyId: me.familyId, role: 'CHILD', leftAt: null } });
      const kids = await this.db.childProfile.findMany({ where: { id: { in: cms.map((c) => c.childId!).filter(Boolean) }, parentUserId: { not: uid } } });
      fam = kids.filter((k) => childAccessFor(uid, k, { child: cms.find((c) => c.childId === k.id)!, me }));
    }
    const links = await this.db.parentLink.findMany({ where: { parentUserId: uid, status: 'ACTIVE', childProfileId: { not: null } } });
    const co = links.length ? await this.db.childProfile.findMany({ where: { id: { in: links.map((l) => l.childProfileId!) }, parentUserId: { not: uid } } }) : [];
    fam = fam.filter((f) => !co.some((c) => c.id === f.id));
    return [...own.map((c) => ({ ...c, parent: true })), ...co.map((c) => ({ ...c, parent: true })), ...fam.map((c) => ({ ...c, parent: false }))];
  }

  ageDays(c: Child, on: string) {
    const b = c.birthDate ? dstr(c.birthDate) : `${c.birthYear}-07-01`;
    return Math.max(0, Math.round((Date.parse(on) - Date.parse(b)) / 86_400_000));
  }
  birth(c: Child) { return c.birthDate ? dstr(c.birthDate) : null; }

  async readings(c: Child) {
    const rows = await this.db.growthReading.findMany({ where: { childId: c.id }, orderBy: { date: 'asc' } });
    const tables = await this.tables.get();
    const sex = (c.sex === 'FEMALE' ? 'female' : 'male') as Sex;
    return rows.map((r) => {
      let d: any = {};
      try { d = JSON.parse(dec(r.dataEnc) || '{}'); } catch { d = {}; }
      const date = dstr(r.date);
      const age = this.ageDays(c, date);
      const chartAge = ageForChart(age, c.gestationWeeks);
      const points: Point[] = c.sex ? evaluate(tables, sex, chartAge, { date, weightKg: d.weightKg, heightCm: d.heightCm, headCm: d.headCm, lying: d.lying }) : [];
      return { id: r.id, date, ageDays: age, chartAge, weightKg: d.weightKg ?? null, heightCm: d.heightCm ?? null, headCm: d.headCm ?? null, lying: d.lying ?? null, where: d.where ?? null, points };
    });
  }

  async alertsFor(c: Child, rs: Awaited<ReturnType<Kids['readings']>>) {
    const rules = await this.db.growthAlertRule.findMany({ orderBy: { sortOrder: 'asc' } });
    return alerts(rules as any, rs.map((r) => ({ ageDays: r.chartAge, points: r.points, weightKg: r.weightKg })));
  }

  async schedule(c: Child, today: string) {
    const birth = this.birth(c);
    const [items, given] = await Promise.all([
      this.db.vaccineScheduleItem.findMany({ where: { status: { not: 'DRAFT' } }, orderBy: { sortOrder: 'asc' } }),
      this.db.childVaccine.findMany({ where: { childId: c.id } }),
    ]);
    const age = this.ageDays(c, today);
    return items.filter((i) => !i.campaignDate && (!i.sexOnly || i.sexOnly === c.sex)).map((i) => {
      const g = given.find((x) => x.itemId === i.id);
      const s = birth ? vaccineStatus(birth, i.ageDays, i.windowDays, today, g ? dstr(g.givenOn) : null) : { due: null, status: 'UNKNOWN' };
      return { id: i.id, code: i.code, name: i.name, dose: i.dose, ageDays: i.ageDays, optional: i.optional, notes: i.notes, reviewed: i.status === 'PUBLISHED', ...s, givenOn: g ? dstr(g.givenOn) : null, place: g ? dec(g.placeEnc) : null };
    }).concat(items.filter((i) => i.campaignDate && dstr(i.campaignDate) >= today && age >= (i.campaignFrom ?? 0) && age <= (i.campaignTo ?? 99999)).map((i) => ({
      id: i.id, code: i.code, name: i.name, dose: i.dose, ageDays: i.ageDays, optional: false, notes: i.notes, reviewed: i.status === 'PUBLISHED', due: dstr(i.campaignDate!), status: 'CAMPAIGN' as any, givenOn: null, place: null,
    })));
  }

  /** Hourly: vaccine reminders 7 days and 1 day before, campaign days, and growth check reminders, each sent once. */
  async reminders() {
    const today = todayStr('Asia/Dhaka');
    const kids = await this.db.childProfile.findMany({ where: { birthDate: { not: null } } });
    for (const c of kids) {
      const items = await this.schedule(c, today);
      for (const i of items) {
        if (!i.due || i.status === 'GIVEN' || i.optional) continue;
        for (const before of [7, 1]) {
          if (addDays(today, before) !== i.due) continue;
          const kind = `KIDS_VAX:${c.id}:${i.id}:${before}`;
          if (await this.db.notification.findFirst({ where: { userId: c.parentUserId, kind } })) continue;
          const n = i.name as L;
          await this.db.notification.create({ data: { userId: c.parentUserId, kind, title: { en: `${c.name}: ${n.en} ${before === 1 ? 'tomorrow' : 'in 7 days'}`, bn: `${c.name}: ${before === 1 ? 'আগামীকাল' : '৭ দিন পর'} ${n.bn}` }, body: { en: 'Take the vaccination card with you.', bn: 'টিকার কার্ডটা সাথে নিয়ে যাবেন।' } } });
        }
      }
      const rs = await this.db.growthReading.findFirst({ where: { childId: c.id }, orderBy: { date: 'desc' } });
      const next = nextCheck(this.ageDays(c, today), rs ? dstr(rs.date) : null, today);
      if (next <= today) {
        const kind = `KIDS_GROWTH:${c.id}:${next}`;
        if (!(await this.db.notification.findFirst({ where: { userId: c.parentUserId, kind } }))) await this.db.notification.create({ data: { userId: c.parentUserId, kind, title: { en: `Time to measure ${c.name}`, bn: `${c.name}-এর মাপ নেওয়ার সময়` }, body: { en: 'Weight and height take two minutes.', bn: 'ওজন আর উচ্চতা নিতে দুই মিনিট লাগে।' } } });
      }
    }
  }
}

@Controller('kids')
export class KidsController {
  constructor(private db: Db, private kids: Kids, private tables: GrowthTables, private features: Features) {}

  private async today(uid: string) {
    const p = await this.db.profile.findUnique({ where: { userId: uid } });
    return todayStr(p?.timezone ?? 'Asia/Dhaka');
  }
  private async standards() {
    const c = await this.db.appConfig.findUnique({ where: { key: 'growth.standards' } });
    return (c?.value ?? { status: 'REVIEW' }) as { status: string; source?: string; version?: string };
  }

  private async summary(uid: string, c: Child & { parent?: boolean }, today: string) {
    const age = this.kids.ageDays(c, today);
    const [rs, vax, ms] = await Promise.all([this.kids.readings(c), this.kids.schedule(c, today), this.milestoneState(c, today)]);
    const nextVax = vax.filter((v) => !v.optional && v.status !== 'GIVEN' && v.due).sort((a, b) => String(a.due).localeCompare(String(b.due)))[0] ?? null;
    const last = rs[rs.length - 1] ?? null;
    return {
      id: c.id, name: c.name, sex: c.sex, birthDate: this.kids.birth(c), birthYear: c.birthYear, gestationWeeks: c.gestationWeeks, parent: !!c.parent,
      ageDays: age, ageMonths: Math.floor(age / DAYS_PER_MONTH), needsSetup: !c.birthDate || !c.sex,
      last: last ? { date: last.date, weightKg: last.weightKg, heightCm: last.heightCm, headCm: last.headCm, points: last.points } : null,
      nextCheck: nextCheck(age, last?.date ?? null, today),
      nextVaccine: nextVax, overdue: vax.filter((v) => v.status === 'OVERDUE' && !v.optional).length,
      alerts: (await this.kids.alertsFor(c, rs)).length,
      milestones: { band: ms.current, done: ms.bands.find((b) => b.band === ms.current)?.items.filter((i) => i.done).length ?? 0, of: ms.bands.find((b) => b.band === ms.current)?.items.length ?? 0, concern: ms.concern.length > 0 },
    };
  }

  @Feature('kids.profiles') @Get() async list(@Uid() uid: string) {
    const today = await this.today(uid);
    const rows = await this.kids.mine(uid);
    return { children: await Promise.all(rows.map((c) => this.summary(uid, c, today))), standards: await this.standards() };
  }
  /** Add a child: name, birth date, sex and (if born early) weeks of pregnancy. */
  @Feature('kids.profiles') @Post() async add(@Uid() uid: string, @Body() b: { name: string; birthDate: string; sex?: string; gestationWeeks?: number | null }) {
    if (!b?.name || !b.birthDate || !DATE_RE.test(b.birthDate) || b.birthDate > (await this.today(uid))) throw new BadRequestException('Name and a birth date (today or earlier) are needed');
    if ((await this.db.childProfile.count({ where: { parentUserId: uid } })) >= 10) throw new BadRequestException('Up to 10 children');
    const c = await this.db.childProfile.create({ data: { parentUserId: uid, name: String(b.name).slice(0, 40), birthYear: +b.birthDate.slice(0, 4), birthDate: toDate(b.birthDate), sex: b.sex === 'FEMALE' ? 'FEMALE' : b.sex === 'MALE' ? 'MALE' : null, gestationWeeks: b.gestationWeeks ? Math.max(22, Math.min(42, Math.round(Number(b.gestationWeeks)))) : null } });
    this.features.forget(uid); // vaccines, growth and milestones open at once with the first child
    return this.one(uid, c.id);
  }
  @Feature('kids.profiles') @Get(':id') async one(@Uid() uid: string, @Param('id') id: string) {
    const { child, parent } = await this.kids.open(uid, id);
    return this.summary(uid, { ...child, parent }, await this.today(uid));
  }
  /** Birth date, sex and weeks of pregnancy at birth (for corrected age). Parents only. */
  @Feature('kids.profiles') @Patch(':id') async setup(@Uid() uid: string, @Param('id') id: string, @Body() b: { birthDate?: string; sex?: string; gestationWeeks?: number | null; name?: string }) {
    const { child, parent } = await this.kids.open(uid, id);
    if (!parent) throw new ForbiddenException('Only the parent who added the child can change this');
    const data: any = {};
    if (b.birthDate) {
      if (!DATE_RE.test(b.birthDate) || b.birthDate > (await this.today(uid))) throw new BadRequestException('Birth date must be today or earlier');
      data.birthDate = toDate(b.birthDate); data.birthYear = +b.birthDate.slice(0, 4);
    }
    if (b.sex === 'MALE' || b.sex === 'FEMALE') data.sex = b.sex;
    if ('gestationWeeks' in b) data.gestationWeeks = b.gestationWeeks == null ? null : Math.max(22, Math.min(42, Math.round(Number(b.gestationWeeks))));
    if (b.name) data.name = String(b.name).slice(0, 40);
    await this.db.childProfile.update({ where: { id: child.id }, data });
    return this.one(uid, id);
  }

  // ---- growth ---------------------------------------------------------------------------------------------------------
  @Feature('kids.growth') @Get(':id/growth') async growth(@Uid() uid: string, @Param('id') id: string, @Query('indicator') ind = 'wfa') {
    const { child } = await this.kids.open(uid, id);
    const today = await this.today(uid);
    const rs = await this.kids.readings(child);
    const age = ageForChart(this.kids.ageDays(child, today), child.gestationWeeks);
    const indicator = (['wfa', 'hfa', 'hcfa', 'bfa'].includes(ind) ? ind : 'wfa') as 'wfa' | 'hfa' | 'hcfa' | 'bfa';
    const sex = (child.sex === 'FEMALE' ? 'female' : 'male') as Sex;
    const span = age < 731 ? 731 : age <= 1856 ? 1856 : Math.min(228 * DAYS_PER_MONTH, age + 730);
    const from = indicator === 'bfa' && age >= 731 ? 731 : age > 1856 ? 1857 : 0;
    const to = indicator === 'hcfa' ? Math.min(1856, span) : span;
    const tables = await this.tables.get();
    return {
      indicator, sex: child.sex, standards: await this.standards(), ageDays: age,
      corrected: !!child.gestationWeeks && child.gestationWeeks < 37 && this.kids.ageDays(child, today) < 731,
      curves: child.sex ? curves(tables, indicator, sex, from, to, 48) : [],
      readings: rs, alerts: await this.kids.alertsFor(child, rs),
      nextCheck: nextCheck(this.kids.ageDays(child, today), rs[rs.length - 1]?.date ?? null, today),
    };
  }
  @Feature('kids.growth') @Post(':id/growth') async addReading(@Uid() uid: string, @Param('id') id: string, @Body() b: { date?: string; weightKg?: number; heightCm?: number; headCm?: number; lying?: boolean; where?: string }) {
    const { child } = await this.kids.open(uid, id);
    const today = await this.today(uid);
    const date = b.date && DATE_RE.test(b.date) && b.date <= today ? b.date : today;
    const num = (v: unknown, lo: number, hi: number) => (v == null || v === '' ? null : Number(v) >= lo && Number(v) <= hi ? Math.round(Number(v) * 100) / 100 : NaN);
    const d = { weightKg: num(b.weightKg, 0.5, 200), heightCm: num(b.heightCm, 30, 220), headCm: num(b.headCm, 25, 65), lying: typeof b.lying === 'boolean' ? b.lying : null, where: b.where === 'CLINIC' ? 'CLINIC' : 'HOME' };
    if ([d.weightKg, d.heightCm, d.headCm].some((x) => Number.isNaN(x))) throw new BadRequestException('Please check the numbers (kg and cm)');
    if (d.weightKg == null && d.heightCm == null && d.headCm == null) throw new BadRequestException('Enter at least one measurement');
    await this.db.growthReading.create({ data: { childId: child.id, date: toDate(date), dataEnc: enc(JSON.stringify(d))!, createdById: uid } });
    return this.growth(uid, id, 'wfa');
  }
  @Feature('kids.growth') @Delete(':id/growth/:rid') async delReading(@Uid() uid: string, @Param('id') id: string, @Param('rid') rid: string) {
    const { child } = await this.kids.open(uid, id);
    await this.db.growthReading.deleteMany({ where: { id: rid, childId: child.id } });
    return { ok: true };
  }

  // ---- vaccines -------------------------------------------------------------------------------------------------------
  @Feature('kids.vaccines') @Get(':id/vaccines') async vaccines(@Uid() uid: string, @Param('id') id: string) {
    const { child } = await this.kids.open(uid, id);
    const today = await this.today(uid);
    const items = await this.kids.schedule(child, today);
    return { needsBirth: !child.birthDate, items, given: items.filter((i) => i.status === 'GIVEN').length, of: items.filter((i) => !i.optional && i.status !== 'CAMPAIGN').length };
  }
  @Feature('kids.vaccines') @Post(':id/vaccines/:item') async give(@Uid() uid: string, @Param('id') id: string, @Param('item') item: string, @Body() b: { givenOn?: string; place?: string; photoKey?: string }) {
    const { child } = await this.kids.open(uid, id);
    const today = await this.today(uid);
    const it = await this.db.vaccineScheduleItem.findUnique({ where: { id: item } });
    if (!it) throw new NotFoundException('Vaccine not found');
    const givenOn = b.givenOn && DATE_RE.test(b.givenOn) && b.givenOn <= today ? b.givenOn : today;
    const data = { givenOn: toDate(givenOn), placeEnc: enc(b.place ? String(b.place).slice(0, 80) : null), photoKey: b.photoKey ?? null };
    await this.db.childVaccine.upsert({ where: { childId_itemId: { childId: child.id, itemId: it.id } }, create: { childId: child.id, itemId: it.id, ...data }, update: data });
    return this.vaccines(uid, id);
  }
  @Feature('kids.vaccines') @Delete(':id/vaccines/:item') async ungive(@Uid() uid: string, @Param('id') id: string, @Param('item') item: string) {
    const { child } = await this.kids.open(uid, id);
    await this.db.childVaccine.deleteMany({ where: { childId: child.id, itemId: item } });
    return this.vaccines(uid, id);
  }

  // ---- milestones -----------------------------------------------------------------------------------------------------
  private async milestoneState(c: Child, today: string) {
    const months = Math.floor(ageForChart(this.kids.ageDays(c, today), c.gestationWeeks) / DAYS_PER_MONTH);
    const [items, done, ideas] = await Promise.all([
      this.db.milestoneItem.findMany({ where: { status: { not: 'DRAFT' } }, orderBy: [{ band: 'asc' }, { sortOrder: 'asc' }] }),
      this.db.childMilestone.findMany({ where: { childId: c.id } }),
      this.db.childActivityIdea.findMany({ orderBy: { sortOrder: 'asc' } }),
    ]);
    const set = new Set(done.map((d) => d.itemId));
    const bands = [...new Set(items.map((i) => i.band))].sort((a, b) => a - b);
    const current = [...bands].reverse().find((b) => b <= Math.max(months, bands[0])) ?? bands[0];
    const next = bands.find((b) => b > current) ?? null;
    return {
      months, current, next, reviewed: items.every((i) => i.status === 'PUBLISHED'),
      bands: bands.map((b) => ({ band: b, items: items.filter((i) => i.band === b).map((i) => ({ id: i.id, domain: i.domain, text: i.text, done: set.has(i.id) })) })),
      concern: milestoneConcern(months, items.map((i) => ({ band: i.band, done: set.has(i.id) })), 2),
      ideas: ideas.filter((i) => i.band === current || i.band === next),
    };
  }
  @Feature('kids.milestones') @Get(':id/milestones') async milestones(@Uid() uid: string, @Param('id') id: string) {
    const { child } = await this.kids.open(uid, id);
    return this.milestoneState(child, await this.today(uid));
  }
  @Feature('kids.milestones') @Post(':id/milestones/:item') async tick(@Uid() uid: string, @Param('id') id: string, @Param('item') item: string, @Body() b: { done?: boolean }) {
    const { child } = await this.kids.open(uid, id);
    if (b.done === false) await this.db.childMilestone.deleteMany({ where: { childId: child.id, itemId: item } });
    else await this.db.childMilestone.upsert({ where: { childId_itemId: { childId: child.id, itemId: item } }, create: { childId: child.id, itemId: item }, update: {} });
    return this.milestones(uid, id);
  }
  /** An activity idea becomes an optional weekly task for the parent. */
  @Feature('kids.milestones') @Post(':id/ideas/:idea/task') async ideaTask(@Uid() uid: string, @Param('id') id: string, @Param('idea') idea: string) {
    const { child } = await this.kids.open(uid, id);
    const i = await this.db.childActivityIdea.findUnique({ where: { id: idea } });
    if (!i) throw new NotFoundException('Idea not found');
    const t = i.text as L;
    const title = { en: `${child.name}: ${t.en}`, bn: `${child.name}: ${t.bn}` };
    const have = await this.db.userTask.findFirst({ where: { userId: uid, active: true, title: { equals: title } } });
    if (!have) await this.db.userTask.create({ data: { userId: uid, title, category: 'FAMILY' as any, weight: 3, icon: 'heart', areaId: 'PEOPLE', rrule: 'FREQ=WEEKLY', startDate: toDate(await this.today(uid)) } });
    return { ok: true };
  }

  // ---- export and delete ------------------------------------------------------------------------------------------------
  @Feature('kids.profiles') @Get(':id/export') async export(@Uid() uid: string, @Param('id') id: string) {
    const { child } = await this.kids.open(uid, id);
    const today = await this.today(uid);
    const [rs, vax, ms] = await Promise.all([this.kids.readings(child), this.kids.schedule(child, today), this.milestoneState(child, today)]);
    const p = (r: any, k: string) => r.points.find((x: Point) => x.indicator === k)?.pct ?? '';
    const lines = [['section', 'date', 'item', 'weight_kg', 'height_cm', 'head_cm', 'weight_pct', 'height_pct', 'head_pct', 'bmi_pct', 'note'].join(',')];
    for (const r of rs) lines.push(['growth', r.date, '', r.weightKg ?? '', r.heightCm ?? '', r.headCm ?? '', p(r, 'wfa'), p(r, 'hfa'), p(r, 'hcfa'), p(r, 'bfa'), r.where ?? ''].map(csvCell).join(','));
    for (const v of vax) lines.push(['vaccine', v.givenOn ?? v.due ?? '', (v.name as L).en, '', '', '', '', '', '', '', v.status].map(csvCell).join(','));
    for (const b of ms.bands) for (const i of b.items) if (i.done) lines.push(['milestone', '', (i.text as L).en, '', '', '', '', '', '', '', `${b.band} months`].map(csvCell).join(','));
    return { name: child.name, csv: lines.join('\n') };
  }
  /** Parents can delete the whole record (readings, vaccines, milestones) and the profile itself. */
  @Feature('kids.profiles') @Delete(':id/record') async wipe(@Uid() uid: string, @Param('id') id: string, @Query('profile') profile?: string) {
    const { child, parent } = await this.kids.open(uid, id);
    if (!parent) throw new ForbiddenException('Only the parent who added the child can delete the record');
    await this.db.$transaction([
      this.db.growthReading.deleteMany({ where: { childId: child.id } }),
      this.db.childVaccine.deleteMany({ where: { childId: child.id } }),
      this.db.childMilestone.deleteMany({ where: { childId: child.id } }),
    ]);
    if (profile === '1') {
      await this.db.familyMember.updateMany({ where: { childId: child.id, leftAt: null }, data: { leftAt: new Date() } });
      await this.db.childProfile.delete({ where: { id: child.id } });
      this.features.forget(uid);
    }
    return { ok: true };
  }
}

/** Medical reviewer approves the WHO import as a whole; the rest goes through the review queues. */
@FeatureExempt('admin or system')
@Roles(...ADMIN_ROLES, 'REVIEWER_MEDICAL')
@Controller('admin/kids')
export class KidsAdminController {
  constructor(private db: Db, private tables: GrowthTables) {}
  @Get() async status() {
    const [cfg, rows, vax, ms, rules] = await Promise.all([
      this.db.appConfig.findUnique({ where: { key: 'growth.standards' } }), this.db.growthStandard.groupBy({ by: ['indicator', 'sex'], _count: true }),
      this.db.vaccineScheduleItem.groupBy({ by: ['status'], _count: true }), this.db.milestoneItem.groupBy({ by: ['status'], _count: true }), this.db.growthAlertRule.groupBy({ by: ['status'], _count: true }),
    ]);
    return { standards: cfg?.value ?? null, tables: rows, vaccines: vax, milestones: ms, rules };
  }
  @Post('standards/approve') async approve(@Me() me: AuthUser, @Body() b: { note?: string } = {}) {
    const cfg = await this.db.appConfig.findUnique({ where: { key: 'growth.standards' } });
    const before = (cfg?.value ?? {}) as Record<string, unknown>;
    const value = { ...before, status: 'PUBLISHED', reviewedById: me.id, reviewedAt: new Date().toISOString(), note: b.note ?? '' };
    await this.db.appConfig.upsert({ where: { key: 'growth.standards' }, create: { key: 'growth.standards', value }, update: { value } });
    await this.db.auditLog.create({ data: { actorId: me.id, action: 'review', entity: 'growth-standards', entityId: 'who', before: before as object, after: value } });
    this.tables.invalidate();
    return value;
  }
}

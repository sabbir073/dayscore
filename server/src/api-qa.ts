import { FeatureExempt } from './features';
/**
 * Phase 4 Part 5: QA & Verify center for the owner and testers. Requirements board (from docs/gap.json) with marks and
 * comments, time travel and day simulation on test accounts only, run jobs now, test premium, build and content status,
 * schema check, live rule tests and privacy probes, and a one-click test world. Plus the activity media coverage page.
 */
import { BadRequestException, Body, Controller, ForbiddenException, Get, NotFoundException, Param, Patch, Post, Put, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import * as argon2 from 'argon2';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { ADMIN_ROLES, AuthUser, Me, Roles, addDays, dstr, toDate } from './common';
import { Db } from './db';
import { DayService } from './days';
import { P4Jobs } from './api-p4';
import { Billing } from './api-billing';
import { safePayload } from './share';
import { missingMedia } from './admin';

const TEST_DOMAIN = '@test.dayscore.app';
const dataFile = (...p: string[]) => join(process.cwd(), 'data', ...p);
const readJson = (f: string, fb: any) => { try { return JSON.parse(readFileSync(f, 'utf8')); } catch { return fb; } };

@FeatureExempt('admin')
@Roles(...ADMIN_ROLES, 'QA_TESTER')
@Controller('admin/qa')
export class QaAdminController {
  constructor(private db: Db, private days: DayService, private jobs: P4Jobs, private billing: Billing) {}

  /** Only QA test accounts can be moved in time or filled with fake days. Never a real user. */
  private async testUser(id: string) {
    const u = await this.db.user.findUnique({ where: { id } });
    if (!u) throw new NotFoundException('No such user');
    if (!(u.email ?? '').endsWith(TEST_DOMAIN) && u.role !== 'QA_TESTER') throw new ForbiddenException(`Only test accounts (${TEST_DOMAIN}) can be used here`);
    return u;
  }

  // ---- 5.1 requirements board ------------------------------------------------------------------------------------------------
  @Get('requirements') async requirements(@Query('phase') phase?: string, @Query('status') status?: string, @Query('q') q?: string) {
    const gap = readJson(dataFile('qa', 'gap.json'), { items: [] });
    const marks = new Map((await this.db.qaMark.findMany()).map((m) => [m.reqId, m]));
    let items = (gap.items as any[]).map((it) => ({ ...it, owner: marks.get(it.id) ?? null }));
    if (phase) items = items.filter((x) => String(x.phase) === phase);
    if (status) items = items.filter((x) => x.status === status);
    if (q) { const t = q.toLowerCase(); items = items.filter((x) => `${x.id} ${x.req} ${x.area}`.toLowerCase().includes(t)); }
    const count = (k: string) => (gap.items as any[]).filter((x) => x.status === k).length;
    return { generatedAt: gap.generatedAt, totals: { all: gap.items.length, DONE: count('DONE'), PARTIAL: count('PARTIAL'), MISSING: count('MISSING'), BROKEN: count('BROKEN'), NOT_APPLICABLE: count('NOT_APPLICABLE') }, items };
  }
  @Put('requirements/:id') async mark(@Me() me: AuthUser, @Param('id') id: string, @Body() b: { mark?: string; comment?: string }) {
    const mark = ['PASS', 'FAIL', 'PARTIAL', 'SKIP', 'NONE'].includes(String(b.mark)) ? String(b.mark) : 'NONE';
    return this.db.qaMark.upsert({ where: { reqId: id }, create: { reqId: id, mark, comment: String(b.comment ?? '').slice(0, 2000), byId: me.id }, update: { mark, comment: String(b.comment ?? '').slice(0, 2000), byId: me.id } });
  }
  @Get('requirements.csv') async csv(@Res() res: Response) {
    const { items } = await this.requirements();
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = [['id', 'phase', 'area', 'requirement', 'status', 'evidence', 'howVerified', 'fixMilestone', 'ownerMark', 'ownerComment'].join(','), ...items.map((x: any) => [x.id, x.phase, x.area, x.req, x.status, x.evidence, x.howVerified, x.fixMilestone, x.owner?.mark, x.owner?.comment].map(esc).join(','))];
    res.setHeader('Content-Disposition', 'attachment; filename="dayscore-requirements.csv"');
    res.type('text/csv').send('﻿' + rows.join('\n'));
  }

  // ---- 5.2 test accounts, time travel, simulate days ----------------------------------------------------------------------------
  @Get('testers') async testers() {
    const us = await this.db.user.findMany({ where: { OR: [{ email: { endsWith: TEST_DOMAIN } }, { role: 'QA_TESTER' }] }, select: { id: true, name: true, email: true, role: true, plan: true, qaDayOffset: true, premiumUntil: true }, orderBy: { email: 'asc' } });
    return us;
  }
  @Post('time-travel') async travel(@Body() b: { userId: string; days: number }) {
    await this.testUser(b.userId);
    const d = Math.max(-365, Math.min(365, Math.round(Number(b.days)) || 0));
    await this.db.user.update({ where: { id: b.userId }, data: { qaDayOffset: d } });
    const { today } = await this.days.ctx(b.userId);
    return { ok: true, offset: d, today };
  }
  /** Fills the last N days with logs. pattern: good (90%), mixed (60%), lazy (20%), none. */
  @Post('simulate') async simulate(@Me() me: AuthUser, @Body() b: { userId: string; days: number; pattern?: string }) {
    await this.testUser(b.userId);
    const n = Math.max(1, Math.min(90, Math.round(Number(b.days)) || 7));
    const p = ({ good: 0.9, mixed: 0.6, lazy: 0.2, none: 0 } as Record<string, number>)[b.pattern ?? 'mixed'] ?? 0.6;
    const { today } = await this.days.ctx(b.userId);
    const timeline: { date: string; score: number; done: number; total: number }[] = [];
    let seed = n * 7919;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = n; i >= 1; i--) {
      const date = addDays(today, -i);
      for (const t of await this.days.tasks(b.userId, date)) if (t.status === 'PENDING' && rnd() < p) await this.days.log(b.userId, t.id, date, 'DONE');
      const s = await this.days.recompute(b.userId, date);
      timeline.push({ date, score: s.score, done: s.done, total: s.total });
    }
    const stats = await this.days.stats(b.userId, today);
    const run = await this.db.qaRun.create({ data: { kind: 'SIMULATE', userId: b.userId, byId: me.id, input: { days: n, pattern: b.pattern ?? 'mixed' }, timeline, ok: true, reqIds: ['P4.5.2'] } });
    return { runId: run.id, timeline, stats };
  }
  @Get('runs') runs() { return this.db.qaRun.findMany({ orderBy: { at: 'desc' }, take: 50 }); }

  // ---- 5.3 run jobs now, test premium ----------------------------------------------------------------------------------------------
  @Post('jobs/:name') async job(@Me() me: AuthUser, @Param('name') name: string, @Body() b: { at?: string }) {
    const at = b.at ? new Date(b.at) : new Date();
    let result: unknown;
    if (name === 'friend-examples') result = await this.jobs.friendExamples(at);
    else if (name === 'check-links') result = await this.jobs.checkLinks();
    else if (name === 'recompute-today') { let n = 0; for (const u of await this.testers()) { const { today } = await this.days.ctx(u.id); await this.days.recompute(u.id, today); n++; } result = n; }
    else throw new BadRequestException('Jobs: friend-examples, check-links, recompute-today');
    await this.db.qaRun.create({ data: { kind: `JOB:${name}`, byId: me.id, input: { at: at.toISOString() }, timeline: [], ok: true, reqIds: ['P4.5.3'] } });
    return { ok: true, result };
  }
  @Post('premium') async premium(@Body() b: { userId: string; days: number }) {
    await this.testUser(b.userId);
    const days = Math.max(0, Math.min(60, Math.round(Number(b.days)) || 0));
    await this.db.user.update({ where: { id: b.userId }, data: { premiumUntil: days ? new Date(Date.now() + days * 86_400_000) : null } });
    await this.billing.refresh(b.userId);
    return this.db.user.findUnique({ where: { id: b.userId }, select: { plan: true, premiumUntil: true } });
  }

  // ---- 5.4 build info, content packs, schema ----------------------------------------------------------------------------------------
  @Get('build') async build() {
    const pkg = readJson(join(process.cwd(), 'package.json'), {});
    const applied = await this.db.$queryRawUnsafe<{ migration_name: string; finished_at: Date | null }[]>('SELECT migration_name, finished_at FROM _prisma_migrations ORDER BY started_at');
    const dir = join(process.cwd(), 'prisma', 'migrations');
    const files = existsSync(dir) ? readdirSync(dir).filter((f) => /^\d+_/.test(f)).sort() : [];
    const done = new Set(applied.filter((m) => m.finished_at).map((m) => m.migration_name));
    return {
      api: pkg.version ?? '0.0.0', commit: process.env.GIT_SHA ?? null, node: process.version, startedAt: new Date(Date.now() - process.uptime() * 1000), env: process.env.NODE_ENV ?? 'development',
      app: readJson(dataFile('qa', 'app-build.json'), null),
      schema: { migrations: files.length, applied: done.size, pending: files.filter((f) => !done.has(f)), ok: files.every((f) => done.has(f)) },
    };
  }
  @Get('content') async content() {
    const n = (m: string, where: object = {}) => (this.db as any)[m].count({ where });
    const rows: [string, string, number, Promise<number>][] = [
      ['17.12', 'Foods', 1000, n('foodItem')], ['17.12', 'Dishes', 60, n('dish')], ['4.16', 'Activity items', 300, n('activityItem')],
      ['4.16', 'Pose animations', 300, n('poseAnimation')], ['4.1', 'Guided routines', 80, n('guidedRoutine')], ['7.5', 'Hadith', 40, n('hadith')],
      ['7.18', 'Islamic articles', 8, n('selfCareArticle', { area: 'ISLAM' })], ['6.12', 'Ramadan program variants', 1, n('program', { variantOf: { not: null } })],
      ['21.6', 'Share card types', 6, n('shareCardTemplate', { active: true })], ['7.3', 'Quran ayat', 6236, n('quranAyah').catch(() => 0)],
    ];
    const out = [];
    for (const [req, name, min, p] of rows) { const have = await p; out.push({ req, name, min, have, ok: have >= min }); }
    return { packs: out, coverage: await coverage(this.db) };
  }

  // ---- 5.5 rule tests and privacy probes, run live ------------------------------------------------------------------------------------
  @Get('tests') async tests() {
    const t: { req: string; name: string; ok: boolean; detail?: string }[] = [];
    const add = (req: string, name: string, ok: boolean, detail?: string) => t.push({ req, name, ok, detail });
    const score = DayService.score([{ status: 'DONE', weight: 5 }, { status: 'RESTED', weight: 5 }, { status: 'PAUSED' as any, weight: 5 }]);
    add('4.15', 'Paused (sick) and rested tasks never lower the score', score.score === 100);
    const soft = P4Jobs.exampleCopy('GENTLE', { name: 'Rafi', task: { en: 'Walk', bn: 'হাঁটা' }, gap: 2 });
    add('2.33', 'Soft style never names a friend', !soft.en.includes('Rafi'));
    const direct = P4Jobs.exampleCopy('DIRECT', { name: 'Rafi', task: { en: 'Walk', bn: 'হাঁটা' }, gap: 2 });
    add('2.33', 'Direct style names the friend and an action, no gap', direct.en.includes('Rafi') && !/behind/.test(direct.en));
    const firm = P4Jobs.exampleCopy('FIRM', { name: 'Rafi', task: { en: 'Walk', bn: 'হাঁটা' }, gap: 2 });
    add('2.33', 'Firm style shows the gap in the app', /2 tasks behind/.test(firm.en));
    const push = P4Jobs.exampleCopy('FIRM', { name: 'Rafi', task: { en: 'Walk', bn: 'হাঁটা' }, gap: 2 }, true);
    add('2.33', 'The gap never appears in a push', !/behind/.test(push.en));
    const anon = P4Jobs.exampleCopy('FIRM', { name: null, task: { en: 'Walk', bn: 'হাঁটা' }, gap: 2 });
    add('2.31', 'Without consent the example is anonymous', !/Rafi/.test(anon.en));
    const sp = safePayload({ score: 80, weight: 72, cycle: 'day 3', income: 50000, prayers: 5, name: 'x' }, false);
    add('21.18', 'Share cards drop health, money and cycle fields', !('weight' in sp) && !('cycle' in sp) && !('income' in sp) && sp.score === '80');
    add('21.19', 'Faith items stay off cards unless turned on', !('prayers' in sp) && 'prayers' in safePayload({ prayers: 5 }, true));
    const nud = ((await this.db.appConfig.findUnique({ where: { key: 'social' } }))?.value ?? {}) as any;
    add('2.18', 'Nudges capped at 3 a day per member', (nud.nudgesPerDay ?? 3) <= 3, `nudgesPerDay=${nud.nudgesPerDay ?? 3}`);
    const nut = ((await this.db.appConfig.findUnique({ where: { key: 'nutrition' } }))?.value ?? {}) as any;
    add('9.8', 'Energy floors 1200 (women) / 1500 (men)', (nut.kcalFloorWomen ?? 1200) >= 1200 && (nut.kcalFloorMen ?? 1500) >= 1500);
    const miss = await missingMedia(this.db, (await this.db.guidedRoutine.findMany({ where: { status: 'PUBLISHED' }, select: { id: true } })).map((r) => r.id));
    add('P0.1', 'Every published routine step has how-to media', miss.length === 0, miss.slice(0, 10).join(', '));
    // Privacy probes against the live database.
    const minors = (await this.db.healthProfile.findMany({ where: { ageBand: 'UNDER_18' }, select: { userId: true } })).map((h) => h.userId);
    const kidsOnBoards = await this.db.user.count({ where: { boardCountry: true, boardHidden: false, id: { in: minors } } });
    add('3.9', 'No under-18 account is opted into public boards', kidsOnBoards <= 0, `count=${kidsOnBoards}`);
    const leaked = await this.db.shareCard.findMany({ take: 500, orderBy: { createdAt: 'desc' }, select: { payload: true } });
    const bad = leaked.filter((c) => Object.keys(c.payload as object).some((k) => !['score', 'streak', 'days', 'rank', 'change', 'title', 'circle', 'code', 'badge', 'milestone', 'week', 'prayers', 'name', 'invite'].includes(k)));
    add('21.18', 'Stored share cards carry only allowed fields', bad.length === 0, `bad=${bad.length}`);
    const golden = existsSync(dataFile('qa', 'golden')) ? readdirSync(dataFile('qa', 'golden')).filter((f) => f.endsWith('.png')) : [];
    return { ranAt: new Date(), passed: t.filter((x) => x.ok).length, total: t.length, tests: t, golden };
  }
  @Get('golden/:file') golden(@Param('file') file: string, @Res() res: Response) {
    if (!/^[\w.-]+\.png$/.test(file)) throw new BadRequestException();
    const f = dataFile('qa', 'golden', file);
    if (!existsSync(f)) throw new NotFoundException();
    res.type('png').send(readFileSync(f));
  }

  // ---- 5.6 one-click test world -------------------------------------------------------------------------------------------------------
  /** 8 test users, 2 circles with plans, 1 family, a buddy pair and 30 days of history. Safe to run again (it resets the world). */
  @Post('seed-world') async seedWorld(@Me() me: AuthUser) {
    const pass = await argon2.hash(process.env.QA_PASSWORD ?? 'QaTest12345');
    const names = ['Ayesha', 'Babul', 'Chaity', 'Dipu', 'Esha', 'Farhan', 'Gazi', 'Hena'];
    const ids: string[] = [];
    for (const [i, nm] of names.entries()) {
      const email = `qa${i + 1}${TEST_DOMAIN}`;
      const u = await this.db.user.upsert({ where: { email }, create: { email, name: `${nm} Test`, passwordHash: pass, role: 'QA_TESTER', emailVerifiedAt: new Date(), locale: i % 2 ? 'en' : 'bn', coachStyle: ['GENTLE', 'DIRECT', 'FIRM'][i % 3], allowAsExample: i !== 3 } as any, update: { qaDayOffset: 0, passwordHash: pass } });
      await this.db.profile.upsert({ where: { userId: u.id }, create: { userId: u.id, religionCode: i < 6 ? 'ISLAM' : 'HINDUISM', onboardingDone: true }, update: {} }).catch(() => undefined);
      ids.push(u.id);
    }
    // Fresh history: the test users' own tasks, logs and circles are rebuilt.
    await this.db.taskLog.deleteMany({ where: { userId: { in: ids } } });
    await this.db.daySummary.deleteMany({ where: { userId: { in: ids } } });
    await this.db.circleMember.deleteMany({ where: { userId: { in: ids } } });
    await this.db.userTask.deleteMany({ where: { userId: { in: ids } } });
    const tpls = await this.db.taskTemplate.findMany({ where: { id: { in: ['tpl_fajr', 'tpl_isha', 'tpl_quran'] } } });
    for (const uid of ids) for (const t of tpls) await this.db.userTask.create({ data: { userId: uid, templateId: t.id, title: t.title as any, category: t.category, timeOfDay: t.timeOfDay, time: t.time, weight: t.defaultWeight, icon: t.icon, startDate: toDate(addDays(dstr(new Date()), -40)) } });
    const circles = [];
    for (const [ci, [name, emoji, members]] of ([['QA Walkers', '🚶', ids.slice(0, 5)], ['QA Study Group', '📚', ids.slice(4, 8)]] as [string, string, string[]][]).entries()) {
      await this.db.circle.deleteMany({ where: { name, leaderId: members[0] } });
      const c = await this.db.circle.create({ data: { name, emoji, purpose: ci ? 'STUDY' : 'FITNESS', leaderId: members[0], code: `QA${ci}${Math.random().toString(36).slice(2, 6).toUpperCase()}` } as any });
      for (const [mi, uid] of members.entries()) await this.db.circleMember.create({ data: { circleId: c.id, userId: uid, role: mi === 0 ? 'LEADER' : 'MEMBER', status: 'ACTIVE', joinedAt: new Date(Date.now() - 35 * 86_400_000) } as any });
      const plan = await this.db.circlePlan.create({ data: { circleId: c.id, publishedAt: new Date() } as any });
      const blocks = ci ? [['Study 45 min', 'পড়া ৪৫ মিনিট', 1200, 'STUDY'], ['Revise notes', 'নোট রিভিশন', 1260, 'STUDY'], ['Sleep on time', 'সময়মতো ঘুম', 1380, 'SLEEP']] : [['Morning walk', 'সকালের হাঁটা', 390, 'FITNESS'], ['Stretch 10 min', 'স্ট্রেচ ১০ মিনিট', 1140, 'FITNESS'], ['Water 8 glasses', '৮ গ্লাস পানি', 720, 'FOOD']];
      for (const [bi, [en, bn, startMin, cat]] of (blocks as [string, string, number, string][]).entries()) {
        const blk = await this.db.planBlock.create({ data: { planId: plan.id, weekdays: [], startMin, type: 'CUSTOM', title: { en, bn }, icon: 'check', weight: 6, order: bi } as any });
        for (const uid of members) await this.db.userTask.create({ data: { userId: uid, title: { en, bn }, category: cat as any, time: `${String(Math.floor(startMin / 60)).padStart(2, '0')}:${String(startMin % 60).padStart(2, '0')}`, weight: 6, icon: 'check', circleId: c.id, planBlockId: blk.id, startDate: toDate(addDays(dstr(new Date()), -40)) } });
      }
      circles.push(c.id);
    }
    // Buddy pair: qa1 and qa2 in the walkers circle.
    await this.db.circleMember.updateMany({ where: { circleId: circles[0], userId: ids[0] }, data: { buddyId: ids[1], buddyChangedAt: new Date(Date.now() - 10 * 86_400_000) } });
    await this.db.circleMember.updateMany({ where: { circleId: circles[0], userId: ids[1] }, data: { buddyId: ids[0], buddyChangedAt: new Date(Date.now() - 10 * 86_400_000) } });
    // Family: qa5 owner, qa6 adult, qa7 teen.
    const fam = await this.db.family.findFirst({ where: { ownerId: ids[4] } });
    if (!fam) {
      const f = await this.db.family.create({ data: { name: 'QA Family', ownerId: ids[4], code: `QF${Math.random().toString(36).slice(2, 6).toUpperCase()}` } as any });
      for (const [uid, role] of [[ids[4], 'OWNER'], [ids[5], 'ADULT'], [ids[6], 'TEEN']] as [string, string][]) await this.db.familyMember.create({ data: { familyId: f.id, userId: uid, role, name: names[ids.indexOf(uid)] } }).catch(() => undefined);
    }
    // 30 days: different patterns so boards, help lists and examples all have something to show.
    const patterns = ['good', 'good', 'mixed', 'lazy', 'mixed', 'good', 'none', 'mixed'];
    for (const [i, uid] of ids.entries()) await this.simulate(me, { userId: uid, days: 30, pattern: patterns[i] });
    await this.db.qaRun.create({ data: { kind: 'SEED_WORLD', byId: me.id, input: { users: ids.length, circles: circles.length }, timeline: [], ok: true, reqIds: ['P4.5.6'] } });
    return { ok: true, users: await this.testers(), circles, password: process.env.QA_PASSWORD ? '(QA_PASSWORD)' : 'QaTest12345' };
  }
}

/** Per kind: how many items have a pose animation, an uploaded video, a working video link, and which steps have nothing. */
export async function coverage(db: any) {
  const items = await db.activityItem.findMany({ select: { slug: true, kind: true, name: true } });
  const anims = new Map((await db.poseAnimation.findMany({ select: { itemSlug: true, linkUrl: true, linkOk: true, mediaUrl: true, reviewedAt: true, preferred: true } })).map((a: any) => [a.itemSlug, a]));
  const vids = new Set((await db.mediaVideo.findMany({ where: { status: 'READY', itemSlug: { not: null } }, select: { itemSlug: true } })).map((v: any) => v.itemSlug));
  const kinds = new Map<string, any>();
  const missing: any[] = [];
  for (const it of items) {
    const a: any = anims.get(it.slug);
    const k = kinds.get(it.kind) ?? { kind: it.kind, items: 0, animation: 0, video: 0, link: 0, reviewed: 0, none: 0 };
    k.items++;
    if (a) k.animation++;
    if (vids.has(it.slug) || a?.mediaUrl) k.video++;
    if (a?.linkUrl && a.linkOk !== false) k.link++;
    if (a?.reviewedAt) k.reviewed++;
    if (!a && !vids.has(it.slug)) { k.none++; missing.push({ slug: it.slug, kind: it.kind, name: it.name }); }
    kinds.set(it.kind, k);
  }
  const steps = await db.routineStep.findMany({ select: { itemSlug: true, routine: { select: { slug: true, status: true } } } });
  const bare = steps.filter((s: any) => !anims.has(s.itemSlug) && !vids.has(s.itemSlug)).map((s: any) => ({ routine: s.routine.slug, item: s.itemSlug }));
  return { kinds: [...kinds.values()].sort((a, b) => a.kind.localeCompare(b.kind)), missing, bareSteps: bare, steps: steps.length };
}

@FeatureExempt('admin')
@Roles(...ADMIN_ROLES)
@Controller('admin/activities')
export class CoverageAdminController {
  constructor(private db: Db) {}
  @Get('coverage') cover() { return coverage(this.db); }

  /** Video link with start/end seconds (YouTube or any https video), source and licence. `preferred` picks what the player shows first. */
  @Patch(':slug/link') async link(@Me() me: AuthUser, @Param('slug') slug: string, @Body() b: { linkUrl?: string | null; linkStart?: number | null; linkEnd?: number | null; linkSource?: string | null; linkLicense?: string | null; preferred?: string | null }) {
    if (b.linkUrl && !/^https:\/\/[^\s]+$/.test(b.linkUrl)) throw new BadRequestException('Use an https link');
    if (b.linkStart != null && b.linkEnd != null && Number(b.linkEnd) <= Number(b.linkStart)) throw new BadRequestException('End must be after start');
    if (b.preferred && !['ANIMATION', 'VIDEO', 'LINK'].includes(b.preferred)) throw new BadRequestException('preferred: ANIMATION, VIDEO or LINK');
    const a = await this.db.poseAnimation.findUnique({ where: { itemSlug: slug } });
    if (!a) throw new NotFoundException('This item has no animation row yet');
    const data: any = {};
    for (const k of ['linkUrl', 'linkSource', 'linkLicense', 'preferred']) if (k in b) data[k] = (b as any)[k] || null;
    for (const k of ['linkStart', 'linkEnd']) if (k in b) data[k] = (b as any)[k] == null ? null : Math.max(0, Math.round(Number((b as any)[k])));
    if ('linkUrl' in b) { data.linkOk = null; data.linkCheckedAt = null; }
    const row = await this.db.poseAnimation.update({ where: { itemSlug: slug }, data });
    await this.db.auditLog.create({ data: { actorId: me.id, action: 'update', entity: 'animation-link', entityId: slug, before: a as any, after: row as any } }).catch(() => undefined);
    return row;
  }
}

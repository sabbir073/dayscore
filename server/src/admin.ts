import { FeatureExempt } from './features';
import { BadRequestException, Body, Controller, Delete, ForbiddenException, Get, NotFoundException, Param, Patch, Post, Query } from '@nestjs/common';
import { ADMIN_ROLES, AuthUser, Me, Roles, addDays, dstr, pick, toDate, todayStr } from './common';
import { Billing } from './api-billing';
import { DayService } from './days';
import { Db } from './db';

type Content = { model: string; id: string; num?: boolean; order?: Record<string, 'asc' | 'desc'>; editors?: string[] };
const EDIT = ['ADMIN', 'SUPER_ADMIN'];

/** Admin-managed tables. Moderators can read everything and edit content; settings need an admin. */
/** Item slugs used in these routines (by id or slug) that have no pose animation, uploaded video or working video link. */
export async function missingMedia(db: any, routines: string[]) {
  const rs = await db.guidedRoutine.findMany({ where: { OR: [{ id: { in: routines } }, { slug: { in: routines } }] }, include: { steps: true } });
  const slugs = [...new Set(rs.flatMap((r: any) => r.steps.map((s: any) => s.itemSlug)))] as string[];
  const anims = await db.poseAnimation.findMany({ where: { itemSlug: { in: slugs } }, select: { itemSlug: true, keyframes: true, mediaUrl: true, linkUrl: true, linkOk: true } });
  const ok = new Set(anims.filter((a: any) => (Array.isArray(a.keyframes) && a.keyframes.length) || a.mediaUrl || (a.linkUrl && a.linkOk !== false)).map((a: any) => a.itemSlug));
  const vids = await db.mediaVideo.findMany({ where: { itemSlug: { in: slugs }, status: 'READY' }, select: { itemSlug: true } });
  for (const v of vids) ok.add(v.itemSlug);
  return slugs.filter((x) => !ok.has(x));
}

export const CONTENT: Record<string, Content> = {
  religions: { model: 'religion', id: 'code', order: { sortOrder: 'asc' }, editors: EDIT },
  professions: { model: 'profession', id: 'code', order: { sortOrder: 'asc' }, editors: EDIT },
  'task-templates': { model: 'taskTemplate', id: 'id', order: { sortOrder: 'asc' } },
  programs: { model: 'program', id: 'id', order: { sortOrder: 'asc' } },
  'program-steps': { model: 'programStep', id: 'id', order: { week: 'asc' } },
  exercises: { model: 'exercise', id: 'id', order: { sortOrder: 'asc' } },
  faith: { model: 'faithContent', id: 'id', order: { sortOrder: 'asc' } },
  messages: { model: 'messageTemplate', id: 'id', order: { moment: 'asc' } },
  lessons: { model: 'dailyLesson', id: 'id', order: { day: 'asc' } },
  survey: { model: 'surveyQuestion', id: 'id', order: { day: 'asc' } },
  'fin-categories': { model: 'finCategory', id: 'id', order: { sortOrder: 'asc' }, editors: EDIT },
  config: { model: 'appConfig', id: 'key', editors: EDIT },
  flags: { model: 'featureFlag', id: 'key', editors: EDIT },
  plans: { model: 'planDef', id: 'code', editors: EDIT },
  help: { model: 'helpResource', id: 'id', order: { sortOrder: 'asc' }, editors: EDIT },
  achievements: { model: 'achievement', id: 'code', order: { sortOrder: 'asc' }, editors: EDIT },
  broadcasts: { model: 'broadcast', id: 'id', order: { createdAt: 'desc' }, editors: EDIT },
  // Phase 2 content
  activities: { model: 'activityItem', id: 'slug', order: { kind: 'asc' } },
  routines: { model: 'guidedRoutine', id: 'slug', order: { sortOrder: 'asc' } },
  'routine-steps': { model: 'routineStep', id: 'id', order: { order: 'asc' } },
  foods: { model: 'foodItem', id: 'id', order: { id: 'asc' } },
  dishes: { model: 'dish', id: 'id', order: { id: 'asc' } },
  conditions: { model: 'conditionRule', id: 'id', order: { condition: 'asc' } },
  'cycle-rules': { model: 'cycleRule', id: 'id', order: { sortOrder: 'asc' } },
  'cycle-symptoms': { model: 'cycleSymptom', id: 'code', order: { sortOrder: 'asc' } },
  'family-templates': { model: 'familyTemplate', id: 'id', order: { sortOrder: 'asc' } },
  'vaccine-schedule': { model: 'vaccineScheduleItem', id: 'id', order: { sortOrder: 'asc' } },
  'milestone-items': { model: 'milestoneItem', id: 'id', order: { sortOrder: 'asc' } },
  'growth-alert-rules': { model: 'growthAlertRule', id: 'id', order: { sortOrder: 'asc' } },
  'child-activities': { model: 'childActivityIdea', id: 'id', order: { sortOrder: 'asc' } },
  'child-plan-templates': { model: 'childPlanTemplate', id: 'id', order: { sortOrder: 'asc' } },
  'reward-ideas': { model: 'rewardIdea', id: 'id', order: { sortOrder: 'asc' } },
  'pilgrimage-rites': { model: 'pilgrimageRite', id: 'id', order: { sortOrder: 'asc' } },
  duas: { model: 'dua', id: 'id', order: { sortOrder: 'asc' } },
  ayahs: { model: 'quranAyah', id: 'id', order: { surah: 'asc' } },
  'reading-plans': { model: 'readingPlan', id: 'id', order: { sortOrder: 'asc' } },
  festivals: { model: 'festival', id: 'id', order: { date: 'asc' } },
  gym: { model: 'gymExercise', id: 'slug', order: { muscleGroup: 'asc' } },
  articles: { model: 'selfCareArticle', id: 'id', order: { sortOrder: 'asc' } },
  quotes: { model: 'quote', id: 'id', order: { id: 'asc' } },
  personas: { model: 'personaTemplate', id: 'code', order: { sortOrder: 'asc' } },
  areas: { model: 'area', id: 'code', order: { sortOrder: 'asc' }, editors: EDIT },
  'circle-templates': { model: 'circleTemplate', id: 'id', order: { sortOrder: 'asc' } },
  'routine-templates': { model: 'routineTemplate', id: 'id', order: { sortOrder: 'asc' } },
  'list-templates': { model: 'listTemplate', id: 'id', order: { sortOrder: 'asc' } },
  'bazar-staples': { model: 'bazarStaple', id: 'id', order: { sortOrder: 'asc' } },
  milestones: { model: 'milestoneRule', id: 'code', order: { sortOrder: 'asc' } },
  'share-templates': { model: 'shareCardTemplate', id: 'id', order: { type: 'asc' } },
  hadith: { model: 'hadith', id: 'id', order: { sortOrder: 'asc' } },
  // Phase 3 M37: progression journey content
  'progression-chains': { model: 'progressionChain', id: 'id', order: { sortOrder: 'asc' } },
  'chain-steps': { model: 'chainStep', id: 'id', order: { order: 'asc' } },
  'goal-ceilings': { model: 'goalCeiling', id: 'id', order: { sortOrder: 'asc' } },
  'habit-tracks': { model: 'progressionTrack', id: 'id', order: { sortOrder: 'asc' } },
  // M54: health companion content (M48, M49)
  'care-guides': { model: 'careGuide', id: 'id', order: { order: 'asc' } },
  'generic-info': { model: 'genericInfo', id: 'key', order: { name: 'asc' } },
  // M52: stories and wisdom; faith rows need a reference and record who published them
  'faith-stories': { model: 'faithStory', id: 'id', order: { sortOrder: 'asc' } },
  'wisdom-cards': { model: 'wisdomCard', id: 'id', order: { sortOrder: 'asc' } },
  'pregnancy-weeks': { model: 'pregnancyWeek', id: 'week', num: true, order: { week: 'asc' } },
  'pregnancy-content': { model: 'pregnancyContent', id: 'id', order: { order: 'asc' } },
};
const maskPhone = (p: string | null) => (p ? p.replace(/^(.{6}).*(.{3})$/, '$1•• ••• $2') : null);

@FeatureExempt('admin or system')
@Roles(...ADMIN_ROLES)
@Controller('admin')
export class AdminController {
  constructor(private db: Db, private days: DayService, private billing: Billing) {}

  private audit(actorId: string, action: string, entity: string, entityId: string, before: unknown, after: unknown) {
    return this.db.auditLog.create({ data: { actorId, action, entity, entityId, before: (before ?? undefined) as any, after: (after ?? undefined) as any } });
  }

  @Get('overview') async overview() {
    const today = todayStr();
    const weekAgo = new Date(Date.now() - 7 * 86_400_000);
    const [users, premium, fresh, summaries, flags, recent] = await Promise.all([
      this.db.user.count(), this.db.user.count({ where: { plan: 'PREMIUM' } }), this.db.user.count({ where: { createdAt: { gte: weekAgo } } }),
      this.db.daySummary.findMany({ where: { date: { gte: toDate(addDays(today, -6)), lte: toDate(today) } } }),
      this.db.featureFlag.count({ where: { enabled: true } }),
      this.db.user.findMany({ orderBy: { createdAt: 'desc' }, take: 6, select: { id: true, name: true, plan: true, createdAt: true } }),
    ]);
    const perDay = Array.from({ length: 7 }, (_, i) => {
      const d = addDays(today, i - 6); const rows = summaries.filter((s) => dstr(s.date) === d && s.done > 0);
      return { date: d, activeUsers: rows.length, avgScore: rows.length ? Math.round(rows.reduce((s, r) => s + r.score, 0) / rows.length) : 0 };
    });
    return { users, premium, newThisWeek: fresh, activeToday: perDay[6].activeUsers, avgScoreToday: perDay[6].avgScore, flagsOn: flags, perDay, recent };
  }

  /** Phase 2 numbers: social, guided sessions, sharing and the review queue. */
  @Get('overview2') async overview2() {
    const today = toDate(todayStr());
    const [circles, members, friends, sessions, sessionsToday, cards, opens, referrals, qualified, drafts, ads] = await Promise.all([
      this.db.circle.count({ where: { status: 'ACTIVE' } }), this.db.circleMember.count({ where: { status: 'ACTIVE' } }), this.db.friendship.count({ where: { status: 'ACCEPTED' } }),
      this.db.activitySession.count({ where: { endedAt: { not: null } } }), this.db.activitySession.count({ where: { date: today, endedAt: { not: null } } }),
      this.db.shareCard.count(), this.db.shareEvent.count({ where: { event: 'OPEN' } }), this.db.referral.count(), this.db.referral.count({ where: { qualifiedAt: { not: null } } }),
      this.db.conditionRule.count({ where: { status: { not: 'PUBLISHED' } } }), this.db.adImpression.count({ where: { date: today } }),
    ]);
    const top = await this.db.activitySession.groupBy({ by: ['routineId'], _count: { _all: true }, orderBy: { _count: { routineId: 'desc' } }, take: 5 });
    const names = new Map((await this.db.guidedRoutine.findMany({ where: { id: { in: top.map((t) => t.routineId) } }, select: { id: true, title: true } })).map((r) => [r.id, r.title]));
    return { circles, members, friendships: friends / 2, sessions, sessionsToday, shareCards: cards, linkOpens: opens, referrals, referralsQualified: qualified, reviewQueue: drafts, adsToday: ads, topRoutines: top.map((t) => ({ title: names.get(t.routineId), count: t._count._all })) };
  }

  @Get('users') async users(@Query() q: Record<string, string>) {
    const page = Math.max(1, Number(q.page ?? 1));
    const where: any = {};
    if (q.q) where.OR = [{ name: { contains: q.q, mode: 'insensitive' } }, { email: { contains: q.q, mode: 'insensitive' } }];
    if (q.filter === 'premium') where.plan = 'PREMIUM';
    if (q.filter === 'new') where.createdAt = { gte: new Date(Date.now() - 7 * 86_400_000) };
    if (q.filter === 'inactive') where.lastActiveAt = { lt: new Date(Date.now() - 30 * 86_400_000) };
    const [total, rows] = await Promise.all([
      this.db.user.count({ where }),
      this.db.user.findMany({ where, orderBy: { lastActiveAt: 'desc' }, skip: (page - 1) * 20, take: 20, select: { id: true, name: true, email: true, phone: true, plan: true, role: true, status: true, lastActiveAt: true, createdAt: true } }),
    ]);
    const today = todayStr();
    const scores = await this.db.daySummary.findMany({ where: { userId: { in: rows.map((r) => r.id) }, date: toDate(today) } });
    const by = new Map(scores.map((s) => [s.userId, s.score]));
    return { total, page, pages: Math.ceil(total / 20), rows: rows.map((r) => ({ ...r, phone: maskPhone(r.phone), todayScore: by.get(r.id) ?? 0 })) };
  }

  /** Admins see account and usage facts only. Notes, mood entries and money records are never returned here. */
  @Get('users/:id') async user(@Param('id') id: string) {
    const u = await this.db.user.findUnique({ where: { id }, include: { profile: true, sessions: { where: { revokedAt: null }, orderBy: { lastSeenAt: 'desc' } } } });
    if (!u) throw new NotFoundException('User not found');
    const today = todayStr(u.profile?.timezone);
    const [stats, todaySum, programs, ai, audit] = await Promise.all([
      this.days.stats(id, today), this.db.daySummary.findUnique({ where: { userId_date: { userId: id, date: toDate(today) } } }),
      this.db.programEnrollment.count({ where: { userId: id, status: 'ACTIVE' } }),
      this.db.aiMessage.count({ where: { userId: id, role: 'user', createdAt: { gte: new Date(`${today}T00:00:00+06:00`) } } }),
      this.db.auditLog.findMany({ where: { entity: 'user', entityId: id }, orderBy: { createdAt: 'desc' }, take: 10 }),
    ]);
    const { passwordHash: _p, sessions, ...rest } = u;
    return {
      ...rest, phone: maskPhone(u.phone), todayScore: todaySum?.score ?? 0, ...stats, programsRunning: programs, aiMessagesToday: ai, audit,
      sessions: sessions.map((s) => ({ id: s.id, deviceName: s.deviceName, platform: s.platform, city: s.city, lastSeenAt: s.lastSeenAt, push: !!s.pushToken })),
    };
  }

  @Patch('users/:id') async patchUser(@Me() me: AuthUser, @Param('id') id: string, @Body() b: Record<string, any>) {
    if (!EDIT.includes(me.role)) throw new ForbiddenException('Admins only');
    const before = await this.db.user.findUnique({ where: { id }, select: { role: true, plan: true, premiumUntil: true, status: true } });
    if (!before) throw new NotFoundException('User not found');
    const d = pick(b, ['plan', 'premiumUntil', 'status', 'role']);
    if (d.role !== undefined && me.role !== 'SUPER_ADMIN') throw new ForbiddenException('Only the owner can change roles');
    if (typeof d.premiumUntil === 'string') d.premiumUntil = new Date(d.premiumUntil);
    // Plan changes go through the Manual provider (M33) so the entitlement service stays the one source of truth.
    const plan = d.plan; delete d.plan;
    if (plan === 'PREMIUM' && !(await this.db.subscription.findFirst({ where: { userId: id, provider: 'MANUAL', status: 'ACTIVE' } }))) {
      await this.db.subscription.create({ data: { userId: id, planCode: 'PREMIUM_MONTHLY', provider: 'MANUAL', status: 'ACTIVE', endsAt: null, meta: { by: me.id, via: 'user page' } } });
    }
    if (plan === 'FREE') await this.db.subscription.updateMany({ where: { userId: id, provider: { in: ['MANUAL', 'TRIAL', 'PROMO'] }, status: { in: ['ACTIVE', 'TRIAL'] } }, data: { status: 'REVOKED', endsAt: new Date() } });
    if (Object.keys(d).length) await this.db.user.update({ where: { id }, data: d });
    await this.billing.refresh(id);
    const after = await this.db.user.findUnique({ where: { id }, select: { role: true, plan: true, premiumUntil: true, status: true } });
    await this.audit(me.id, 'update', 'user', id, before, after);
    return after;
  }
  @Delete('users/:id/sessions/:sid') async signOut(@Me() me: AuthUser, @Param('id') id: string, @Param('sid') sid: string) {
    await this.db.session.updateMany({ where: { userId: id, ...(sid === 'all' ? {} : { id: sid }) }, data: { revokedAt: new Date() } });
    await this.audit(me.id, 'sign-out', 'user', id, null, { session: sid });
    return { ok: true };
  }

  @Get('audit') audit_(@Query('entity') entity?: string) {
    return this.db.auditLog.findMany({ where: entity ? { entity } : {}, orderBy: { createdAt: 'desc' }, take: 100 });
  }

  @Get('system') async system() {
    const t = Date.now();
    await this.db.$queryRaw`SELECT 1`;
    const dbMs = Date.now() - t;
    const size = await this.db.$queryRaw<{ size: string }[]>`SELECT pg_size_pretty(pg_database_size(current_database())) AS size`;
    return { api: { status: 'HEALTHY', uptimeSeconds: Math.round(process.uptime()), node: process.version }, database: { status: 'HEALTHY', ms: dbMs, size: size[0]?.size }, ai: { provider: process.env.AI_PROVIDER ?? 'built-in' } };
  }

  // ---- Content ----------------------------------------------------------------------------------------------------

  private content(name: string) {
    const c = CONTENT[name];
    if (!c) throw new NotFoundException('Unknown content type');
    return { c, m: (this.db as any)[c.model] };
  }
  private canEdit(me: AuthUser, c: Content) {
    if (c.editors && !c.editors.includes(me.role)) throw new ForbiddenException('Admins only');
  }
  /** Faith texts must name their source; publishing records who approved the text. */
  private checkFaith(c: Content, data: Record<string, any>, me: AuthUser, before?: Record<string, any>) {
    if (!['faithContent', 'faithStory', 'wisdomCard'].includes(c.model)) return;
    const reference = data.reference ?? before?.reference;
    if (!reference || !String(reference).trim()) throw new BadRequestException('A reference is required for faith content');
    if (data.status === 'PUBLISHED' && before?.status !== 'PUBLISHED') { data.reviewedById = me.id; if (c.model !== 'faithContent') data.reviewedAt = new Date(); }
  }

  @Get('c/:name') list(@Param('name') name: string, @Query() q: Record<string, string>) {
    const { c, m } = this.content(name);
    const where: Record<string, unknown> = {};
    for (const k of ['status', 'religionCode', 'type', 'moment', 'category', 'programId', 'kind', 'group', 'situation', 'routineId', 'tone', 'chainId', 'goal']) if (q[k]) where[k] = q[k];
    return m.findMany({ where, orderBy: c.order, take: 500 });
  }
  @Post('c/:name') async create(@Me() me: AuthUser, @Param('name') name: string, @Body() body: Record<string, any>) {
    const { c, m } = this.content(name);
    this.canEdit(me, c); this.checkFaith(c, body, me);
    const row = await m.create({ data: body });
    await this.audit(me.id, 'create', name, String(row[c.id]), null, row);
    return row;
  }
  @Patch('c/:name/:id') async update(@Me() me: AuthUser, @Param('name') name: string, @Param('id') id: string, @Body() body: Record<string, any>) {
    const { c, m } = this.content(name);
    this.canEdit(me, c);
    const before = await m.findUnique({ where: { [c.id]: c.num ? Number(id) : id } });
    if (!before) throw new NotFoundException('Not found');
    this.checkFaith(c, body, me, before);
    // Phase 4 P0: a routine or program cannot go live while any of its steps has no how-to media (animation, video or link).
    if (body.status === 'PUBLISHED' && before.status !== 'PUBLISHED' && (name === 'routines' || name === 'programs')) {
      const missing = await missingMedia(this.db, name === 'routines' ? [before.id] : ((before.schedule ?? []) as (string | null)[]).filter(Boolean) as string[]);
      if (missing.length) throw new BadRequestException(`These steps need a demo first: ${missing.slice(0, 10).join(', ')}`);
    }
    delete body[c.id];
    const row = await m.update({ where: { [c.id]: c.num ? Number(id) : id }, data: body });
    await this.audit(me.id, 'update', name, id, before, row);
    return row;
  }
  @Delete('c/:name/:id') async remove(@Me() me: AuthUser, @Param('name') name: string, @Param('id') id: string) {
    const { c, m } = this.content(name);
    this.canEdit(me, c);
    const before = await m.findUnique({ where: { [c.id]: c.num ? Number(id) : id } });
    if (!before) throw new NotFoundException('Not found');
    await m.delete({ where: { [c.id]: c.num ? Number(id) : id } });
    await this.audit(me.id, 'delete', name, id, before, null);
    return { ok: true };
  }
}

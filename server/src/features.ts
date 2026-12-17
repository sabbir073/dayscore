/**
 * Phase 3 Part 2 — Feature Control Center.
 * One registry of switches (area > module > feature). `Features.resolve()` gives a user's effective map:
 * kill switch > state > schedule > targeting > rollout > tier > parent and dependencies. Every route carries a key
 * (`@Feature`) and the global `FeatureGuard` answers 403 FEATURE_OFF when it is off for that user.
 */
import {
  BadRequestException, Body, CanActivate, Controller, ExecutionContext, ForbiddenException, Get, HttpException, Injectable,
  NotFoundException, Param, Post, Query, SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { createHash } from 'node:crypto';
import { AuthUser, Me, Public, Roles } from './common';
import { Db } from './db';
import { GATED, integrationReady } from './integrations-def';
import { Audience, DEFAULT_RULES, eligible, Who, whoOf } from './eligibility';

export type Eff = 'ON' | 'OFF' | 'SOON' | 'RO' | 'LOCKED';
export const Feature = (...keys: string[]) => SetMetadata('feature', keys);
/** Routes that are not part of the user product (admin, health check). Listed by the feature check so none slips by. */
export const FeatureExempt = (why: string) => SetMetadata('featureExempt', why);

export type FlagRow = {
  key: string; parentKey: string | null; level: string | null; state: string; tier: string; rolloutPercent: number; targeting: any; schedule: any;
  offBehavior: string; isCore: boolean; killSwitch: boolean; dependsOn: string[]; testers: string[]; legacyKey: string | null; enabled: boolean;
  nameEn: string | null; nameBn: string | null; description: string; phase: number; requiresTwoPersonApproval: boolean; updatedAt: Date; updatedBy: string | null; reason: string | null;
};
export type UserCtx = {
  id: string | null; email?: string | null; role?: string; plan?: string; persona?: string | null; religion?: string | null; country?: string | null;
  locale?: string | null; ageBand?: string | null; platform?: string | null; appVersion?: string | null; family?: boolean; b2b?: boolean;
  /** Part K.4: who the person is, for the eligibility rules; optIn = modules they turned on by hand. */
  who?: Who | null; optIn?: Record<string, boolean>;
};
const STAFF = ['MODERATOR', 'ADMIN', 'SUPER_ADMIN', 'PRODUCT_ADMIN', 'FINANCE_ADMIN', 'REVIEWER_MEDICAL', 'REVIEWER_FAITH'];
const verNum = (v?: string | null) => (v ?? '0').split(/[.+]/).slice(0, 3).reduce((s, p, i) => s + (Number(p) || 0) * [1e6, 1e3, 1][i], 0);
export const bucket = (uid: string, key: string) => createHash('sha1').update(`${uid}:${key}`).digest().readUInt16BE(0) % 100;

/** Pure resolution, shared by the guard, the app map, preview-as-user and tests. */
export type ExpRow = { id: string; featureKey: string; splitPercent: number };
/** Which arm of a running experiment a user is in: B gets the feature, A (control) does not. Stable per user and experiment. */
export const armOf = (uid: string, e: { id: string; splitPercent: number }): 'A' | 'B' => (bucket(uid, `exp:${e.id}`) < e.splitPercent ? 'B' : 'A');
/** Health, faith and Quran keys never run as experiments (their meaning must not vary between users). */
export const NO_EXPERIMENT = /^(health|faith|quran|kids|family\.children)\b/;

export function resolveAll(rows: Map<string, FlagRow>, u: UserCtx, now = new Date(), festivals: Map<string, { date: Date; endDate: Date | null }> = new Map(), notReady: Set<string> = new Set(), experiments: Map<string, ExpRow> = new Map(), rules: Record<string, Audience> = DEFAULT_RULES): Record<string, Eff> {
  const out: Record<string, Eff> = {};
  const off = (r: FlagRow): Eff => (r.offBehavior === 'SHOW_COMING_SOON' ? 'SOON' : r.offBehavior === 'READ_ONLY' ? 'RO' : 'OFF');
  const own = (r: FlagRow): Eff => {
    if (r.killSwitch) return 'OFF';
    if (notReady.has(r.key)) return off(r);
    const staff = STAFF.includes(u.role ?? '');
    if (r.state === 'OFF') return off(r);
    // K.4: a module that does not fit the person is simply not there for them (never "coming soon").
    if (!eligible(r.key, u.who, rules, u.optIn)) return 'OFF';
    if (r.state === 'INTERNAL' && !staff) return off(r);
    if (r.state === 'BETA' && !staff && !(u.id && r.testers.includes(u.id)) && !(u.email && r.testers.includes(u.email))) return off(r);
    const s = r.schedule;
    if (s && (s.from || s.to || s.festival)) {
      let from = s.from ? new Date(s.from) : null; let to = s.to ? new Date(s.to) : null;
      const f = s.festival ? festivals.get(s.festival) : null;
      if (f) { from = f.date; to = f.endDate ?? new Date(f.date.getTime() + (Number(s.days) || 30) * 86_400_000); }
      const inside = (!from || now >= from) && (!to || now <= new Date(to.getTime() + 86_399_999));
      if ((s.mode ?? 'ON_DURING') === 'ON_DURING' ? !inside : inside) return off(r);
    }
    const t = r.targeting ?? {};
    const miss = (list: unknown, v: string | null | undefined) => Array.isArray(list) && list.length > 0 && !list.includes(v ?? '');
    if (miss(t.platforms, u.platform) || miss(t.countries, u.country) || miss(t.personas, u.persona) || miss(t.religions, u.religion) || miss(t.ageBands, u.ageBand) || miss(t.languages, u.locale)) return off(r);
    if (t.minAppVersion && u.platform !== 'web' && verNum(u.appVersion) < verNum(t.minAppVersion)) return off(r);
    if (r.rolloutPercent < 100 && !staff && (!u.id || bucket(u.id, r.key) >= r.rolloutPercent)) return off(r);
    const x = experiments.get(r.key);
    if (x && !staff && (!u.id || armOf(u.id, x) === 'A')) return off(r);
    if (r.tier === 'PREMIUM_ONLY' && u.plan !== 'PREMIUM' && !u.family && !u.b2b) return 'LOCKED';
    if (r.tier === 'FAMILY_PLAN' && !u.family) return 'LOCKED';
    if (r.tier === 'B2B_ONLY' && !u.b2b) return 'LOCKED';
    return 'ON';
  };
  const visit = (key: string, depth = 0): Eff => {
    if (out[key]) return out[key];
    const r = rows.get(key);
    if (!r || depth > 12) return 'ON';
    out[key] = 'OFF'; // cycle guard
    let e = own(r);
    if (e === 'ON' || e === 'LOCKED') {
      if (r.parentKey) { const p = visit(r.parentKey, depth + 1); if (p !== 'ON' && p !== 'LOCKED') e = r.killSwitch ? 'OFF' : p === 'RO' ? 'RO' : off(r); else if (p === 'LOCKED') e = 'LOCKED'; }
      for (const d of r.dependsOn) { const de = visit(d, depth + 1); if (de === 'OFF' || de === 'SOON') { e = off(r); break; } }
    }
    out[key] = e;
    return e;
  };
  for (const k of rows.keys()) visit(k);
  return out;
}

@Injectable()
export class Features {
  private cache: { at: number; rows: Map<string, FlagRow>; festivals: Map<string, { date: Date; endDate: Date | null }>; notReady: Set<string>; experiments: Map<string, ExpRow>; rules: Record<string, Audience> } | null = null;
  private users = new Map<string, { at: number; ctx: UserCtx }>();
  version = Date.now();
  constructor(private db: Db) {}

  async rows() {
    if (this.cache && Date.now() - this.cache.at < 60_000) return this.cache;
    const [all, fest, ints, exps, er] = await Promise.all([
      this.db.featureFlag.findMany({ where: { level: { not: null } } }), this.db.festival.findMany({ select: { id: true, date: true, endDate: true } }), this.db.integration.findMany(),
      this.db.experiment.findMany({ where: { status: 'RUNNING' }, select: { id: true, featureKey: true, splitPercent: true } }).catch(() => []),
      this.db.appConfig.findUnique({ where: { key: 'eligibility.rules' } }).catch(() => null),
    ]);
    const notReady = new Set(Object.entries(GATED).filter(([, id]) => !integrationReady(id, ints.find((i) => i.id === id))).map(([k]) => k));
    this.cache = { at: Date.now(), rows: new Map(all.map((r) => [r.key, r as unknown as FlagRow])), festivals: new Map(fest.map((f) => [f.id, f])), notReady, experiments: new Map(exps.map((e) => [e.featureKey, e])), rules: { ...DEFAULT_RULES, ...((er?.value ?? {}) as Record<string, Audience>) } };
    return this.cache;
  }
  /** Flag changes call this; the next request (and the app's next poll) sees the new map. */
  invalidate() { this.cache = null; this.users.clear(); this.version = Date.now(); }
  /** K.4: a person's sex, life stage or children changed; their map is worked out again on the next call. */
  forget(uid: string) { this.users.delete(uid); }

  async userCtx(uid: string | null, hdr: { platform?: string; appVersion?: string } = {}): Promise<UserCtx> {
    if (!uid) return { id: null, platform: hdr.platform ?? null, appVersion: hdr.appVersion ?? null };
    const hit = this.users.get(uid);
    if (hit && Date.now() - hit.at < 60_000) return { ...hit.ctx, platform: hdr.platform ?? null, appVersion: hdr.appVersion ?? null };
    const u = await this.db.user.findUnique({ where: { id: uid }, select: { email: true, role: true, plan: true, personaCode: true, country: true, locale: true, profile: { select: { religionCode: true } } } });
    const hp = await this.db.healthProfile.findUnique({ where: { userId: uid }, select: { ageBand: true } }).catch(() => null);
    const extra = await this.entitlements(uid);
    const who = await whoOf(this.db, uid);
    const optIn = ((await this.db.profile.findUnique({ where: { userId: uid }, select: { settings: true } }).catch(() => null))?.settings as any)?.optIn ?? {};
    const ctx: UserCtx = { id: uid, email: u?.email, role: u?.role, plan: u?.plan, persona: u?.personaCode, country: u?.country, locale: u?.locale, religion: u?.profile?.religionCode, ageBand: hp?.ageBand ?? null, who, optIn, ...extra };
    this.users.set(uid, { at: Date.now(), ctx });
    return { ...ctx, platform: hdr.platform ?? null, appVersion: hdr.appVersion ?? null };
  }
  /** Family plan and institution seats (M31/M33 tables): a live family subscription, or an active seat in an active institution. */
  async entitlements(uid: string): Promise<{ family: boolean; b2b: boolean }> {
    const now = new Date();
    const fams = (await this.db.familyMember.findMany({ where: { userId: uid }, select: { familyId: true } }).catch(() => [])).map((f) => f.familyId);
    const family = fams.length ? !!(await this.db.subscription.findFirst({ where: { familyId: { in: fams }, status: { in: ['TRIAL', 'ACTIVE', 'GRACE', 'CANCELED'] }, OR: [{ endsAt: null }, { endsAt: { gt: now } }] } }).catch(() => null)) : false;
    const seats = await this.db.orgSeat.findMany({ where: { userId: uid, status: 'ACTIVE' }, select: { orgId: true } }).catch(() => []);
    const b2b = seats.length ? !!(await this.db.organization.findFirst({ where: { id: { in: seats.map((s) => s.orgId) }, status: 'ACTIVE', OR: [{ endsAt: null }, { endsAt: { gt: now } }] } }).catch(() => null)) : false;
    return { family, b2b };
  }

  async resolve(uid: string | null, hdr: { platform?: string; appVersion?: string } = {}) {
    const { rows, festivals, notReady, experiments, rules } = await this.rows();
    return resolveAll(rows, await this.userCtx(uid, hdr), new Date(), festivals, notReady, experiments, rules);
  }
  async isOn(uid: string | null, key: string) {
    const m = await this.resolve(uid);
    return (m[key] ?? 'ON') === 'ON';
  }
  /** Keys of `keys` that are off for the user (used to drop tasks, jobs and pushes). */
  async offSet(uid: string) {
    const m = await this.resolve(uid);
    return new Set(Object.entries(m).filter(([, v]) => v !== 'ON' && v !== 'LOCKED').map(([k]) => k));
  }
  /** Phase 1-2 flags map for older app builds: each legacy key mirrors its registry key. */
  async legacy(uid: string | null) {
    const { rows } = await this.rows();
    const m = await this.resolve(uid);
    const out: Record<string, boolean> = {};
    for (const r of rows.values()) if (r.legacyKey) out[r.legacyKey] = m[r.key] === 'ON';
    return out;
  }
}

/** User lists under /r/:name and the feature each belongs to. */
export const RES_KEY: Record<string, string> = {
  notes: 'work.notes', todos: 'work.todos', goals: 'core.today', dates: 'people.occasions', transactions: 'money.transactions', bills: 'money.bills', savings: 'money.savings',
  shopping: 'money.shopping', meals: 'food.mealPlanner', moods: 'mind.mood', study: 'work.studyBlocks', reminders: 'home.reminders', vitals: 'health.profile', recurring: 'money.recurring', workouts: 'fitness.hub',
};

/** Task category / routine type -> feature key, so off features leave the day's possible points. */
export const CATEGORY_KEY: Record<string, string> = {
  FAITH: 'area.faith', FITNESS: 'area.fitness', FOOD: 'area.food', SLEEP: 'area.health', STUDY: 'area.work', WORK: 'area.work', MIND: 'area.mind', FAMILY: 'area.people', FINANCE: 'area.money',
};

@Injectable()
export class FeatureGuard implements CanActivate {
  constructor(private reflector: Reflector, private features: Features) {}
  async canActivate(ctx: ExecutionContext) {
    const targets = [ctx.getHandler(), ctx.getClass()];
    const keys = this.reflector.getAllAndOverride<string[]>('feature', targets);
    if (!keys?.length) return true;
    const req = ctx.switchToHttp().getRequest();
    const m = await this.features.resolve(req.user?.id ?? null, { platform: req.headers['x-platform'], appVersion: req.headers['x-app-version'] });
    for (const raw of keys) {
      const k = raw === 'r:name' ? RES_KEY[req.params?.name] ?? 'core.today' : raw;
      const e = m[k] ?? 'ON';
      if (e === 'ON') continue;
      if (e === 'RO' && req.method === 'GET') continue;
      if (e === 'LOCKED') throw new HttpException({ statusCode: 403, code: 'PREMIUM_REQUIRED', feature: k, message: 'এই অংশটি প্রিমিয়ামে আছে' }, 403);
      throw new HttpException({ statusCode: 403, code: 'FEATURE_OFF', feature: k, message: 'এই অংশটি এখন বন্ধ আছে' }, 403);
    }
    return true;
  }
}

/** The app's feature map: fetched at launch, on resume and every minute while open. */
@Feature('core.settings')
@Controller('features')
export class FeaturesController {
  constructor(private features: Features) {}
  @Public() @Get() async map(@Me() me: AuthUser | undefined, @Query('platform') platform?: string, @Query('v') v?: string) {
    return { version: this.features.version, features: await this.features.resolve(me?.id ?? null, { platform, appVersion: v }), ttl: 60 };
  }
}

// ---- Admin ----------------------------------------------------------------------------------------------------------
const SUPER = ['SUPER_ADMIN'];
const PRODUCT = ['SUPER_ADMIN', 'ADMIN', 'PRODUCT_ADMIN'];
const EDITABLE = ['state', 'tier', 'rolloutPercent', 'targeting', 'schedule', 'offBehavior', 'testers', 'dependsOn', 'nameEn', 'nameBn', 'description'];
const snap = (r: any) => (r ? Object.fromEntries(['state', 'tier', 'rolloutPercent', 'targeting', 'schedule', 'offBehavior', 'killSwitch', 'testers', 'dependsOn'].map((k) => [k, r[k]])) : null);

@FeatureExempt('admin')
@Roles('MODERATOR', 'ADMIN', 'SUPER_ADMIN', 'PRODUCT_ADMIN', 'FINANCE_ADMIN', 'REVIEWER_MEDICAL', 'REVIEWER_FAITH')
@Controller('admin/features')
export class FeaturesAdminController {
  constructor(private db: Db, private features: Features) {}

  @Get() async tree() {
    const [rows, approvals, presets, users] = await Promise.all([
      this.db.featureFlag.findMany({ where: { level: { not: null } }, orderBy: { key: 'asc' } }),
      this.db.featureApproval.findMany({ where: { status: 'PENDING' }, orderBy: { createdAt: 'desc' } }),
      this.db.featurePreset.findMany({ orderBy: { id: 'asc' } }),
      this.db.user.findMany({ where: { deleteAfter: null }, select: { id: true }, orderBy: { lastActiveAt: 'desc' }, take: 1000 }).catch(() => this.db.user.findMany({ select: { id: true }, take: 1000 })),
    ]);
    // How many (recent) users currently see each key.
    const seeing: Record<string, number> = {};
    for (const u of users) { const m = await this.features.resolve(u.id); for (const [k, v] of Object.entries(m)) if (v === 'ON') seeing[k] = (seeing[k] ?? 0) + 1; }
    const dependents: Record<string, string[]> = {};
    for (const r of rows) for (const d of r.dependsOn) (dependents[d] ??= []).push(r.key);
    return { rows: rows.map((r) => ({ ...r, seeing: seeing[r.key] ?? 0, dependents: dependents[r.key] ?? [] })), approvals, presets, sampled: users.length };
  }

  /** What turning `key` off would also hide: its children and everything that depends on it. */
  @Get('impact/:key') async impact(@Param('key') key: string) { return { hides: await this.impactOf(key) }; }
  private async impactOf(key: string) {
    const rows = await this.db.featureFlag.findMany({ where: { level: { not: null } }, select: { key: true, parentKey: true, dependsOn: true } });
    const out = new Set<string>(); const q = [key];
    while (q.length) { const k = q.shift()!; for (const r of rows) if ((r.parentKey === k || r.dependsOn.includes(k)) && !out.has(r.key)) { out.add(r.key); q.push(r.key); } }
    return [...out];
  }

  @Get('audit') audit(@Query('key') key?: string) {
    return this.db.featureFlagAudit.findMany({ where: key ? { key } : {}, orderBy: { createdAt: 'desc' }, take: 200 });
  }

  /** Preview as user: the effective map of a test user (by id or email), with the reason per key. */
  @Get('preview') async preview(@Query('user') who: string, @Query('platform') platform?: string) {
    const u = await this.db.user.findFirst({ where: { OR: [{ id: who }, { email: who }] }, select: { id: true, name: true, email: true } });
    if (!u) throw new NotFoundException('No such user');
    return { user: u, features: await this.features.resolve(u.id, { platform: platform ?? 'android', appVersion: '99' }) };
  }

  @Post(':key') async change(@Me() me: AuthUser, @Param('key') key: string, @Body() b: Record<string, any>) {
    const reason = String(b.reason ?? '').trim();
    if (reason.length < 3) throw new BadRequestException('Write a reason for this change');
    const row = await this.db.featureFlag.findUnique({ where: { key } });
    if (!row?.level) throw new NotFoundException('Unknown feature key');
    const data: Record<string, any> = {};
    for (const f of EDITABLE) if (b[f] !== undefined) data[f] = b[f];
    if (data.state && !['ON', 'OFF', 'BETA', 'INTERNAL'].includes(data.state)) throw new BadRequestException('Bad state');
    if (data.tier && !['ALL', 'PREMIUM_ONLY', 'FAMILY_PLAN', 'B2B_ONLY'].includes(data.tier)) throw new BadRequestException('Bad tier');
    if (data.offBehavior && !['HIDE', 'SHOW_COMING_SOON', 'READ_ONLY'].includes(data.offBehavior)) throw new BadRequestException('Bad off behaviour');
    if (data.rolloutPercent !== undefined) data.rolloutPercent = Math.max(0, Math.min(100, Math.round(Number(data.rolloutPercent))));
    if (!PRODUCT.includes(me.role)) throw new ForbiddenException('Only product admins change features');
    // Core switches: a second super admin approves anything that is not ON for everyone.
    const weakens = data.state && data.state !== 'ON' || (data.rolloutPercent ?? 100) < 100 || data.schedule || data.targeting;
    if (row.requiresTwoPersonApproval && weakens) {
      if (!SUPER.includes(me.role)) throw new ForbiddenException('Core switches need a super admin');
      const a = await this.db.featureApproval.create({ data: { key, change: data, reason, requestedBy: me.id } });
      await this.log(key, 'REQUEST', snap(row), data, reason, me.id);
      return { pending: true, approval: a };
    }
    return this.apply(key, data, reason, me.id, 'CHANGE');
  }

  @Post('approvals/:id/:decision') async decide(@Me() me: AuthUser, @Param('id') id: string, @Param('decision') decision: string) {
    if (!SUPER.includes(me.role)) throw new ForbiddenException('Only a super admin approves core switches');
    const a = await this.db.featureApproval.findUnique({ where: { id } });
    if (!a || a.status !== 'PENDING') throw new NotFoundException('Nothing to approve');
    if (a.requestedBy === me.id) throw new ForbiddenException('A second super admin must approve this');
    await this.db.featureApproval.update({ where: { id }, data: { status: decision === 'approve' ? 'APPROVED' : 'REJECTED', decidedBy: me.id, decidedAt: new Date() } });
    if (decision !== 'approve') return { ok: true };
    return this.apply(a.key, a.change as any, a.reason, a.requestedBy, 'CHANGE', me.id);
  }

  /** Emergency kill: instant OFF for every user and platform, ignores targeting. Super admin only, logged with reason. */
  @Post(':key/kill') async kill(@Me() me: AuthUser, @Param('key') key: string, @Body() b: { reason?: string; on?: boolean }) {
    if (!SUPER.includes(me.role)) throw new ForbiddenException('Only a super admin uses the kill switch');
    if (!b.reason || b.reason.trim().length < 3) throw new BadRequestException('Write a reason');
    console.error(`[KILL SWITCH] ${key} ${b.on === false ? 'released' : 'ENGAGED'} by ${me.id}: ${b.reason}`);
    return this.apply(key, { killSwitch: b.on !== false }, b.reason, me.id, b.on === false ? 'KILL_RELEASE' : 'KILL');
  }

  /** Roll back to the state saved in an audit row (its "before"). */
  @Post(':key/rollback/:auditId') async rollback(@Me() me: AuthUser, @Param('key') key: string, @Param('auditId') auditId: string, @Body() b: { reason?: string }) {
    if (!PRODUCT.includes(me.role)) throw new ForbiddenException('Only product admins change features');
    const a = await this.db.featureFlagAudit.findUnique({ where: { id: auditId } });
    if (!a || a.key !== key || !a.before) throw new NotFoundException('Nothing to roll back to');
    const row = await this.db.featureFlag.findUnique({ where: { key } });
    const target = a.before as Record<string, any>;
    if (row?.requiresTwoPersonApproval && target.state && target.state !== 'ON') throw new ForbiddenException('Use the approval flow for core switches');
    return this.apply(key, target, b.reason ?? `Rollback to ${a.createdAt.toISOString()}`, me.id, 'ROLLBACK');
  }

  @Post('presets/:id/apply') async preset(@Me() me: AuthUser, @Param('id') id: string, @Body() b: { reason?: string }) {
    if (!SUPER.includes(me.role)) throw new ForbiddenException('Only a super admin applies presets');
    const p = await this.db.featurePreset.findUnique({ where: { id } });
    if (!p) throw new NotFoundException('No such preset');
    const states = p.states as Record<string, string>;
    const rows = await this.db.featureFlag.findMany({ where: { key: { in: Object.keys(states) } } });
    const before = Object.fromEntries(rows.map((r) => [r.key, r.state]));
    for (const r of rows) if (!r.isCore && r.state !== states[r.key]) await this.apply(r.key, { state: states[r.key] }, b.reason ?? `Preset ${id}`, me.id, 'PRESET', undefined, false);
    // A reversible preset: the "undo" preset holds the states before it was applied.
    await this.db.featurePreset.upsert({ where: { id: `undo-${id}` }, create: { id: `undo-${id}`, name: { en: `Undo ${id}`, bn: `${id} ফেরত` }, states: before }, update: { states: before } });
    this.features.invalidate();
    return { ok: true, changed: rows.filter((r) => r.state !== states[r.key]).length };
  }

  private async apply(key: string, data: Record<string, any>, reason: string, actor: string, action: string, approvedBy?: string, inval = true) {
    const before = await this.db.featureFlag.findUnique({ where: { key } });
    if (!before) throw new NotFoundException('Unknown feature key');
    const after = await this.db.featureFlag.update({ where: { key }, data: { ...data, enabled: (data.state ?? before.state) !== 'OFF' && !(data.killSwitch ?? before.killSwitch), updatedBy: actor, reason } });
    await this.log(key, action, snap(before), snap(after), reason, actor, approvedBy);
    if (inval) this.features.invalidate();
    return { ok: true, row: after, hides: data.state === 'OFF' || data.killSwitch ? await this.impactOf(key) : [] };
  }
  private log(key: string, action: string, before: any, after: any, reason: string, actorId: string, approvedBy?: string) {
    return this.db.featureFlagAudit.create({ data: { key, action, before: before ?? undefined, after: after ?? undefined, reason, actorId, approvedBy } });
  }
}

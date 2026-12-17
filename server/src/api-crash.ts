/**
 * Crash reporting (owner 2026-12-16): errors that only happen on phones reach us. The app sends each uncaught error
 * (Flutter framework, platform and async errors) with its stack, app version, phone, screen and the last few steps.
 * Reports are grouped by error type + message shape + first app frame, so one bug is one row in Admin → Crash reports.
 */
import { BadRequestException, Body, Controller, Get, NotFoundException, Param, Patch, Post, Query } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { ADMIN_ROLES, AuthUser, Me, Public, Roles } from './common';
import { Db } from './db';
import { FeatureExempt } from './features';

const cut = (v: unknown, n: number) => String(v ?? '').slice(0, n);

/** Message with numbers, ids and quoted values blanked, so the same bug with other data lands in one group. */
export function messageShape(m: string): string {
  return m
    .replace(/'[^']{0,200}'|"[^"]{0,200}"/g, '"…"')
    .replace(/\b[0-9a-f]{8,}\b/gi, '#')
    .replace(/\d+(\.\d+)?/g, '#')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 300);
}

/** First stack line from our own code (package:dayscore / lib/), else the first line. */
export function topFrame(stack: string): string {
  const lines = stack.split('\n').map((l) => l.trim()).filter(Boolean);
  const own = lines.find((l) => /package:dayscore\/|\blib\/|app\.dayscore/.test(l)) ?? lines[0] ?? '';
  // Drop frame numbers and column positions that change between builds.
  return own.replace(/^#\d+\s+/, '').replace(/:\d+(:\d+)?\)?$/, '').slice(0, 300);
}

export function fingerprint(kind: string, message: string, stack: string): string {
  const typeName = /^([A-Za-z_][\w.<>]*?)(:|\s|$)/.exec(message)?.[1] ?? '';
  return createHash('sha1').update(`${kind}|${typeName}|${messageShape(message)}|${topFrame(stack)}`).digest('hex').slice(0, 24);
}

/** Version compare for "fixed, then came back in a newer version". */
export function newer(a: string, b: string): boolean {
  const p = (v: string) => v.split(/[.+]/).map((x) => parseInt(x, 10) || 0);
  const x = p(a), y = p(b);
  for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0);
  return false;
}

@FeatureExempt('crash reports must always reach us')
@Controller('crash')
export class CrashController {
  constructor(private readonly db: Db) {}

  /** One report from the app. Works signed in or not; never fails loudly (the app is already in trouble). */
  @Public() @Post() async report(@Body() b: Record<string, any>, @Me() me?: AuthUser) {
    const message = cut(b?.message, 2000);
    const stack = cut(b?.stack, 16000);
    if (!message) throw new BadRequestException('message is required');
    const kind = ['FLUTTER', 'PLATFORM', 'ZONE', 'ISOLATE', 'NATIVE'].includes(b?.kind) ? b.kind : 'FLUTTER';
    const version = cut(b?.appVersion, 30) || '?';
    const fp = fingerprint(kind, message, stack);
    const now = new Date();
    let g = await this.db.crashGroup.findUnique({ where: { fingerprint: fp } });
    // Same bug flooding from one phone: keep counting, but store at most 50 full reports a day per group.
    if (g) {
      const reopen = g.status === 'FIXED' && newer(version, g.lastVersion);
      g = await this.db.crashGroup.update({ where: { id: g.id }, data: { count: { increment: 1 }, lastSeen: now, lastVersion: newer(version, g.lastVersion) ? version : g.lastVersion, fatal: g.fatal || !!b?.fatal, ...(reopen ? { status: 'OPEN' } : {}) } });
      const today = await this.db.crashEvent.count({ where: { groupId: g.id, createdAt: { gte: new Date(now.getTime() - 86_400_000) } } });
      if (today >= 50) return { ok: true, id: g.id };
    } else {
      g = await this.db.crashGroup.create({ data: { fingerprint: fp, kind, message: cut(message, 500), topFrame: topFrame(stack), fatal: !!b?.fatal, count: 1, firstVersion: version, lastVersion: version } });
    }
    const uid = me?.id ?? null;
    if (uid && !(await this.db.crashEvent.findFirst({ where: { groupId: g.id, userId: uid }, select: { id: true } }))) {
      await this.db.crashGroup.update({ where: { id: g.id }, data: { users: { increment: 1 } } });
    }
    const crumbs = Array.isArray(b?.breadcrumbs) ? b.breadcrumbs.slice(-30).map((c: unknown) => cut(typeof c === 'string' ? c : JSON.stringify(c), 200)) : [];
    const extra = b?.extra && typeof b.extra === 'object' && !Array.isArray(b.extra) && JSON.stringify(b.extra).length <= 4000 ? b.extra : {};
    await this.db.crashEvent.create({ data: {
      groupId: g.id, userId: uid, appVersion: version, build: cut(b?.build, 20), platform: cut(b?.platform, 20) || '?', osVersion: cut(b?.osVersion, 80),
      device: cut(b?.device, 120), locale: cut(b?.locale, 10), route: cut(b?.route, 200), message, stack, breadcrumbs: crumbs, extra,
    } }).catch(() => undefined);
    return { ok: true, id: g.id };
  }
}

@FeatureExempt('admin or system')
@Roles(...ADMIN_ROLES)
@Controller('admin/crashes')
export class AdminCrashController {
  constructor(private readonly db: Db) {}

  @Get() async list(@Query('status') status?: string, @Query('q') q?: string, @Query('version') version?: string) {
    const where: any = {};
    if (status && status !== 'ALL') where.status = status;
    if (q) where.OR = [{ message: { contains: q, mode: 'insensitive' } }, { topFrame: { contains: q, mode: 'insensitive' } }];
    if (version) where.events = { some: { appVersion: version } };
    const since = new Date(Date.now() - 86_400_000);
    const [groups, totals, last24, versions] = await Promise.all([
      this.db.crashGroup.findMany({ where, orderBy: { lastSeen: 'desc' }, take: 200 }),
      this.db.crashGroup.groupBy({ by: ['status'], _count: true, _sum: { count: true } }),
      this.db.crashEvent.count({ where: { createdAt: { gte: since } } }),
      this.db.crashEvent.groupBy({ by: ['appVersion'], _count: true, orderBy: { appVersion: 'desc' }, take: 12 }),
    ]);
    return { groups, totals, last24, versions: versions.map((v) => ({ version: v.appVersion, count: v._count })) };
  }

  @Get(':id') async one(@Param('id') id: string) {
    const g = await this.db.crashGroup.findUnique({ where: { id } });
    if (!g) throw new NotFoundException('Crash group not found');
    const events = await this.db.crashEvent.findMany({ where: { groupId: id }, orderBy: { createdAt: 'desc' }, take: 50 });
    const users = await this.db.user.findMany({ where: { id: { in: [...new Set(events.map((e) => e.userId).filter(Boolean))] as string[] } }, select: { id: true, name: true, email: true } });
    const by = (k: 'appVersion' | 'platform' | 'device' | 'osVersion') => Object.entries(events.reduce((m: Record<string, number>, e) => ((m[e[k] || '?'] = (m[e[k] || '?'] ?? 0) + 1), m), {})).sort((a, b) => b[1] - a[1]);
    return { group: g, events, users, spread: { versions: by('appVersion'), platforms: by('platform'), devices: by('device'), os: by('osVersion') } };
  }

  @Patch(':id') async set(@Param('id') id: string, @Body() b: { status?: string; note?: string }, @Me() me: AuthUser) {
    const data: any = {};
    if (b.status) { if (!['OPEN', 'FIXED', 'IGNORED'].includes(b.status)) throw new BadRequestException('status is OPEN, FIXED or IGNORED'); data.status = b.status; }
    if (b.note !== undefined) data.note = cut(b.note, 1000) || null;
    const g = await this.db.crashGroup.update({ where: { id }, data });
    await this.db.auditLog.create({ data: { actorId: me.id, action: 'crash.update', entity: 'CrashGroup', entityId: id, after: data } }).catch(() => undefined);
    return g;
  }
}

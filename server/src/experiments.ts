/**
 * Phase 3 M36 — A/B experiments on feature keys. Arm B gets the feature, arm A (control) does not; the split is
 * applied inside feature resolution (`armOf`). Results compare one goal metric per arm with its sample size and a
 * two-sided z-test. Health, faith, Quran and child keys cannot be tested (NO_EXPERIMENT).
 */
import { BadRequestException, Body, Controller, Delete, Get, NotFoundException, Param, Patch, Post } from '@nestjs/common';
import { AuthUser, Me, Roles } from './common';
import { Db } from './db';
import { armOf, Features, FeatureExempt, NO_EXPERIMENT } from './features';

export const GOALS = ['RETENTION_D7', 'RETENTION_D30', 'CONVERSION', 'TASK_COMPLETION'] as const;
type Goal = (typeof GOALS)[number];
export type ArmStat = { arm: 'A' | 'B'; n: number; value: number; hits?: number; sd?: number; waiting?: number };
const DAY = 86_400_000;

/** Normal CDF (Abramowitz-Stegun 7.1.26), enough for a p-value shown to two decimals. */
const phi = (z: number) => {
  const t = 1 / (1 + 0.3275911 * Math.abs(z) / Math.SQRT2);
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-(z * z) / 2);
  return z >= 0 ? (1 + y) / 2 : (1 - y) / 2;
};

/** Pure: per-arm results for one goal. `users` are the eligible people (no staff) with what the metric needs. */
export function experimentResults(
  goal: Goal, split: { id: string; splitPercent: number }, start: Date, now: Date,
  users: { id: string; createdAt: Date; lastActiveAt: Date; activeDays: Date[]; converted: boolean; done: number; total: number }[],
) {
  const arms: Record<'A' | 'B', { n: number; hits: number; vals: number[]; waiting: number }> = { A: { n: 0, hits: 0, vals: [], waiting: 0 }, B: { n: 0, hits: 0, vals: [], waiting: 0 } };
  for (const u of users) {
    const a = arms[armOf(u.id, split)];
    if (goal === 'RETENTION_D7' || goal === 'RETENTION_D30') {
      const days = goal === 'RETENTION_D7' ? 7 : 30;
      if (u.createdAt < start) continue; // cohort: people who joined during the test
      if (u.createdAt.getTime() + days * DAY > now.getTime()) { a.waiting++; continue; }
      a.n++;
      if (u.activeDays.some((d) => d.getTime() >= u.createdAt.getTime() + days * DAY - DAY / 2)) a.hits++;
    } else if (goal === 'CONVERSION') {
      if (u.lastActiveAt < start) continue;
      a.n++; if (u.converted) a.hits++;
    } else {
      if (u.lastActiveAt < start || u.total === 0) continue;
      a.n++; a.vals.push(u.done / u.total);
    }
  }
  const proportion = goal !== 'TASK_COMPLETION';
  const stat = (k: 'A' | 'B'): ArmStat => {
    const a = arms[k];
    if (proportion) return { arm: k, n: a.n, hits: a.hits, value: a.n ? a.hits / a.n : 0, waiting: a.waiting };
    const m = a.vals.length ? a.vals.reduce((s, v) => s + v, 0) / a.vals.length : 0;
    const sd = a.vals.length > 1 ? Math.sqrt(a.vals.reduce((s, v) => s + (v - m) ** 2, 0) / (a.vals.length - 1)) : 0;
    return { arm: k, n: a.n, value: m, sd };
  };
  const A = stat('A'), B = stat('B');
  let z: number | null = null;
  if (A.n >= 2 && B.n >= 2) {
    if (proportion) {
      const p = (A.hits! + B.hits!) / (A.n + B.n);
      const se = Math.sqrt(p * (1 - p) * (1 / A.n + 1 / B.n));
      z = se > 0 ? (B.value - A.value) / se : null;
    } else {
      const se = Math.sqrt((A.sd! ** 2) / A.n + (B.sd! ** 2) / B.n);
      z = se > 0 ? (B.value - A.value) / se : null;
    }
  }
  const pValue = z == null ? null : 2 * (1 - phi(Math.abs(z)));
  const minN = 100;
  const verdict = A.n < minN || B.n < minN ? 'NEED_MORE' : pValue != null && pValue < 0.05 ? (B.value > A.value ? 'B_BETTER' : 'A_BETTER') : 'NO_DIFFERENCE';
  return { arms: [A, B], lift: A.value ? (B.value - A.value) / A.value : null, z, pValue, verdict, minPerArm: minN };
}

const ADMIN = ['SUPER_ADMIN', 'ADMIN', 'PRODUCT_ADMIN'];
const STAFF = ['MODERATOR', 'ADMIN', 'SUPER_ADMIN', 'PRODUCT_ADMIN', 'FINANCE_ADMIN', 'REVIEWER_MEDICAL', 'REVIEWER_FAITH'];

@FeatureExempt('admin')
@Roles(...ADMIN)
@Controller('admin/experiments')
export class ExperimentsAdminController {
  constructor(private db: Db, private features: Features) {}

  @Get() async list() {
    const [rows, flags] = await Promise.all([
      this.db.experiment.findMany({ orderBy: { createdAt: 'desc' } }),
      this.db.featureFlag.findMany({ where: { level: { not: null } }, select: { key: true, nameEn: true, nameBn: true, state: true }, orderBy: { key: 'asc' } }),
    ]);
    return { rows, goals: GOALS, keys: flags.filter((f) => !NO_EXPERIMENT.test(f.key) && !f.key.startsWith('core')).map((f) => ({ key: f.key, name: { en: f.nameEn, bn: f.nameBn }, state: f.state })) };
  }

  private check(b: any) {
    if (!b?.featureKey || NO_EXPERIMENT.test(b.featureKey) || String(b.featureKey).startsWith('core')) throw new BadRequestException('This key cannot run an experiment (core, health, faith, Quran and child keys are never split)');
    if (b.goal && !GOALS.includes(b.goal)) throw new BadRequestException('Unknown goal');
    if (b.splitPercent != null && (b.splitPercent < 1 || b.splitPercent > 99)) throw new BadRequestException('Split must be 1 to 99');
  }

  @Post() async create(@Me() me: AuthUser, @Body() b: { featureKey: string; name: string; hypothesis?: string; goal: string; splitPercent?: number }) {
    this.check(b);
    if (!(await this.db.featureFlag.findUnique({ where: { key: b.featureKey } }))) throw new NotFoundException('No such feature key');
    if (!b.name?.trim() || !b.goal) throw new BadRequestException('Name and goal are needed');
    return this.db.experiment.create({ data: { featureKey: b.featureKey, name: b.name.trim().slice(0, 120), hypothesis: (b.hypothesis ?? '').slice(0, 500), goal: b.goal, splitPercent: Math.round(b.splitPercent ?? 50), createdById: me.id } });
  }

  @Patch(':id') async edit(@Param('id') id: string, @Body() b: any) {
    const e = await this.db.experiment.findUnique({ where: { id } });
    if (!e) throw new NotFoundException('Not found');
    if (e.status !== 'DRAFT') throw new BadRequestException('Only a draft can be changed; stop it and start a new one');
    this.check({ ...e, ...b });
    const data: any = {};
    for (const k of ['name', 'hypothesis', 'goal', 'splitPercent', 'featureKey']) if (b[k] !== undefined) data[k] = b[k];
    return this.db.experiment.update({ where: { id }, data });
  }

  @Post(':id/start') async start(@Param('id') id: string) {
    const e = await this.db.experiment.findUnique({ where: { id } });
    if (!e || e.status !== 'DRAFT') throw new BadRequestException('Only a draft can start');
    if (await this.db.experiment.findFirst({ where: { featureKey: e.featureKey, status: 'RUNNING' } })) throw new BadRequestException('Another experiment is already running on this key');
    const r = await this.db.experiment.update({ where: { id }, data: { status: 'RUNNING', startedAt: new Date() } });
    this.features.invalidate();
    return r;
  }

  @Post(':id/stop') async stop(@Param('id') id: string, @Body() b: { winner?: string }) {
    const e = await this.db.experiment.findUnique({ where: { id } });
    if (!e || e.status !== 'RUNNING') throw new BadRequestException('Not running');
    const r = await this.db.experiment.update({ where: { id }, data: { status: 'STOPPED', endedAt: new Date(), winner: b?.winner === 'A' || b?.winner === 'B' ? b.winner : null } });
    this.features.invalidate();
    return r;
  }

  @Delete(':id') async remove(@Param('id') id: string) {
    const e = await this.db.experiment.findUnique({ where: { id } });
    if (!e) throw new NotFoundException('Not found');
    if (e.status === 'RUNNING') throw new BadRequestException('Stop it first');
    await this.db.experiment.delete({ where: { id } });
    return { ok: true };
  }

  @Get(':id/results') async results(@Param('id') id: string) {
    const e = await this.db.experiment.findUnique({ where: { id } });
    if (!e) throw new NotFoundException('Not found');
    if (!e.startedAt) return { experiment: e, results: null };
    const start = e.startedAt; const end = e.endedAt ?? new Date();
    const users = await this.db.user.findMany({ where: { role: { notIn: STAFF as any }, deleteAfter: null, OR: [{ createdAt: { gte: start } }, { lastActiveAt: { gte: start } }] }, select: { id: true, createdAt: true, lastActiveAt: true }, take: 50_000 });
    const ids = users.map((u) => u.id);
    const goal = e.goal as Goal;
    const days = goal.startsWith('RETENTION') || goal === 'TASK_COMPLETION'
      ? await this.db.daySummary.findMany({ where: { userId: { in: ids }, date: { gte: new Date(start.getTime() - DAY) } }, select: { userId: true, date: true, done: true, total: true } })
      : [];
    const subs = goal === 'CONVERSION' ? await this.db.subscription.findMany({ where: { userId: { in: ids }, createdAt: { gte: start, lte: end }, status: { in: ['TRIAL', 'ACTIVE', 'GRACE', 'CANCELED'] } }, select: { userId: true } }) : [];
    const conv = new Set(subs.map((s) => s.userId));
    const by = new Map<string, { activeDays: Date[]; done: number; total: number }>();
    for (const d of days) {
      if (d.date > end) continue;
      const x = by.get(d.userId) ?? { activeDays: [], done: 0, total: 0 };
      if (d.done > 0) x.activeDays.push(d.date);
      if (d.date >= new Date(start.toISOString().slice(0, 10))) { x.done += d.done; x.total += d.total; }
      by.set(d.userId, x);
    }
    const rows = users.map((u) => ({ ...u, activeDays: by.get(u.id)?.activeDays ?? [], converted: conv.has(u.id), done: by.get(u.id)?.done ?? 0, total: by.get(u.id)?.total ?? 0 }));
    return { experiment: e, results: experimentResults(goal, e, start, end, rows) };
  }
}

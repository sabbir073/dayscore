/**
 * M54 (Master L.1): popups built in admin. The app asks once at launch and on resume for the set that fits the person;
 * audience, schedule and the A/B split are decided here, trigger and frequency on the phone (it also works offline).
 */
import { BadRequestException, Body, Controller, Get, Headers, NotFoundException, Param, Post, Put, Query } from '@nestjs/common';
import { ADMIN_ROLES, AuthUser, Me, Roles, Uid, addDays, dstr, toDate, todayStr } from './common';
import { Db } from './db';
import { Feature, FeatureExempt, Features } from './features';
import { BMI_CUTS, bmiOf } from './lifeplan';
import { Person, Rules, cleanStep, fitsRules, funnel, isLive, variantFor } from './popup-rules';
import { EVENTS, NEVER_ROUTES, ONLY_IF_TARGETED, PAGES, POSES } from './ui-keys';

const TYPES = ['SINGLE', 'TOUR', 'TIP'], STATUSES = ['DRAFT', 'SCHEDULED', 'LIVE', 'PAUSED', 'ENDED'];
const TRIGGERS = ['OPEN', 'DELAY', 'NTH_VISIT', 'EVENT', 'TIME'], FREQ = ['ONCE', 'DAILY', 'EVERY_N_DAYS', 'MAX_TOTAL'];
const ACTIONS = ['SHOWN', 'NEXT', 'BACK', 'BUTTON', 'CLOSED', 'SKIP', 'DONE'];
const INCLUDE = { steps: { orderBy: [{ variant: 'asc' as const }, { order: 'asc' as const }] }, audience: true, triggers: true };
const date = (v: unknown) => (v ? new Date(String(v)) : null);

@Controller('popups')
export class PopupsController {
  constructor(private db: Db, private features: Features) {}

  private async person(uid: string, hdr: { platform?: string; appVersion?: string }): Promise<Person & { email: string }> {
    const ctx = await this.features.userCtx(uid, hdr);
    const [u, hp, gym, tasks, cuts] = await Promise.all([
      this.db.user.findUniqueOrThrow({ where: { id: uid }, select: { createdAt: true, email: true } }),
      this.db.healthProfile.findUnique({ where: { userId: uid }, select: { heightCm: true, weightKg: true } }).catch(() => null),
      this.db.gymProgram.findUnique({ where: { userId: uid }, select: { place: true } }).catch(() => null),
      this.db.userTask.findMany({ where: { userId: uid }, select: { category: true, source: true }, distinct: ['category', 'source'] }),
      this.db.appConfig.findUnique({ where: { key: 'lifeplan.bmi' } }),
    ]);
    const used = new Set<string>();
    for (const t of tasks) { used.add(String(t.category).toLowerCase()); if (t.source) used.add(t.source.split(':')[0].toLowerCase()); }
    if (gym) used.add('gym');
    const c = { ...BMI_CUTS, ...((cuts?.value ?? {}) as object) }, bmi = bmiOf(hp?.heightCm ?? null, hp?.weightKg ?? null);
    return {
      id: uid, email: u.email.toLowerCase(), who: ctx.who!, plan: ctx.plan, platform: ctx.platform, appVersion: ctx.appVersion, locale: ctx.locale, ageBand: ctx.ageBand,
      daysOld: Math.floor((Date.now() - u.createdAt.getTime()) / 86_400_000), used, place: gym?.place ?? null,
      bmi: bmi == null ? null : bmi < c.under ? 'UNDER' : bmi < c.normal ? 'NORMAL' : bmi < c.over ? 'OVER' : 'OBESE',
    };
  }

  /** The popups this person may see, each with the steps of their variant, plus what the phone needs for triggers. */
  @Feature('popups') @Get() async set(@Uid() uid: string, @Headers('x-platform') platform?: string, @Headers('x-app-version') appVersion?: string) {
    const p = await this.person(uid, { platform, appVersion });
    const now = new Date(), today = todayStr();
    const all = await this.db.popup.findMany({ where: { status: { not: 'ENDED' } }, include: INCLUDE, orderBy: { priority: 'desc' } });
    const rows = all.filter((x) => {
      const r = (x.audience?.rules ?? {}) as Rules, tester = (r.testers ?? []).map((e) => String(e).toLowerCase()).includes(p.email);
      // "Send to my test device": a hand-picked tester gets the popup in any state, whatever the audience says.
      return tester ? x.status !== 'ENDED' : isLive(x, now) && fitsRules(p, r);
    });
    const ids = rows.map((r) => r.id);
    const [seen, festivals, missed] = await Promise.all([
      ids.length ? this.db.popupEvent.groupBy({ by: ['popupId'], where: { userId: uid, popupId: { in: ids }, action: 'SHOWN', step: 0 }, _count: { _all: true }, _max: { at: true } }) : [],
      this.db.festival.findMany({ where: { date: { lte: toDate(today) }, OR: [{ endDate: { gte: toDate(today) } }, { endDate: null, date: toDate(today) }] }, select: { id: true, religionCode: true } }),
      this.db.daySummary.findUnique({ where: { userId_date: { userId: uid, date: toDate(addDays(today, -1)) } }, select: { done: true, total: true } }),
    ]);
    const cfg = ((await this.db.appConfig.findUnique({ where: { key: 'popups' } }))?.value ?? {}) as { maxPerDay?: number };
    return {
      today, maxPerDay: Math.max(1, Math.min(10, Number(cfg.maxPerDay ?? 2))), never: NEVER_ROUTES, onlyIfTargeted: ONLY_IF_TARGETED,
      facts: { festival: festivals.filter((f) => !f.religionCode || f.religionCode === p.who.religion).map((f) => f.id), missed3: !!missed && missed.total - missed.done >= 3 },
      seen: Object.fromEntries(seen.map((s) => [s.popupId, { count: s._count._all, lastAt: s._max.at ? dstr(new Date(s._max.at.getTime() + 6 * 3_600_000)) : null }])),
      popups: rows.map((x) => {
        const variant = variantFor(uid, x.id, x.abTest as any);
        const steps = x.steps.filter((s) => s.variant === variant);
        return {
          id: x.id, type: x.type, pages: x.pages, priority: x.priority, frequency: x.frequency ?? { kind: 'ONCE' }, look: x.look ?? {}, variant, version: x.version, test: x.status === 'DRAFT' || x.status === 'PAUSED',
          triggers: x.triggers.length ? x.triggers.map((t) => ({ kind: t.kind, params: t.params })) : [{ kind: 'OPEN', params: {} }],
          steps: (steps.length ? steps : x.steps.filter((s) => s.variant === 'A')).map((s) => ({ kind: s.kind, uiKey: s.uiKey, content: s.content, media: s.mediaAssetId, buttons: s.buttons, style: s.style ?? {} })),
        };
      }).filter((x) => x.steps.length),
    };
  }

  /** What happened on the phone; sent in batches (also after being offline). */
  @Feature('popups') @Post('events') async events(@Uid() uid: string, @Body() b: { events?: { popupId: string; variant?: string; step?: number; action: string; meta?: string; at?: string }[] }) {
    const list = (Array.isArray(b?.events) ? b.events : []).slice(0, 100).filter((e) => e && typeof e.popupId === 'string' && ACTIONS.includes(e.action));
    if (!list.length) return { saved: 0 };
    const known = new Set((await this.db.popup.findMany({ where: { id: { in: [...new Set(list.map((e) => e.popupId))] } }, select: { id: true } })).map((x) => x.id));
    const data = list.filter((e) => known.has(e.popupId)).map((e) => {
      const at = e.at ? new Date(e.at) : new Date();
      return { userId: uid, popupId: e.popupId, variant: /^[A-C]$/.test(String(e.variant)) ? String(e.variant) : 'A', step: Math.max(0, Math.min(20, Number(e.step) || 0)), action: e.action, meta: e.meta ? String(e.meta).slice(0, 80) : null, at: isNaN(at.getTime()) || at.getTime() > Date.now() + 60_000 ? new Date() : at };
    });
    await this.db.popupEvent.createMany({ data });
    return { saved: data.length };
  }
}

@FeatureExempt('admin or system')
@Roles(...ADMIN_ROLES)
@Controller('admin/popups')
export class PopupsAdminController {
  constructor(private db: Db) {}

  private async one(id: string) {
    const p = await this.db.popup.findUnique({ where: { id }, include: INCLUDE });
    if (!p) throw new NotFoundException('Popup not found');
    return p;
  }
  private snapshot(p: any) {
    return { name: p.name, type: p.type, pages: p.pages, priority: p.priority, status: p.status, startAt: p.startAt, endAt: p.endAt, frequency: p.frequency, abTest: p.abTest, look: p.look, steps: p.steps.map(({ id: _i, popupId: _p, ...s }: any) => s), audience: p.audience?.rules ?? {}, triggers: p.triggers.map((t: any) => ({ kind: t.kind, params: t.params })) };
  }
  /** Cleans what the builder sent. A tour has 2 to 10 steps per variant; a single popup and a pointer tip have one. */
  private clean(b: Record<string, any>) {
    const type = TYPES.includes(b.type) ? b.type : 'SINGLE';
    const name = String(b.name ?? '').trim().slice(0, 120);
    if (!name) throw new BadRequestException('Give the popup a name');
    const known = new Set(PAGES.map((p) => p.route));
    const pages = [...new Set((Array.isArray(b.pages) ? b.pages : []).map(String))].filter((r) => known.has(r) || /^\/[a-z0-9/:_-]*$/i.test(r)).slice(0, 20);
    if (!pages.length) throw new BadRequestException('Pick at least one page');
    const variants = (Array.isArray(b.abTest?.variants) ? b.abTest.variants : []).slice(0, 3)
      .map((v: any, i: number) => ({ key: 'ABC'[i], percent: Math.max(0, Math.min(100, Math.round(Number(v?.percent) || 0))) }));
    const keys = variants.length >= 2 ? variants.map((v: any) => v.key) : ['A'];
    const steps: ReturnType<typeof cleanStep>[] = [];
    for (const k of keys) {
      const mine = (Array.isArray(b.steps) ? b.steps : []).filter((s: any) => (/^[A-C]$/.test(String(s?.variant)) ? s.variant : 'A') === k).map((s: any, i: number) => cleanStep({ ...s, kind: type === 'TIP' ? 'TIP' : s.kind }, i));
      const max = type === 'TOUR' ? 10 : 1, min = type === 'TOUR' ? 2 : 1;
      if (mine.length < min) throw new BadRequestException(type === 'TOUR' ? `A step popup needs at least 2 steps (version ${k})` : `Add the content (version ${k})`);
      for (const s of mine.slice(0, max)) {
        if (!s.content.title.bn && !s.content.title.en && !s.content.body.bn && !s.content.body.en) throw new BadRequestException(`Step ${s.order + 1} has no text`);
        if (s.kind === 'TIP') {
          const ok = PAGES.filter((p) => pages.includes(p.route)).some((p) => p.keys.some((x) => x.key === s.uiKey));
          if (!ok) throw new BadRequestException(`Step ${s.order + 1}: pick the element the tip points at (from one of the chosen pages)`);
        }
        steps.push(s);
      }
    }
    const f = b.frequency ?? {};
    const r = b.audience ?? {};
    const list = (v: unknown, n = 30) => (Array.isArray(v) ? v.map(String).filter(Boolean).slice(0, n) : []);
    const audience: Rules = {
      ...(r.sex === 'FEMALE' || r.sex === 'MALE' ? { sex: r.sex } : {}), ...(list(r.lifeStage).length ? { lifeStage: list(r.lifeStage) } : {}), ...(typeof r.children === 'boolean' ? { children: r.children } : {}),
      ...(list(r.religions).length ? { religions: list(r.religions) } : {}), ...(list(r.conditions).length ? { conditions: list(r.conditions) } : {}), ...(r.adultsOnly ? { adultsOnly: true } : {}),
      newDays: Number(r.newDays) > 0 ? Math.round(Number(r.newDays)) : null, plan: r.plan === 'FREE' || r.plan === 'PREMIUM' ? r.plan : null,
      minVersion: r.minVersion ? String(r.minVersion).slice(0, 20) : null, maxVersion: r.maxVersion ? String(r.maxVersion).slice(0, 20) : null,
      platforms: list(r.platforms), languages: list(r.languages), ageBands: list(r.ageBands), bmi: list(r.bmi), used: list(r.used), notUsed: list(r.notUsed),
      place: r.place === 'GYM' || r.place === 'HOME' ? r.place : null, testers: list(r.testers, 50).map((e) => e.trim().toLowerCase()),
    };
    const triggers = (Array.isArray(b.triggers) ? b.triggers : []).slice(0, 5).filter((t: any) => TRIGGERS.includes(t?.kind)).map((t: any) => ({
      kind: t.kind as string,
      params: t.kind === 'DELAY' ? { seconds: Math.max(1, Math.min(600, Math.round(Number(t.params?.seconds) || 3))) }
        : t.kind === 'NTH_VISIT' ? { n: Math.max(2, Math.min(100, Math.round(Number(t.params?.n) || 2))) }
        : t.kind === 'EVENT' ? { event: EVENTS.some((e) => e.key === t.params?.event) ? t.params.event : 'app_update' }
        : t.kind === 'TIME' ? { from: /^\d\d:\d\d$/.test(t.params?.from) ? t.params.from : '08:00', to: /^\d\d:\d\d$/.test(t.params?.to) ? t.params.to : '22:00' } : {},
    }));
    const startAt = date(b.startAt), endAt = date(b.endAt);
    if ((startAt && isNaN(startAt.getTime())) || (endAt && isNaN(endAt.getTime()))) throw new BadRequestException('The dates are not valid');
    if (startAt && endAt && endAt <= startAt) throw new BadRequestException('The end must be after the start');
    return {
      popup: {
        name, type, pages, priority: Math.max(0, Math.min(100, Math.round(Number(b.priority) || 0))), startAt, endAt,
        frequency: { kind: FREQ.includes(f.kind) ? f.kind : 'ONCE', n: Math.max(1, Math.min(365, Math.round(Number(f.n) || 1))) },
        abTest: variants.length >= 2 ? { variants, winner: keys.includes(b.abTest?.winner) ? b.abTest.winner : null } : null,
        look: { outsideCloses: b.look?.outsideCloses !== false, backCloses: true },
      },
      steps, audience, triggers,
    };
  }
  private async write(id: string, c: ReturnType<PopupsAdminController['clean']>, extra: Record<string, any> = {}) {
    await this.db.$transaction([
      this.db.popupStep.deleteMany({ where: { popupId: id } }), this.db.popupTrigger.deleteMany({ where: { popupId: id } }),
      this.db.popup.update({ where: { id }, data: { ...c.popup, abTest: (c.popup.abTest ?? null) as any, ...extra, version: { increment: 1 } } }),
      this.db.popupStep.createMany({ data: c.steps.map((s) => ({ ...s, popupId: id })) as any }),
      this.db.popupTrigger.createMany({ data: c.triggers.map((t) => ({ ...t, popupId: id })) }),
      this.db.popupAudience.upsert({ where: { popupId: id }, create: { popupId: id, rules: c.audience as any }, update: { rules: c.audience as any } }),
    ]);
    return this.get(id);
  }
  private checkStatus(status: string, p: { startAt: Date | null }) {
    if (!STATUSES.includes(status)) throw new BadRequestException('Unknown status');
    if (status === 'SCHEDULED' && !p.startAt) throw new BadRequestException('Set a start date to schedule it');
  }

  /** What the builder offers: pages and their elements, events, companion poses and the audience pick lists. */
  @Get('meta') async meta() {
    const [religions, conditions, cfg] = await Promise.all([
      this.db.religion.findMany({ orderBy: { sortOrder: 'asc' }, select: { code: true, name: true } }), this.db.appConfig.findUnique({ where: { key: 'conditions' } }), this.db.appConfig.findUnique({ where: { key: 'popups' } }),
    ]);
    return {
      pages: PAGES, events: EVENTS, poses: POSES, never: NEVER_ROUTES, onlyIfTargeted: ONLY_IF_TARGETED, religions, conditions: conditions?.value ?? [],
      ageBands: ['13-17', '18-24', '25-34', '35-44', '45-54', '55-64', '65+'], bmi: ['UNDER', 'NORMAL', 'OVER', 'OBESE'], platforms: ['android', 'ios', 'web'], languages: ['bn', 'en'],
      used: ['gym', 'med', 'faith', 'fitness', 'food', 'money', 'study', 'sleep', 'mind', 'custom'], maxPerDay: Number((cfg?.value as any)?.maxPerDay ?? 2),
    };
  }

  @Get() async list() {
    const rows = await this.db.popup.findMany({ include: { audience: true, _count: { select: { steps: true } } }, orderBy: [{ updatedAt: 'desc' }] });
    const shown = await this.db.popupEvent.groupBy({ by: ['popupId'], where: { action: 'SHOWN', step: 0 }, _count: { _all: true } });
    const by = new Map(shown.map((s) => [s.popupId, s._count._all]));
    const now = new Date();
    return rows.map((r) => ({ id: r.id, name: r.name, type: r.type, pages: r.pages, priority: r.priority, status: r.status, startAt: r.startAt, endAt: r.endAt, version: r.version, updatedAt: r.updatedAt, steps: r._count.steps, shown: by.get(r.id) ?? 0, liveNow: isLive(r, now), testers: ((r.audience?.rules as any)?.testers ?? []).length }));
  }

  @Get(':id') async get(@Param('id') id: string) {
    const p = await this.one(id);
    const versions = await this.db.popupVersion.findMany({ where: { popupId: id }, orderBy: { version: 'desc' }, take: 30, select: { id: true, version: true, at: true, byId: true } });
    const names = new Map((await this.db.user.findMany({ where: { id: { in: versions.map((v) => v.byId).filter(Boolean) as string[] } }, select: { id: true, name: true } })).map((u) => [u.id, u.name]));
    return { ...p, audience: p.audience?.rules ?? {}, liveNow: isLive(p), versions: versions.map((v) => ({ ...v, by: v.byId ? names.get(v.byId) ?? null : null })) };
  }

  @Post() async create(@Me() me: AuthUser, @Body() b: Record<string, any>) {
    const c = this.clean(b);
    const row = await this.db.popup.create({ data: { ...c.popup, abTest: (c.popup.abTest ?? undefined) as any, status: 'DRAFT', version: 0, createdById: me.id } });
    const out = await this.write(row.id, c);
    await this.db.auditLog.create({ data: { actorId: me.id, action: 'create', entity: 'popup', entityId: row.id, after: this.snapshot(await this.one(row.id)) as any } });
    return out;
  }

  /** Every save keeps the state before it, so any earlier version can be brought back. */
  @Put(':id') async save(@Me() me: AuthUser, @Param('id') id: string, @Body() b: Record<string, any>) {
    const before = await this.one(id), c = this.clean(b);
    if (b.status && b.status !== before.status) this.checkStatus(b.status, c.popup);
    await this.db.popupVersion.create({ data: { popupId: id, version: before.version, snapshot: this.snapshot(before) as any, byId: me.id } });
    const out = await this.write(id, c, b.status && b.status !== before.status ? { status: b.status } : {});
    await this.db.auditLog.create({ data: { actorId: me.id, action: 'update', entity: 'popup', entityId: id, before: this.snapshot(before) as any, after: this.snapshot(await this.one(id)) as any } });
    return out;
  }

  /** draft → scheduled → live → paused → ended. */
  @Post(':id/status') async status(@Me() me: AuthUser, @Param('id') id: string, @Body() b: { status: string }) {
    const before = await this.one(id);
    this.checkStatus(b.status, before);
    await this.db.popup.update({ where: { id }, data: { status: b.status } });
    await this.db.auditLog.create({ data: { actorId: me.id, action: 'status', entity: 'popup', entityId: id, before: { status: before.status }, after: { status: b.status } } });
    return this.get(id);
  }

  @Post(':id/rollback/:version') async rollback(@Me() me: AuthUser, @Param('id') id: string, @Param('version') version: string) {
    const before = await this.one(id);
    const v = await this.db.popupVersion.findFirst({ where: { popupId: id, version: Number(version) }, orderBy: { at: 'desc' } });
    if (!v) throw new NotFoundException('That version is not kept');
    const s = v.snapshot as any;
    await this.db.popupVersion.create({ data: { popupId: id, version: before.version, snapshot: this.snapshot(before) as any, byId: me.id } });
    // The content goes back; the status stays as it is now, so a roll-back never puts a paused popup live by itself.
    const out = await this.write(id, { popup: { name: s.name, type: s.type, pages: s.pages, priority: s.priority, startAt: date(s.startAt), endAt: date(s.endAt), frequency: s.frequency, abTest: s.abTest, look: s.look }, steps: s.steps, audience: s.audience, triggers: s.triggers });
    await this.db.auditLog.create({ data: { actorId: me.id, action: 'rollback', entity: 'popup', entityId: id, before: this.snapshot(before) as any, after: { toVersion: v.version } } });
    return out;
  }

  /** A/B test: the winner becomes the only version. */
  @Post(':id/winner') async winner(@Me() me: AuthUser, @Param('id') id: string, @Body() b: { variant: string | null }) {
    const p = await this.one(id), ab = (p.abTest ?? null) as any;
    if (!ab?.variants?.length) throw new BadRequestException('This popup has no A/B test');
    if (b.variant && !ab.variants.some((v: any) => v.key === b.variant)) throw new BadRequestException('Unknown version');
    await this.db.popup.update({ where: { id }, data: { abTest: { ...ab, winner: b.variant ?? null } } });
    await this.db.auditLog.create({ data: { actorId: me.id, action: 'winner', entity: 'popup', entityId: id, before: { winner: ab.winner ?? null }, after: { winner: b.variant ?? null } } });
    return this.get(id);
  }

  @Post(':id/copy') async copy(@Me() me: AuthUser, @Param('id') id: string) {
    const s = this.snapshot(await this.one(id)) as any;
    return this.create(me, { ...s, name: `${s.name} (copy)`.slice(0, 120) });
  }

  /** Shown, each step reached, each button tapped, closed early; one funnel per version. */
  @Get(':id/results') async results(@Param('id') id: string, @Query('days') days?: string) {
    const p = await this.one(id);
    const since = new Date(Date.now() - Math.max(1, Math.min(365, Number(days) || 30)) * 86_400_000);
    const events = await this.db.popupEvent.findMany({ where: { popupId: id, at: { gte: since } }, select: { userId: true, variant: true, step: true, action: true, meta: true }, take: 200_000 });
    const steps = Math.max(1, ...['A', 'B', 'C'].map((k) => p.steps.filter((s) => s.variant === k).length));
    return { since, events: events.length, steps, variants: funnel(events, steps), winner: (p.abTest as any)?.winner ?? null };
  }
}

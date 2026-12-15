/**
 * M54 (Master L.2): Admin → Settings. Every AppConfig key has an editor here; each change is checked, written to the
 * audit log and can be rolled back. Content rows changed through /admin/c/... can be rolled back from the same log.
 */
import { BadRequestException, Body, Controller, ForbiddenException, Get, NotFoundException, Param, Post, Put } from '@nestjs/common';
import { CONTENT } from './admin';
import { ADMIN_ROLES, AuthUser, Me, Roles } from './common';
import { Db } from './db';
import { FeatureExempt, Features } from './features';
import { SETTINGS, settingOf, shapeError } from './settings-registry';

const EDIT = ['ADMIN', 'SUPER_ADMIN'];
/** Audit rows of a setting hold either the bare value or the whole AppConfig row (older generic editor). */
const valueIn = (v: any) => (v && typeof v === 'object' && !Array.isArray(v) && 'key' in v && 'value' in v ? v.value : v);

@FeatureExempt('admin or system')
@Roles(...ADMIN_ROLES)
@Controller('admin')
export class SettingsAdminController {
  constructor(private db: Db, private features: Features) {}

  private async history(key: string, take = 20) {
    const rows = await this.db.auditLog.findMany({ where: { entity: { in: ['setting', 'config'] }, entityId: key }, orderBy: { createdAt: 'desc' }, take });
    const names = new Map((await this.db.user.findMany({ where: { id: { in: [...new Set(rows.map((r) => r.actorId))] } }, select: { id: true, name: true } })).map((u) => [u.id, u.name]));
    return rows.map((r) => ({ id: r.id, action: r.action, at: r.createdAt, by: names.get(r.actorId) ?? null, before: valueIn(r.before), after: valueIn(r.after) }));
  }
  private async set(me: AuthUser, key: string, value: unknown, action: string) {
    const s = settingOf(key);
    if (!s) throw new NotFoundException('Unknown setting');
    if (s.readOnly) throw new BadRequestException('This one is kept by the system');
    if (!EDIT.includes(me.role) || (s.owner && me.role !== 'SUPER_ADMIN')) throw new ForbiddenException(s.owner ? 'Only the owner can change this' : 'Admins only');
    const row = await this.db.appConfig.findUnique({ where: { key } });
    const err = shapeError(value, row?.value ?? s.def);
    if (err) throw new BadRequestException(err);
    await this.db.appConfig.upsert({ where: { key }, create: { key, value: value as any }, update: { value: value as any } });
    await this.db.auditLog.create({ data: { actorId: me.id, action, entity: 'setting', entityId: key, before: (row?.value ?? undefined) as any, after: value as any } });
    // The app re-reads its settings when the feature map version moves (launch, resume and the 60 s poll).
    this.features.invalidate();
    return { key, value };
  }

  @Get('settings') async list() {
    const rows = new Map((await this.db.appConfig.findMany()).map((r) => [r.key, r.value]));
    const last = await this.db.auditLog.findMany({ where: { entity: { in: ['setting', 'config'] } }, orderBy: { createdAt: 'desc' }, take: 400, select: { entityId: true, createdAt: true } });
    const when = new Map<string, Date>();
    for (const a of last) if (!when.has(a.entityId)) when.set(a.entityId, a.createdAt);
    const known = new Set(SETTINGS.map((s) => s.key));
    return {
      settings: SETTINGS.map((s) => ({ ...s, value: rows.get(s.key) ?? s.def ?? null, saved: rows.has(s.key), changedAt: when.get(s.key) ?? null })),
      // Rows nobody listed: shown so nothing in the table is hidden from the owner.
      unlisted: [...rows.keys()].filter((k) => !known.has(k)),
    };
  }
  @Get('settings/:key/history') hist(@Param('key') key: string) { return this.history(key, 30); }
  @Put('settings/:key') save(@Me() me: AuthUser, @Param('key') key: string, @Body() b: { value: unknown }) { return this.set(me, key, b?.value, 'update'); }
  /** Puts back the value from before the chosen change. */
  @Post('settings/:key/rollback/:auditId') async rollback(@Me() me: AuthUser, @Param('key') key: string, @Param('auditId') auditId: string) {
    const a = await this.db.auditLog.findUnique({ where: { id: auditId } });
    if (!a || a.entityId !== key || !['setting', 'config'].includes(a.entity)) throw new NotFoundException('Change not found');
    const before = valueIn(a.before) ?? settingOf(key)?.def;
    if (before === undefined || before === null) throw new BadRequestException('There was no value before this change');
    return this.set(me, key, before, 'rollback');
  }

  /** Roll back one change of a content row (anything edited under Content): the row goes back to how it was before. */
  @Post('rollback/:auditId') async rollbackContent(@Me() me: AuthUser, @Param('auditId') auditId: string) {
    const a = await this.db.auditLog.findUnique({ where: { id: auditId } });
    const c = a ? CONTENT[a.entity] : null;
    if (!a || !c) throw new NotFoundException('This change cannot be rolled back here');
    if (c.editors && !c.editors.includes(me.role)) throw new ForbiddenException('Admins only');
    const m = (this.db as any)[c.model], before = a.before as Record<string, any> | null;
    const now = await m.findUnique({ where: { [c.id]: (c as any).num ? Number(a.entityId) : a.entityId } });
    if (!before) {
      // The change was "created": rolling back removes the row again.
      if (now) await m.delete({ where: { [c.id]: (c as any).num ? Number(a.entityId) : a.entityId } });
    } else {
      const { createdAt: _c, updatedAt: _u, ...data } = before;
      if (now) { const { [c.id]: _id, ...rest } = data; await m.update({ where: { [c.id]: (c as any).num ? Number(a.entityId) : a.entityId }, data: rest }); } else await m.create({ data });
    }
    await this.db.auditLog.create({ data: { actorId: me.id, action: 'rollback', entity: a.entity, entityId: a.entityId, before: (now ?? undefined) as any, after: (before ?? undefined) as any } });
    this.features.invalidate();
    return { ok: true };
  }
}

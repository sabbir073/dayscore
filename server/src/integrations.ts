/**
 * Admin-managed keys (owner rule, 2026-12-09): every payment gateway, store, ad, AI and data provider is configured in the
 * admin dashboard, never in env or code. Secret fields are encrypted at rest (AES-256-GCM) and never sent back in full.
 * Saving a working set of keys switches the linked feature on, so the feature works with no redeploy.
 */
import { BadRequestException, Body, Controller, ForbiddenException, Get, Injectable, NotFoundException, Param, Post } from '@nestjs/common';
import { AuthUser, Me, Roles } from './common';
import { Db } from './db';
import { FeatureExempt, Features } from './features';
import { INTEGRATIONS, mask, open, seal } from './integrations-def';
import { appleStatus, googleToken } from './payments';
export { INTEGRATIONS };

@Injectable()
export class Integrations {
  private cache = new Map<string, { at: number; v: { mode: string; enabled: boolean; ready: boolean; values: Record<string, string> } | null }>();
  constructor(private db: Db) {}
  /** Decrypted config of one integration, or null when not set up / disabled. Server-side use only. */
  async get(id: string) {
    const hit = this.cache.get(id);
    if (hit && Date.now() - hit.at < 30_000) return hit.v;
    const row = await this.db.integration.findUnique({ where: { id } });
    const def = INTEGRATIONS.find((d) => d.id === id);
    const values = row ? { ...((row.config as Record<string, string>) ?? {}), ...open(row.secretEnc) } : {};
    const ready = !!def && def.required.every((k) => !!values[k]);
    const v = row ? { mode: row.mode, enabled: row.enabled, ready: ready && row.enabled, values } : null;
    this.cache.set(id, { at: Date.now(), v });
    return v;
  }
  clear() { this.cache.clear(); }
}

@FeatureExempt('admin')
@Roles('SUPER_ADMIN', 'ADMIN', 'FINANCE_ADMIN', 'PRODUCT_ADMIN')
@Controller('admin/integrations')
export class IntegrationsAdminController {
  constructor(private db: Db, private ints: Integrations, private features: Features) {}

  @Get() async list() {
    const rows = await this.db.integration.findMany();
    return INTEGRATIONS.map((d) => {
      const r = rows.find((x) => x.id === d.id);
      const cfg = (r?.config as Record<string, string>) ?? {}; const sec = open(r?.secretEnc);
      const values = Object.fromEntries(d.fields.map((f) => [f.key, f.secret ? mask(sec[f.key] ?? '') : cfg[f.key] ?? '']));
      const ready = d.required.every((k) => !!(cfg[k] || sec[k]));
      return { ...d, mode: r?.mode ?? 'SANDBOX', enabled: r?.enabled ?? false, values, ready, updatedAt: r?.updatedAt ?? null, lastTestAt: r?.lastTestAt ?? null, lastTestOk: r?.lastTestOk ?? null };
    });
  }

  /** Save keys. A blank secret keeps the stored one; "-" clears it. */
  @Post(':id') async save(@Me() me: AuthUser, @Param('id') id: string, @Body() b: { values?: Record<string, string>; mode?: string; enabled?: boolean }) {
    const def = INTEGRATIONS.find((d) => d.id === id);
    if (!def) throw new NotFoundException('Unknown integration');
    if (def.group === 'PAYMENTS' || def.group === 'STORES') if (!['SUPER_ADMIN', 'FINANCE_ADMIN'].includes(me.role)) throw new ForbiddenException('Payment keys need a super or finance admin');
    if (b.mode && !['SANDBOX', 'LIVE'].includes(b.mode)) throw new BadRequestException('Mode is SANDBOX or LIVE');
    const row = await this.db.integration.findUnique({ where: { id } });
    const cfg: Record<string, string> = { ...((row?.config as Record<string, string>) ?? {}) }; const sec = open(row?.secretEnc);
    for (const f of def.fields) {
      const v = b.values?.[f.key];
      if (v === undefined || (f.secret && (v === '' || v.startsWith('••••')))) continue;
      const val = v === '-' ? '' : String(v).trim();
      if (f.secret) sec[f.key] = val; else cfg[f.key] = val;
    }
    const enabled = b.enabled ?? row?.enabled ?? true;
    const data = { config: cfg, secretEnc: seal(sec), mode: b.mode ?? row?.mode ?? 'SANDBOX', enabled, updatedBy: me.id };
    await this.db.integration.upsert({ where: { id }, create: { id, ...data }, update: data });
    await this.db.auditLog.create({ data: { actorId: me.id, action: 'UPDATE', entity: 'integration', entityId: id, after: { fields: Object.keys(b.values ?? {}), mode: data.mode, enabled } } });
    this.ints.clear();
    // Keys in place: switch the linked features on (owner rule), audited like any other change.
    const ready = def.required.every((k) => !!(cfg[k] || sec[k]));
    const turnedOn: string[] = [];
    if (ready && enabled) for (const key of def.features) {
      const f = await this.db.featureFlag.findUnique({ where: { key } });
      if (f && f.state === 'OFF' && !f.killSwitch) {
        await this.db.featureFlag.update({ where: { key }, data: { state: 'ON', enabled: true, updatedBy: me.id, reason: `Keys added for ${def.en}` } });
        await this.db.featureFlagAudit.create({ data: { key, action: 'CHANGE', before: { state: 'OFF' }, after: { state: 'ON' }, reason: `Keys added for ${def.en}`, actorId: me.id } });
        turnedOn.push(key);
      }
    }
    this.features.invalidate();
    return { ok: true, ready, turnedOn };
  }

  /** A light connection check per provider (sandbox or live host); records the result. */
  @Post(':id/test') async test(@Param('id') id: string) {
    const v = await this.ints.get(id);
    if (!v) throw new BadRequestException('Save the keys first');
    let ok = v.ready; let message = ok ? 'All required fields are filled.' : 'Some required fields are missing.';
    try {
      if (ok && id === 'sslcommerz') {
        const host = v.mode === 'LIVE' ? 'https://securepay.sslcommerz.com' : 'https://sandbox.sslcommerz.com';
        const r = await fetch(`${host}/validator/api/merchantTransIDvalidationAPI.php?tran_id=test&store_id=${encodeURIComponent(v.values.storeId)}&store_passwd=${encodeURIComponent(v.values.storePassword)}&format=json`);
        ok = r.ok; message = ok ? 'SSLCommerz answered.' : `SSLCommerz answered ${r.status}`;
      }
      if (ok && id === 'bkash') {
        const host = v.mode === 'LIVE' ? 'https://tokenized.pay.bka.sh/v1.2.0-beta' : 'https://tokenized.sandbox.bka.sh/v1.2.0-beta';
        const r = await fetch(`${host}/tokenized/checkout/token/grant`, { method: 'POST', headers: { 'content-type': 'application/json', username: v.values.username, password: v.values.password }, body: JSON.stringify({ app_key: v.values.appKey, app_secret: v.values.appSecret }) });
        const j: any = await r.json().catch(() => ({})); ok = !!j.id_token; message = ok ? 'bKash gave a token.' : `bKash: ${j.statusMessage ?? r.status}`;
      }
      if (ok && id === 'googlePlay') { await googleToken({ mode: v.mode, values: v.values }); message = 'Google accepted the service account.'; }
      if (ok && id === 'appStore') { await appleStatus('0', { mode: v.mode, values: v.values }).catch((e) => { if (!/App Store: (4040010|Transaction id not found|no subscription|.*not found)/i.test(e.message) && /401|Unauthenticated/i.test(e.message)) throw e; }); message = 'Apple accepted the API key.'; }
    } catch (e: any) { ok = false; message = `Could not reach the provider: ${e.message}`; }
    await this.db.integration.update({ where: { id }, data: { lastTestAt: new Date(), lastTestOk: ok } });
    return { ok, message };
  }
}

/**
 * M33 Real payments and institutions (Phase 3 PRD 7.1, 7.2).
 *
 * - One entitlement service (Billing.refresh) decides who is premium: own subscription, family plan, institution seat,
 *   then day grants (referrals, promo days, admin). The User row's `plan` mirrors it so every older check keeps working.
 * - Android buys through Google Play Billing, iOS through the App Store; the web (and the app only if the admin allows it)
 *   pays with bKash, Nagad or SSLCommerz. Keys come from the admin's Integrations page; until they are saved the gateway
 *   keys resolve OFF, so nothing is offered that can't work.
 * - Callbacks never trust the browser: each one is re-checked with the provider's server before money counts.
 */
import { BadRequestException, Body, Controller, Delete, ForbiddenException, Get, Injectable, NotFoundException, OnModuleDestroy, OnModuleInit, Param, Patch, Post, Put, Query, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { applyPromo, csvCell, entitlement, extendPeriod, invoiceTotals, orgAggregates, orgCode, playState, appleState, priceFor, promoProblem, seatProblem, type MemberStats } from './billing-rules';
import { AuthUser, Me, Public, Roles, Uid, addDays, dstr, need, pick, todayStr, type L } from './common';
import { Db } from './db';
import { Feature, FeatureExempt, Features } from './features';
import { Integrations } from './integrations';
import { GATEWAYS, PROVIDERS, appleStatus, jwsPayload, playAck, playGet, playRefund, type Ctx } from './payments';

const FIN = ['SUPER_ADMIN', 'ADMIN', 'FINANCE_ADMIN'];
const GW_KEY: Record<string, string> = { bkash: 'monetization.gateways.bkash', nagad: 'monetization.gateways.nagad', sslcommerz: 'monetization.gateways.sslcommerz' };
const GW_PROVIDER: Record<string, string> = { bkash: 'BKASH', nagad: 'NAGAD', sslcommerz: 'SSLCOMMERZ' };
const WEB_PROVIDERS = ['BKASH', 'NAGAD', 'SSLCOMMERZ', 'PROMO'];
const ORG_KINDS = ['SCHOOL', 'COLLEGE', 'MADRASA', 'OFFICE', 'NGO', 'OTHER'];

@Injectable()
export class Billing implements OnModuleInit, OnModuleDestroy {
  private timer?: NodeJS.Timeout;
  constructor(private db: Db, private ints: Integrations, private features: Features) {}
  onModuleInit() { if (process.env.NODE_ENV !== 'test') this.timer = setInterval(() => this.hourly().catch(() => undefined), 60 * 60 * 1000); }
  onModuleDestroy() { if (this.timer) clearInterval(this.timer); }

  async cfg() { return ((await this.db.appConfig.findUnique({ where: { key: 'billing' } }))?.value ?? {}) as { familyMax?: number; gatewaysInApp?: boolean; pendingMinutes?: number; webAppUrl?: string }; }

  /** Families whose plan covers this user (first `familyMax` signed-in members by join date). */
  async coveringFamilies(uid: string) {
    const max = (await this.cfg()).familyMax ?? 6;
    const mine = await this.db.familyMember.findMany({ where: { userId: uid } });
    const out: string[] = [];
    for (const m of mine) {
      const first = await this.db.familyMember.findMany({ where: { familyId: m.familyId, userId: { not: null } }, orderBy: { joinedAt: 'asc' }, take: max, select: { userId: true } }).catch(() => [] as { userId: string | null }[]);
      if (first.some((f) => f.userId === uid)) out.push(m.familyId);
    }
    return out;
  }

  async ent(uid: string) {
    const now = new Date();
    const [user, own, fams, seats] = await Promise.all([
      this.db.user.findUnique({ where: { id: uid }, select: { premiumUntil: true } }),
      this.db.subscription.findMany({ where: { userId: uid, familyId: null, orgId: null } }),
      this.coveringFamilies(uid),
      this.db.orgSeat.findMany({ where: { userId: uid, status: 'ACTIVE' } }),
    ]);
    const family = fams.length ? await this.db.subscription.findMany({ where: { familyId: { in: fams } } }) : [];
    const orgs = seats.length ? await this.db.organization.findMany({ where: { id: { in: seats.map((s) => s.orgId) }, status: 'ACTIVE' }, select: { endsAt: true } }) : [];
    return entitlement({ now, own, family, orgActive: orgs, premiumUntil: user?.premiumUntil ?? null });
  }

  /** Recomputes and mirrors premium onto the user row; the feature map picks it up on its next refresh. */
  async refresh(uid: string) {
    const e = await this.ent(uid);
    const plan = e.premium && e.source !== 'GRANT' ? 'PREMIUM' : 'FREE';
    const u = await this.db.user.findUnique({ where: { id: uid }, select: { plan: true } });
    if (u && u.plan !== plan) { await this.db.user.update({ where: { id: uid }, data: { plan } }); this.features.invalidate(); }
    return e;
  }
  async refreshFamily(familyId: string) { for (const m of await this.db.familyMember.findMany({ where: { familyId, userId: { not: null } } })) await this.refresh(m.userId!); }
  async refreshOrg(orgId: string) { for (const s of await this.db.orgSeat.findMany({ where: { orgId } })) await this.refresh(s.userId); }
  async refreshSub(s: { userId: string | null; familyId: string | null; orgId: string | null }) {
    if (s.familyId) await this.refreshFamily(s.familyId); else if (s.orgId) await this.refreshOrg(s.orgId); else if (s.userId) await this.refresh(s.userId);
  }

  async notify(userId: string, kind: string, title: L, body: L) {
    await this.db.notification.create({ data: { userId, kind, title, body } }).catch(() => undefined);
  }
  async event(provider: string, kind: string, data: unknown, paymentId?: string | null, subscriptionId?: string | null) {
    await this.db.paymentEvent.create({ data: { provider, kind, data: (data ?? {}) as any, paymentId: paymentId ?? null, subscriptionId: subscriptionId ?? null } }).catch(() => undefined);
  }

  async plan(code: string) {
    const p = await this.db.planDef.findUnique({ where: { code } });
    if (!p || !p.active || p.code === 'FREE') throw new NotFoundException('Plan not found');
    return p;
  }
  async promo(code: string | undefined, planCode: string, uid: string) {
    if (!code?.trim()) return { promo: null, error: null as string | null };
    const p = await this.db.promoCode.findUnique({ where: { code: code.trim().toUpperCase() } });
    const uses = p ? await this.db.promoRedemption.count({ where: { code: p.code, userId: uid } }) : 0;
    const error = promoProblem(p, planCode, uses, new Date());
    return { promo: error ? null : p, error };
  }
  async quote(uid: string, planCode: string, promoCode?: string) {
    const [plan, user] = await Promise.all([this.plan(planCode), this.db.user.findUnique({ where: { id: uid }, select: { country: true } })]);
    const price = priceFor(plan, user?.country ?? 'BD') ?? priceFor(plan, 'BD');
    if (!price) throw new BadRequestException('This plan has no price yet');
    const { promo, error } = await this.promo(promoCode, planCode, uid);
    return { plan, ...price, ...applyPromo(price.amount, promo), promo: promo?.code ?? null, promoError: error, list: price.amount };
  }

  /** The family this user may buy a family plan for (they must own it). */
  async ownFamily(uid: string) {
    const m = await this.db.familyMember.findFirst({ where: { userId: uid, role: 'OWNER' } });
    return m?.familyId ?? null;
  }

  /** Money arrived (or a free promo): extend or start the right subscription, count the promo, tell the person. */
  async fulfil(payId: string) {
    const pay = await this.db.payment.findUnique({ where: { id: payId } });
    if (!pay || pay.status !== 'PAID') return;
    if (pay.invoiceId) return this.invoicePaid(pay.invoiceId, pay.id);
    const plan = await this.db.planDef.findUnique({ where: { code: pay.planCode } });
    if (!plan) return;
    const promo = pay.promoCode ? await this.db.promoCode.findUnique({ where: { code: pay.promoCode } }) : null;
    const extra = promo?.kind === 'FREE_DAYS' ? promo.value : 0;
    const scope = plan.kind === 'FAMILY' && pay.familyId ? { familyId: pay.familyId, userId: null, orgId: null } : { userId: pay.userId, familyId: null, orgId: null };
    const cur = await this.db.subscription.findFirst({ where: { ...scope, provider: { in: WEB_PROVIDERS }, status: { in: ['ACTIVE', 'TRIAL', 'CANCELED'] } }, orderBy: { endsAt: 'desc' } });
    const endsAt = extendPeriod(cur?.endsAt ?? null, new Date(), plan.period, extra);
    const sub = cur
      ? await this.db.subscription.update({ where: { id: cur.id }, data: { endsAt, status: 'ACTIVE', planCode: plan.code, provider: pay.provider, meta: { ...(cur.meta as object), lastPaymentId: pay.id } } })
      : await this.db.subscription.create({ data: { ...scope, planCode: plan.code, provider: pay.provider, status: 'ACTIVE', endsAt, meta: { lastPaymentId: pay.id } } });
    if (promo) {
      await this.db.promoRedemption.create({ data: { code: promo.code, userId: pay.userId, paymentId: pay.id } });
      await this.db.promoCode.update({ where: { code: promo.code }, data: { used: { increment: 1 } } });
    }
    await this.refreshSub(sub);
    const until = endsAt.toISOString().slice(0, 10);
    await this.notify(pay.userId, `PAID:${pay.id}`, { en: 'Premium is on. Thank you!', bn: 'প্রিমিয়াম চালু হয়েছে। ধন্যবাদ!' }, { en: `Paid ${pay.amount} ${pay.currency}. Active until ${until}.`, bn: `${pay.amount} ${pay.currency === 'BDT' ? 'টাকা' : pay.currency} পরিশোধ হয়েছে। ${until} পর্যন্ত চালু।` });
  }

  async invoicePaid(invoiceId: string, paymentId: string | null) {
    const inv = await this.db.orgInvoice.findUnique({ where: { id: invoiceId } });
    if (!inv || inv.status === 'PAID') return;
    await this.db.orgInvoice.update({ where: { id: inv.id }, data: { status: 'PAID', paidAt: new Date(), paymentId } });
    const org = await this.db.organization.findUnique({ where: { id: inv.orgId } });
    if (!org) return;
    await this.db.organization.update({ where: { id: org.id }, data: { status: 'ACTIVE', seats: Math.max(org.seats, inv.seats), endsAt: !org.endsAt || inv.periodTo > org.endsAt ? inv.periodTo : org.endsAt } });
    await this.refreshOrg(org.id);
  }

  /** Applies a gateway's verdict to a payment once (idempotent: a PAID payment is never paid twice). */
  async settle(payId: string, v: { status: string; trxId?: string; amount?: number; reason?: string; raw?: unknown }) {
    const pay = await this.db.payment.findUnique({ where: { id: payId } });
    if (!pay) return null;
    await this.event(pay.provider, `VERIFY_${v.status}`, { trxId: v.trxId, amount: v.amount, reason: v.reason, raw: v.raw }, pay.id);
    if (pay.status === 'PAID' || pay.status === 'REFUNDED' || pay.status === 'PARTLY_REFUNDED') return pay;
    if (v.status === 'PAID') {
      if (v.amount != null && v.amount + 1 < pay.amount) {
        return this.db.payment.update({ where: { id: pay.id }, data: { status: 'FAILED', failReason: `Paid ${v.amount}, expected ${pay.amount}`, trxId: v.trxId } });
      }
      // Only one caller wins the PENDING -> PAID change, so a double callback can't extend twice.
      const won = await this.db.payment.updateMany({ where: { id: pay.id, status: { in: ['PENDING', 'FAILED', 'CANCELED'] } }, data: { status: 'PAID', paidAt: new Date(), trxId: v.trxId ?? null, failReason: null } });
      if (won.count) await this.fulfil(pay.id);
    } else if (v.status === 'FAILED' || v.status === 'CANCELED') {
      await this.db.payment.updateMany({ where: { id: pay.id, status: 'PENDING' }, data: { status: v.status, failReason: v.reason ?? null } });
    }
    return this.db.payment.findUnique({ where: { id: pay.id } });
  }

  async gatewayCtx(gateway: string): Promise<Ctx> {
    const v = await this.ints.get(gateway);
    if (!v?.ready) throw new BadRequestException('This payment method is not set up yet');
    return { mode: v.mode, values: v.values };
  }

  // ---- Stores ------------------------------------------------------------------------------------------------------
  async planByProduct(store: 'googlePlay' | 'appStore', productId: string) {
    const plans = await this.db.planDef.findMany();
    const p = plans.find((x) => (x.storeIds as Record<string, string>)?.[store] === productId);
    if (p) return p;
    const v = await this.ints.get(store);
    const map: Record<string, string> = { [v?.values.monthlyProductId ?? 'premium_monthly']: 'PREMIUM_MONTHLY', [v?.values.yearlyProductId ?? 'premium_yearly']: 'PREMIUM_YEARLY', [v?.values.familyProductId ?? 'family_monthly']: 'FAMILY_MONTHLY' };
    return plans.find((x) => x.code === map[productId]) ?? null;
  }

  /** Looks a Play purchase token up with Google and mirrors it. `uid` comes from the app call or the token's account id. */
  async syncPlay(token: string, uid: string | null, productHint?: string) {
    const v = await this.ints.get('googlePlay');
    if (!v?.ready) throw new BadRequestException('Google Play Billing is not set up yet');
    const ctx = { mode: v.mode, values: v.values };
    const g = await playGet(token, ctx);
    const item = g.lineItems?.[0];
    const productId = item?.productId ?? productHint ?? '';
    const existing = await this.db.subscription.findUnique({ where: { externalId: token } });
    const owner = existing?.userId ?? existing?.familyId ? existing : null;
    const userId = owner?.userId ?? uid ?? g.externalAccountIdentifiers?.obfuscatedExternalAccountId ?? null;
    if (!userId && !owner?.familyId) throw new BadRequestException('Unknown purchase');
    if (userId && !(await this.db.user.findUnique({ where: { id: userId }, select: { id: true } }))) throw new BadRequestException('Unknown account');
    const plan = await this.planByProduct('googlePlay', productId);
    if (!plan) throw new BadRequestException(`No plan uses product ${productId}`);
    const status = playState(g.subscriptionState);
    if (status === 'PENDING') return { status, premium: false };
    const fam = plan.kind === 'FAMILY' && userId ? await this.ownFamily(userId) : null;
    const scope = owner ? { userId: owner.userId, familyId: owner.familyId, orgId: null } : fam ? { userId: null, familyId: fam, orgId: null } : { userId, familyId: null, orgId: null };
    const data = { ...scope, planCode: plan.code, provider: 'GOOGLE_PLAY', status, productId, endsAt: item?.expiryTime ? new Date(item.expiryTime) : null, autoRenew: !!item?.autoRenewingPlan?.autoRenewEnabled, meta: { latestOrderId: g.latestOrderId, test: !!g.testPurchase, buyer: userId } };
    const sub = existing ? await this.db.subscription.update({ where: { id: existing.id }, data }) : await this.db.subscription.create({ data: { ...data, externalId: token } });
    // An upgrade or resubscribe replaces the older token.
    if (g.linkedPurchaseToken) await this.db.subscription.updateMany({ where: { externalId: g.linkedPurchaseToken }, data: { status: 'EXPIRED' } });
    if (g.latestOrderId && userId && !(await this.db.payment.findFirst({ where: { provider: 'GOOGLE_PLAY', trxId: g.latestOrderId } }))) {
      await this.db.payment.create({ data: { userId, planCode: plan.code, provider: 'GOOGLE_PLAY', amount: priceFor(plan, 'BD')?.amount ?? plan.priceBdt, status: 'PAID', paidAt: new Date(), externalId: token, trxId: g.latestOrderId, familyId: scope.familyId, sandbox: !!g.testPurchase } });
    }
    if (g.acknowledgementState === 'ACKNOWLEDGEMENT_STATE_PENDING' && ['ACTIVE', 'GRACE', 'CANCELED'].includes(status)) await playAck(productId, token, ctx).catch(() => undefined);
    await this.event('GOOGLE_PLAY', `STATE_${status}`, { productId, state: g.subscriptionState, orderId: g.latestOrderId }, null, sub.id);
    await this.refreshSub(sub);
    return { status, premium: ['ACTIVE', 'GRACE', 'CANCELED'].includes(status), endsAt: sub.endsAt };
  }

  async syncApple(transactionId: string, uid: string | null) {
    const v = await this.ints.get('appStore');
    if (!v?.ready) throw new BadRequestException('App Store purchases are not set up yet');
    const a = await appleStatus(transactionId, { mode: v.mode, values: v.values });
    const existing = await this.db.subscription.findUnique({ where: { externalId: `apple:${a.originalTransactionId}` } });
    const userId = existing?.userId ?? uid;
    if (!userId && !existing?.familyId) throw new BadRequestException('Unknown purchase');
    const plan = await this.planByProduct('appStore', a.productId);
    if (!plan) throw new BadRequestException(`No plan uses product ${a.productId}`);
    const status = appleState(a.status, a.autoRenew);
    const fam = !existing && plan.kind === 'FAMILY' && userId ? await this.ownFamily(userId) : null;
    const scope = existing ? { userId: existing.userId, familyId: existing.familyId, orgId: null } : fam ? { userId: null, familyId: fam, orgId: null } : { userId, familyId: null, orgId: null };
    const data = { ...scope, planCode: plan.code, provider: 'APP_STORE', status, productId: a.productId, endsAt: a.expiresAt, autoRenew: a.autoRenew, meta: { env: a.env, buyer: userId } };
    const sub = existing ? await this.db.subscription.update({ where: { id: existing.id }, data }) : await this.db.subscription.create({ data: { ...data, externalId: `apple:${a.originalTransactionId}` } });
    await this.event('APP_STORE', `STATE_${status}`, { productId: a.productId, status: a.status }, null, sub.id);
    await this.refreshSub(sub);
    return { status, premium: ['ACTIVE', 'GRACE', 'CANCELED'].includes(status), endsAt: sub.endsAt };
  }

  /** Expiry, stale pending payments, missed store renewals. */
  async hourly() {
    const now = new Date();
    const pendingMin = (await this.cfg()).pendingMinutes ?? 90;
    await this.db.payment.updateMany({ where: { status: 'PENDING', createdAt: { lt: new Date(now.getTime() - pendingMin * 60_000) } }, data: { status: 'FAILED', failReason: 'Timed out: no answer from the payment page' } });
    // Store subscriptions past their end are asked again (a renewal notice may have been missed).
    for (const s of await this.db.subscription.findMany({ where: { provider: { in: ['GOOGLE_PLAY', 'APP_STORE'] }, status: { in: ['ACTIVE', 'GRACE', 'CANCELED', 'ON_HOLD'] }, endsAt: { lt: now } }, take: 200 })) {
      try {
        if (s.provider === 'GOOGLE_PLAY' && s.externalId) await this.syncPlay(s.externalId, s.userId);
        if (s.provider === 'APP_STORE' && s.externalId) await this.syncApple(s.externalId.replace(/^apple:/, ''), s.userId);
      } catch { /* keys missing or store down: try next hour */ }
    }
    const ended = await this.db.subscription.findMany({ where: { provider: { notIn: ['GOOGLE_PLAY', 'APP_STORE'] }, status: { in: ['ACTIVE', 'TRIAL', 'CANCELED', 'GRACE'] }, endsAt: { lt: now } } });
    for (const s of ended) {
      await this.db.subscription.update({ where: { id: s.id }, data: { status: 'EXPIRED' } });
      await this.refreshSub(s);
      if (s.userId) await this.notify(s.userId, `EXPIRED:${s.id}`, { en: 'Premium has ended', bn: 'প্রিমিয়ামের মেয়াদ শেষ' }, { en: 'Everything free stays. Renew any time from Me → Subscription.', bn: 'ফ্রি সবকিছু থাকছে। যেকোনো সময় আমি → সাবস্ক্রিপশন থেকে নবায়ন করুন।' });
    }
    // Three days' notice before a web plan ends (gateways don't renew by themselves).
    for (const s of await this.db.subscription.findMany({ where: { provider: { in: WEB_PROVIDERS }, status: 'ACTIVE', endsAt: { gt: now, lt: new Date(now.getTime() + 3 * 86_400_000) } } })) {
      const to = s.userId ?? (s.familyId ? (await this.db.familyMember.findFirst({ where: { familyId: s.familyId, role: 'OWNER' } }))?.userId : null);
      if (to && !(await this.db.notification.findFirst({ where: { userId: to, kind: `RENEW:${s.id}:${dstr(s.endsAt!)}` } }))) {
        await this.notify(to, `RENEW:${s.id}:${dstr(s.endsAt!)}`, { en: 'Premium ends in 3 days', bn: '৩ দিনে প্রিমিয়াম শেষ হবে' }, { en: 'Renew from Me → Subscription to keep it.', bn: 'চালু রাখতে আমি → সাবস্ক্রিপশন থেকে নবায়ন করুন।' });
      }
    }
    // Orgs past their end stop giving seats premium.
    for (const o of await this.db.organization.findMany({ where: { status: 'ACTIVE', endsAt: { lt: now } } })) {
      await this.db.organization.update({ where: { id: o.id }, data: { status: 'ENDED' } });
      await this.refreshOrg(o.id);
    }
  }

  /** Refund through the provider when it can, else log a manual refund. A full refund ends what it paid for. */
  async refund(payId: string, amount: number, reason: string, byId: string, manualOnly = false) {
    const pay = await this.db.payment.findUnique({ where: { id: payId } });
    if (!pay) throw new NotFoundException();
    if (!['PAID', 'PARTLY_REFUNDED'].includes(pay.status)) throw new BadRequestException('Only paid payments can be refunded');
    const left = pay.amount - pay.refunded;
    if (!Number.isInteger(amount) || amount <= 0 || amount > left) throw new BadRequestException(`Refund 1 to ${left}`);
    let r: { ok: boolean; ref?: string; reason?: string; manual?: boolean } = { ok: false, manual: true };
    if (!manualOnly) {
      if (pay.provider === 'GOOGLE_PLAY' && pay.trxId) {
        const v = await this.ints.get('googlePlay');
        r = v?.ready ? await playRefund(pay.trxId, { mode: v.mode, values: v.values }).catch((e) => ({ ok: false, reason: e.message })) : { ok: false, reason: 'Google Play is not set up' };
      } else if (pay.provider === 'APP_STORE') {
        r = { ok: false, manual: true, reason: 'Apple handles App Store refunds; log it here.' };
      } else {
        const p = PROVIDERS[pay.provider];
        const gw = Object.keys(GW_PROVIDER).find((k) => GW_PROVIDER[k] === pay.provider);
        r = p ? await p.refund(pay, amount, reason, gw ? await this.gatewayCtx(gw) : { mode: 'SANDBOX', values: {} }).catch((e) => ({ ok: false, reason: e.message })) : { ok: false, manual: true };
      }
    }
    const status = r.ok ? 'DONE' : manualOnly || r.manual ? 'MANUAL' : 'FAILED';
    const row = await this.db.refund.create({ data: { paymentId: pay.id, amount, reason, byId, status, providerRef: r.ref ?? null, note: r.reason ?? '' } });
    await this.event(pay.provider, `REFUND_${status}`, { amount, ref: r.ref, reason: r.reason }, pay.id);
    if (status === 'FAILED') return { refund: row, payment: pay };
    const refunded = pay.refunded + amount;
    const full = refunded >= pay.amount;
    const updated = await this.db.payment.update({ where: { id: pay.id }, data: { refunded, status: full ? 'REFUNDED' : 'PARTLY_REFUNDED' } });
    if (full) {
      const subs = await this.db.subscription.findMany({ where: { OR: [{ meta: { path: ['lastPaymentId'], equals: pay.id } }, ...(pay.externalId && ['GOOGLE_PLAY'].includes(pay.provider) ? [{ externalId: pay.externalId }] : [])] } });
      for (const s of subs) { await this.db.subscription.update({ where: { id: s.id }, data: { status: 'REVOKED', endsAt: new Date() } }); await this.refreshSub(s); }
      if (pay.invoiceId) await this.db.orgInvoice.update({ where: { id: pay.invoiceId }, data: { status: 'VOID', note: `Refunded ${dstr(new Date())}` } });
    }
    return { refund: row, payment: updated };
  }
}

const money = (n: number, cur = 'BDT') => `${n.toLocaleString('en-US')} ${cur}`;

/** Where a gateway sends the buyer back: this API's own URL, as the request reached it (Caddy sets the forwarded proto). */
function baseUrl(req: Request) {
  const proto = (req.headers['x-forwarded-proto'] as string)?.split(',')[0] || req.protocol;
  return `${proto}://${req.headers['x-forwarded-host'] ?? req.headers.host}/v1`;
}

@Controller('billing')
export class BillingController {
  constructor(private db: Db, private b: Billing, private ints: Integrations, private features: Features) {}

  /** Everything the Premium and Subscription screens need. */
  @Feature('monetization.plans') @Get() async home(@Uid() uid: string) {
    const [e, user, plans, subs, payments, trials, fam, cfg] = await Promise.all([
      this.b.refresh(uid), this.db.user.findUnique({ where: { id: uid }, select: { country: true, premiumUntil: true } }),
      this.db.planDef.findMany({ where: { active: true, code: { not: 'FREE' } }, orderBy: [{ sortOrder: 'asc' }, { priceBdt: 'asc' }] }),
      this.db.subscription.findMany({ where: { userId: uid }, orderBy: { createdAt: 'desc' }, take: 10 }),
      this.db.payment.findMany({ where: { userId: uid }, orderBy: { createdAt: 'desc' }, take: 20, select: { id: true, planCode: true, provider: true, amount: true, currency: true, status: true, createdAt: true, paidAt: true, refunded: true, discount: true } }),
      this.db.subscription.count({ where: { userId: uid, provider: 'TRIAL' } }), this.b.ownFamily(uid), this.b.cfg(),
    ]);
    const m = await this.features.resolve(uid);
    const on = (k: string) => (m[k] ?? 'ON') === 'ON';
    const country = user?.country ?? 'BD';
    const methods = [
      ...(on('monetization.playBilling') ? [{ id: 'googlePlay', platforms: ['android'] }] : []),
      ...(on('monetization.appStore') ? [{ id: 'appStore', platforms: ['ios'] }] : []),
      ...(on('monetization.gateways') ? Object.keys(GW_KEY).filter((g) => on(GW_KEY[g])).map((id) => ({ id, platforms: cfg.gatewaysInApp ? ['web', 'android', 'ios'] : ['web'] })) : []),
    ];
    const sandbox: Record<string, boolean> = {};
    for (const g of ['bkash', 'nagad', 'sslcommerz', 'googlePlay', 'appStore']) { const v = await this.ints.get(g); if (v?.ready) sandbox[g] = v.mode !== 'LIVE'; }
    const familyOn = on('monetization.familyPlan');
    return {
      entitlement: e, premiumUntil: user?.premiumUntil, country, methods, sandbox, promoCodes: on('monetization.promoCodes'),
      plans: plans.filter((p) => p.kind !== 'SEAT' && (p.kind !== 'FAMILY' || familyOn)).map((p) => ({ ...p, price: priceFor(p, country) ?? priceFor(p, 'BD'), trial: p.trialDays > 0 && trials === 0 })),
      canFamily: familyOn && !!fam, subs, payments,
    };
  }

  @Feature('monetization.plans') @Post('quote') async quote(@Uid() uid: string, @Body() b: { plan: string; promo?: string } = {} as any) {
    need(b, 'plan');
    const q = await this.b.quote(uid, b.plan, b.promo);
    return { plan: q.plan.code, list: q.list, amount: q.amount, currency: q.currency, discount: q.discount, freeDays: q.freeDays, promo: q.promo, promoError: q.promoError };
  }

  /** Starts a web gateway payment and returns the page to open. A 100% promo activates at once. */
  @Feature('monetization.plans') @Post('checkout') async checkout(@Uid() uid: string, @Req() req: Request, @Body() b: { plan?: string; gateway: string; promo?: string; invoiceId?: string } = {} as any) {
    need(b, 'gateway');
    const user = await this.db.user.findUnique({ where: { id: uid } });
    if (!user) throw new NotFoundException();
    let planCode = b.plan ?? '', amount = 0, currency = 'BDT', discount = 0, promo: string | null = null, familyId: string | null = null, invoiceId: string | null = null, orgId: string | null = null;
    if (b.invoiceId) {
      const inv = await this.db.orgInvoice.findUnique({ where: { id: b.invoiceId } });
      if (!inv || inv.status !== 'DUE') throw new NotFoundException('Invoice not found');
      if (!(await this.db.orgSeat.findFirst({ where: { orgId: inv.orgId, userId: uid, role: 'ADMIN', status: 'ACTIVE' } }))) throw new ForbiddenException('Only the institution admin can pay this');
      planCode = 'ORG_SEATS'; amount = inv.total; invoiceId = inv.id; orgId = inv.orgId;
    } else {
      need(b, 'plan');
      const q = await this.b.quote(uid, b.plan!, b.promo);
      if (b.promo && q.promoError) throw new BadRequestException({ code: q.promoError, message: 'This promo code does not work' });
      if (!(await this.features.isOn(uid, 'monetization.promoCodes')) && q.promo) throw new BadRequestException('Promo codes are off');
      if (q.plan.kind === 'FAMILY') {
        if (!(await this.features.isOn(uid, 'monetization.familyPlan'))) throw new BadRequestException('The family plan is off');
        familyId = await this.b.ownFamily(uid);
        if (!familyId) throw new BadRequestException('Only the family owner can buy the family plan');
      }
      ({ amount, currency, discount, promo } = q);
    }
    if (amount === 0 && promo) {
      const pay = await this.db.payment.create({ data: { userId: uid, planCode, provider: 'PROMO', amount: 0, currency, discount, promoCode: promo, familyId, status: 'PAID', paidAt: new Date() } });
      await this.b.fulfil(pay.id);
      return { paymentId: pay.id, status: 'PAID' };
    }
    const gw = GATEWAYS[b.gateway];
    if (!gw || !(await this.features.isOn(uid, GW_KEY[b.gateway])) || !(await this.features.isOn(uid, 'monetization.gateways'))) throw new BadRequestException('This payment method is not available');
    if (currency !== 'BDT') throw new BadRequestException('Bangladeshi gateways take taka only');
    const ctx = await this.b.gatewayCtx(b.gateway);
    const pay = await this.db.payment.create({ data: { userId: uid, planCode, provider: gw.id, amount, currency, discount, promoCode: promo, familyId, invoiceId, orgId, country: user.country, sandbox: ctx.mode !== 'LIVE' } });
    try {
      const r = await gw.create({ id: pay.id, amount, currency }, `${baseUrl(req)}/billing/return/${b.gateway}/${pay.id}`, { name: user.name, email: user.email, phone: user.phone }, ctx);
      await this.db.payment.update({ where: { id: pay.id }, data: { externalId: r.externalId ?? null } });
      await this.b.event(gw.id, 'CREATED', { externalId: r.externalId }, pay.id);
      return { paymentId: pay.id, url: r.url, sandbox: ctx.mode !== 'LIVE' };
    } catch (e: any) {
      await this.db.payment.update({ where: { id: pay.id }, data: { status: 'FAILED', failReason: String(e.message).slice(0, 300) } });
      await this.b.event(gw.id, 'CREATE_FAILED', { message: String(e.message).slice(0, 300) }, pay.id);
      throw new BadRequestException('The payment page could not be opened. Please try again or pick another method.');
    }
  }

  /** The app polls this after the payment page closes; a still-pending payment is checked with the gateway once more. */
  @Feature('monetization.plans') @Get('payments/:id') async payment(@Uid() uid: string, @Param('id') id: string) {
    let p = await this.db.payment.findFirst({ where: { id, userId: uid } });
    if (!p) throw new NotFoundException();
    if (p.status === 'PENDING' && p.externalId && ['BKASH', 'NAGAD'].includes(p.provider) && Date.now() - p.createdAt.getTime() > 60_000) {
      const gw = Object.keys(GW_PROVIDER).find((k) => GW_PROVIDER[k] === p!.provider)!;
      try { const v = await GATEWAYS[gw].verify(p, { status: p.provider === 'BKASH' ? 'success' : 'Success', paymentID: p.externalId }, await this.b.gatewayCtx(gw)); if (v.status !== 'PENDING' && v.status !== 'FAILED') p = (await this.b.settle(p.id, v)) ?? p; } catch { /* keep pending */ }
    }
    return { id: p.id, status: p.status, amount: p.amount, currency: p.currency, failReason: p.failReason, entitlement: p.status === 'PAID' ? await this.b.ent(uid) : null };
  }

  @Feature('monetization.plans') @Post('trial') async trial(@Uid() uid: string, @Body() b: { plan: string } = {} as any) {
    need(b, 'plan');
    const plan = await this.b.plan(b.plan);
    if (plan.trialDays <= 0) throw new BadRequestException('This plan has no trial');
    if (await this.db.subscription.findFirst({ where: { userId: uid, provider: 'TRIAL' } })) throw new BadRequestException('You have used your free trial');
    if ((await this.b.ent(uid)).premium) throw new BadRequestException('You already have Premium');
    await this.db.subscription.create({ data: { userId: uid, planCode: plan.code, provider: 'TRIAL', status: 'TRIAL', endsAt: new Date(Date.now() + plan.trialDays * 86_400_000) } });
    return this.b.refresh(uid);
  }

  /** A free-days code used on its own (no purchase). */
  @Feature('monetization.promoCodes') @Post('promo') async redeem(@Uid() uid: string, @Body() b: { code: string } = {} as any) {
    need(b, 'code');
    const p = await this.db.promoCode.findUnique({ where: { code: b.code.trim().toUpperCase() } });
    const err = promoProblem(p, p?.plans[0] ?? 'PREMIUM_MONTHLY', p ? await this.db.promoRedemption.count({ where: { code: p.code, userId: uid } }) : 0, new Date());
    if (err) throw new BadRequestException({ code: err, message: 'This promo code does not work' });
    if (p!.kind !== 'FREE_DAYS') throw new BadRequestException({ code: 'NEEDS_PURCHASE', message: 'Use this code at checkout' });
    const u = await this.db.user.findUnique({ where: { id: uid }, select: { premiumUntil: true } });
    const from = u?.premiumUntil && u.premiumUntil > new Date() ? u.premiumUntil : new Date();
    await this.db.user.update({ where: { id: uid }, data: { premiumUntil: new Date(from.getTime() + p!.value * 86_400_000) } });
    await this.db.promoRedemption.create({ data: { code: p!.code, userId: uid } });
    await this.db.promoCode.update({ where: { code: p!.code }, data: { used: { increment: 1 } } });
    return { days: p!.value, entitlement: await this.b.refresh(uid) };
  }

  @Feature('monetization.playBilling') @Post('play/verify') async play(@Uid() uid: string, @Body() b: { token: string; productId?: string } = {} as any) {
    need(b, 'token');
    return this.b.syncPlay(b.token, uid, b.productId);
  }
  @Feature('monetization.appStore') @Post('appstore/verify') async apple(@Uid() uid: string, @Body() b: { transactionId: string } = {} as any) {
    need(b, 'transactionId');
    return this.b.syncApple(String(b.transactionId), uid);
  }
  /** Restore: asks the stores again about every store subscription on this account. */
  @Feature('monetization.plans') @Post('restore') async restore(@Uid() uid: string, @Body() b: { tokens?: string[]; transactionIds?: string[] } = {}) {
    for (const t of (b.tokens ?? []).slice(0, 10)) await this.b.syncPlay(t, uid).catch(() => undefined);
    for (const t of (b.transactionIds ?? []).slice(0, 10)) await this.b.syncApple(String(t), uid).catch(() => undefined);
    for (const s of await this.db.subscription.findMany({ where: { userId: uid, provider: { in: ['GOOGLE_PLAY', 'APP_STORE'] } } })) {
      if (s.provider === 'GOOGLE_PLAY' && s.externalId) await this.b.syncPlay(s.externalId, uid).catch(() => undefined);
      if (s.provider === 'APP_STORE' && s.externalId) await this.b.syncApple(s.externalId.replace(/^apple:/, ''), uid).catch(() => undefined);
    }
    return this.b.refresh(uid);
  }
  /** Web plans don't renew on their own; this only stops the reminder and marks it so in the app. */
  @Feature('monetization.plans') @Post('subs/:id/cancel') async cancel(@Uid() uid: string, @Param('id') id: string) {
    const s = await this.db.subscription.findFirst({ where: { id, OR: [{ userId: uid }, { familyId: (await this.b.ownFamily(uid)) ?? '-' }] } });
    if (!s) throw new NotFoundException();
    if (!WEB_PROVIDERS.includes(s.provider) && s.provider !== 'TRIAL') throw new BadRequestException('Cancel store subscriptions in Google Play or the App Store');
    return this.db.subscription.update({ where: { id: s.id }, data: { status: 'CANCELED', autoRenew: false } });
  }
}

const page = (ok: boolean | null, title: string, body: string, back?: string) => `<!doctype html><html lang="bn"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>DayScore</title>
<style>body{font-family:system-ui,'Hind Siliguri',sans-serif;background:#F6F3FF;color:#1F1A2E;display:grid;place-items:center;min-height:100vh;margin:0}main{background:#fff;border-radius:24px;padding:32px 28px;max-width:360px;text-align:center;box-shadow:0 8px 30px #6D4AFF22}
.i{font-size:48px}h1{font-size:20px;margin:12px 0 8px}p{color:#5B5670;line-height:1.5}a{display:inline-block;margin-top:16px;background:#6D4AFF;color:#fff;padding:12px 22px;border-radius:14px;text-decoration:none}</style></head>
<body><main><div class="i">${ok === true ? '✅' : ok === false ? '⚠️' : '⏳'}</div><h1>${title}</h1><p>${body}</p>${back ? `<a href="${back}">DayScore</a>` : ''}</main></body></html>`;

/** Gateways and stores call these; they work whatever the switches say, so money already paid always lands. */
@Public()
@FeatureExempt('payment callbacks and store notifications must always land')
@Controller('billing')
export class BillingHooksController {
  constructor(private db: Db, private b: Billing, private ints: Integrations) {}

  @Get('return/:gateway/:id') async returnGet(@Param('gateway') g: string, @Param('id') id: string, @Query() q: Record<string, string>, @Res() res: Response) { return this.back(g, id, q, res); }
  @Post('return/:gateway/:id') async returnPost(@Param('gateway') g: string, @Param('id') id: string, @Query() q: Record<string, string>, @Body() body: Record<string, string>, @Res() res: Response) { return this.back(g, id, { ...q, ...(body ?? {}) }, res); }

  private async back(g: string, id: string, q: Record<string, string>, res: Response) {
    const gw = GATEWAYS[g];
    const pay = gw ? await this.db.payment.findUnique({ where: { id } }) : null;
    const web = (await this.b.cfg()).webAppUrl;
    const send = (ok: boolean | null, t: string, m: string) => res.status(200).type('html').send(page(ok, t, m, web));
    if (!pay || pay.provider !== gw.id) return send(false, 'পেমেন্ট পাওয়া যায়নি', 'Payment not found.');
    // Only the fields the gateways send back are kept in the log.
    await this.b.event(pay.provider, q.r === 'ipn' ? 'IPN' : 'RETURN', Object.fromEntries(Object.entries(q).filter(([k]) => ['status', 'paymentID', 'r', 'val_id', 'tran_id', 'payment_ref_id', 'order_id', 'error'].includes(k))), pay.id);
    let after = pay;
    try {
      const v = await gw.verify(pay, q, await this.b.gatewayCtx(g));
      after = (await this.b.settle(pay.id, v)) ?? pay;
    } catch (e: any) { await this.b.event(pay.provider, 'VERIFY_ERROR', { message: String(e.message).slice(0, 300) }, pay.id); }
    if (q.r === 'ipn') return res.status(200).json({ ok: true });
    if (after.status === 'PAID') return send(true, 'পেমেন্ট সফল হয়েছে', `প্রিমিয়াম চালু হয়েছে। এখন DayScore-এ ফিরে যান।<br><small>Payment received (${money(after.amount, after.currency)}). Go back to DayScore.</small>`);
    if (after.status === 'CANCELED') return send(false, 'পেমেন্ট বাতিল হয়েছে', 'কোনো টাকা কাটা হয়নি। DayScore-এ ফিরে আবার চেষ্টা করতে পারেন।<br><small>Payment cancelled. No money was taken.</small>');
    if (after.status === 'PENDING') return send(null, 'পেমেন্ট যাচাই হচ্ছে', 'কয়েক মিনিটের মধ্যে DayScore-এ দেখাবে।<br><small>We are still checking this payment.</small>');
    return send(false, 'পেমেন্ট সম্পন্ন হয়নি', 'টাকা কাটা হলে আমরা নিজে থেকেই মিলিয়ে দেখব। DayScore-এ ফিরে আবার চেষ্টা করুন।<br><small>The payment did not go through.</small>');
  }

  /** Google Play real-time developer notifications (Pub/Sub push). The token in the URL is set in Integrations. */
  @Post('play/rtdn') async rtdn(@Query('token') token: string, @Body() b: { message?: { data?: string } } = {}) {
    const v = await this.ints.get('googlePlay');
    if (!v?.ready || !v.values.rtdnToken || token !== v.values.rtdnToken) throw new ForbiddenException();
    let n: any = {};
    try { n = JSON.parse(Buffer.from(b.message?.data ?? '', 'base64').toString()); } catch { return { ok: true }; }
    if (n.packageName && n.packageName !== v.values.packageName) return { ok: true };
    const s = n.subscriptionNotification;
    await this.b.event('GOOGLE_PLAY', `RTDN_${s?.notificationType ?? (n.testNotification ? 'TEST' : n.voidedPurchaseNotification ? 'VOIDED' : 'OTHER')}`, { subscriptionId: s?.subscriptionId });
    if (s?.purchaseToken) await this.b.syncPlay(s.purchaseToken, null, s.subscriptionId).catch(() => undefined);
    if (n.voidedPurchaseNotification?.purchaseToken) {
      const sub = await this.db.subscription.findUnique({ where: { externalId: n.voidedPurchaseNotification.purchaseToken } });
      if (sub) { await this.db.subscription.update({ where: { id: sub.id }, data: { status: 'REVOKED', endsAt: new Date() } }); await this.b.refreshSub(sub); }
    }
    return { ok: true };
  }

  /** App Store Server Notifications v2: we take only the transaction id and ask Apple's API for the truth. */
  @Post('appstore/notify') async appleNotify(@Body() b: { signedPayload?: string } = {}) {
    const p = jwsPayload(b.signedPayload ?? '');
    const tx = jwsPayload(p?.data?.signedTransactionInfo ?? '');
    await this.b.event('APP_STORE', `NOTIFY_${p.notificationType ?? 'UNKNOWN'}`, { subtype: p.subtype });
    if (tx.originalTransactionId && (await this.db.subscription.findUnique({ where: { externalId: `apple:${tx.originalTransactionId}` } }))) await this.b.syncApple(String(tx.originalTransactionId), null).catch(() => undefined);
    return { ok: true };
  }
}

// ---- Institutions (7.2) ---------------------------------------------------------------------------------------------

@Injectable()
export class Orgs {
  constructor(private db: Db) {}
  async adminOf(uid: string, orgId: string) {
    const s = await this.db.orgSeat.findFirst({ where: { orgId, userId: uid, role: 'ADMIN', status: 'ACTIVE' } });
    if (!s) throw new ForbiddenException('Only the institution admin can do this');
    const org = await this.db.organization.findUnique({ where: { id: orgId } });
    if (!org) throw new NotFoundException();
    return org;
  }
  /** Per-member numbers only go into the aggregate; nothing about health, cycle, money, mood or faith is read. */
  async stats(orgId: string, today: string): Promise<MemberStats[]> {
    const seats = await this.db.orgSeat.findMany({ where: { orgId, status: 'ACTIVE' } });
    const ids = seats.map((s) => s.userId);
    if (!ids.length) return [];
    const from30 = new Date(`${addDays(today, -29)}T00:00:00Z`), from7 = new Date(`${addDays(today, -6)}T00:00:00Z`);
    const days = await this.db.daySummary.findMany({ where: { userId: { in: ids }, date: { gte: from30 } }, select: { userId: true, date: true, done: true, total: true } });
    const enr = await this.db.programEnrollment.findMany({ where: { userId: { in: ids } }, select: { userId: true, startDate: true, status: true, programId: true } });
    const progs = new Map((await this.db.program.findMany({ where: { id: { in: [...new Set(enr.map((e) => e.programId))] } }, select: { id: true, durationDays: true } })).map((p) => [p.id, p.durationDays]));
    const now = new Date(`${today}T00:00:00Z`).getTime();
    return seats.map((s) => {
      const mine = days.filter((d) => d.userId === s.userId);
      return {
        group: s.group,
        activeDays7: mine.filter((d) => d.date >= from7 && d.done > 0).length,
        doneDays30: mine.filter((d) => d.total > 0 && d.done / d.total >= 0.5).length,
        trackedDays30: Math.max(1, Math.round((now - Math.max(from30.getTime(), new Date(dstr(s.joinedAt)).getTime())) / 86_400_000) + 1),
        programsFinished: enr.filter((e) => e.userId === s.userId && e.status !== 'PAUSED' && e.startDate >= s.joinedAt && e.startDate.getTime() + (progs.get(e.programId) ?? 28) * 86_400_000 <= now).length,
      };
    });
  }
  async csv(orgId: string) {
    const seats = await this.db.orgSeat.findMany({ where: { orgId, status: 'ACTIVE' }, orderBy: [{ group: 'asc' }, { joinedAt: 'asc' }] });
    const users = new Map((await this.db.user.findMany({ where: { id: { in: seats.map((s) => s.userId) } }, select: { id: true, name: true, email: true } })).map((u) => [u.id, u]));
    const rows = [['Name', 'Email', 'Group', 'Role', 'Joined'], ...seats.map((s) => [users.get(s.userId)?.name, users.get(s.userId)?.email, s.group, s.role, dstr(s.joinedAt)])];
    return '﻿' + rows.map((r) => r.map(csvCell).join(',')).join('\r\n');
  }
  async newInvoice(org: { id: string; seats: number; seatPriceBdt: number; vatPct: number; endsAt: Date | null }, b: { seats?: number; months?: number; note?: string }) {
    const seats = Math.max(1, Math.round(b.seats ?? org.seats)), months = Math.min(24, Math.max(1, Math.round(b.months ?? 12)));
    const t = invoiceTotals(seats, org.seatPriceBdt, months, org.vatPct);
    const from = org.endsAt && org.endsAt > new Date() ? org.endsAt : new Date();
    const to = new Date(from); to.setUTCMonth(to.getUTCMonth() + months);
    const n = (await this.db.orgInvoice.count()) + 1;
    return this.db.orgInvoice.create({ data: { orgId: org.id, number: `DS-${new Date().getUTCFullYear()}-${String(n).padStart(5, '0')}`, seats, unitBdt: org.seatPriceBdt, months, ...t, vatPct: org.vatPct, periodFrom: from, periodTo: to, note: b.note ?? '' } });
  }
}

@Feature('monetization.b2bSeats')
@Controller('org')
export class OrgController {
  constructor(private db: Db, private b: Billing, private o: Orgs) {}

  @Get() async mine(@Uid() uid: string) {
    const seats = await this.db.orgSeat.findMany({ where: { userId: uid, status: 'ACTIVE' } });
    const orgs = await this.db.organization.findMany({ where: { id: { in: seats.map((s) => s.orgId) } } });
    const circles = await this.db.circle.findMany({ where: { orgId: { in: orgs.map((o) => o.id) }, status: 'ACTIVE' }, select: { id: true, name: true, emoji: true, code: true, orgId: true } });
    const templates = await this.db.routineTemplate.findMany({ where: { orgId: { in: orgs.map((o) => o.id) }, isActive: true }, select: { id: true, name: true, scope: true, items: true, orgId: true } });
    const myCircles = new Set((await this.db.circleMember.findMany({ where: { userId: uid, status: 'ACTIVE', circleId: { in: circles.map((c) => c.id) } } })).map((m) => m.circleId));
    return seats.map((s) => {
      const org = orgs.find((o) => o.id === s.orgId)!;
      return {
        seatId: s.id, role: s.role, group: s.group, joinedAt: s.joinedAt,
        org: { id: org.id, name: org.name, kind: org.kind, status: org.status, endsAt: org.endsAt, ...(s.role === 'ADMIN' ? { code: org.code } : {}) },
        circles: circles.filter((c) => c.orgId === org.id).map((c) => ({ ...c, joined: myCircles.has(c.id) })),
        templates: templates.filter((t) => t.orgId === org.id),
      };
    });
  }

  @Post('join') async join(@Uid() uid: string, @Body() b: { code: string; group?: string } = {} as any) {
    need(b, 'code');
    const org = await this.db.organization.findUnique({ where: { code: b.code.trim().toUpperCase() } });
    if (!org) throw new NotFoundException('No institution has that code');
    const had = await this.db.orgSeat.findUnique({ where: { orgId_userId: { orgId: org.id, userId: uid } } });
    if (had?.status === 'ACTIVE') return had;
    const err = seatProblem(org, await this.db.orgSeat.count({ where: { orgId: org.id, status: 'ACTIVE' } }), new Date());
    if (err) throw new BadRequestException({ code: err, message: err === 'NO_SEATS' ? 'All seats are taken. Ask your institution to add seats.' : 'This institution is not active right now.' });
    const group = (b.group ?? '').trim().slice(0, 40);
    const seat = had ? await this.db.orgSeat.update({ where: { id: had.id }, data: { status: 'ACTIVE', endedAt: null, group, joinedAt: new Date() } }) : await this.db.orgSeat.create({ data: { orgId: org.id, userId: uid, group } });
    await this.b.refresh(uid);
    return seat;
  }

  @Delete(':id/leave') async leave(@Uid() uid: string, @Param('id') id: string) {
    const s = await this.db.orgSeat.findFirst({ where: { orgId: id, userId: uid, status: 'ACTIVE' } });
    if (!s) throw new NotFoundException();
    if (s.role === 'ADMIN' && (await this.db.orgSeat.count({ where: { orgId: id, role: 'ADMIN', status: 'ACTIVE' } })) === 1) throw new BadRequestException('Add another admin before you leave');
    await this.db.orgSeat.update({ where: { id: s.id }, data: { status: 'REMOVED', endedAt: new Date() } });
    await this.db.circleMember.updateMany({ where: { userId: uid, status: 'ACTIVE', circle: { orgId: id } }, data: { status: 'LEFT', leftAt: new Date() } }).catch(() => undefined);
    await this.b.refresh(uid);
    return { ok: true };
  }

  /** The org admin's portal: seats, invoices and group averages (groups of 10+ only). */
  @Get(':id/admin') async admin(@Uid() uid: string, @Param('id') id: string) {
    const org = await this.o.adminOf(uid, id);
    const [used, invoices, circles, templates, stats] = await Promise.all([
      this.db.orgSeat.count({ where: { orgId: id, status: 'ACTIVE' } }),
      this.db.orgInvoice.findMany({ where: { orgId: id }, orderBy: { issuedAt: 'desc' }, take: 24 }),
      this.db.circle.findMany({ where: { orgId: id, status: 'ACTIVE' }, select: { id: true, name: true, emoji: true, code: true } }),
      this.db.routineTemplate.findMany({ where: { orgId: id, isActive: true } }),
      this.o.stats(id, todayStr()),
    ]);
    const counts = await this.db.circleMember.groupBy({ by: ['circleId'], where: { circleId: { in: circles.map((c) => c.id) }, status: 'ACTIVE' }, _count: true });
    const groups = [...new Set(stats.map((s) => s.group))].sort();
    return { org, used, invoices, circles: circles.map((c) => ({ ...c, members: counts.find((x) => x.circleId === c.id)?._count ?? 0 })), templates, groups, report: orgAggregates(stats) };
  }

  /** Seat holders (names and groups only) so the admin can manage seats. */
  @Get(':id/members') async members(@Uid() uid: string, @Param('id') id: string) {
    await this.o.adminOf(uid, id);
    const seats = await this.db.orgSeat.findMany({ where: { orgId: id, status: 'ACTIVE' }, orderBy: [{ group: 'asc' }, { joinedAt: 'asc' }] });
    const users = new Map((await this.db.user.findMany({ where: { id: { in: seats.map((s) => s.userId) } }, select: { id: true, name: true } })).map((u) => [u.id, u.name]));
    return seats.map((s) => ({ id: s.id, name: users.get(s.userId) ?? '', group: s.group, role: s.role, joinedAt: s.joinedAt, me: s.userId === uid }));
  }
  @Patch(':id/members/:seat') async member(@Uid() uid: string, @Param('id') id: string, @Param('seat') seat: string, @Body() b: { group?: string; role?: string } = {}) {
    await this.o.adminOf(uid, id);
    const s = await this.db.orgSeat.findFirst({ where: { id: seat, orgId: id } });
    if (!s) throw new NotFoundException();
    const d: Record<string, unknown> = {};
    if (typeof b.group === 'string') d.group = b.group.trim().slice(0, 40);
    if (b.role === 'ADMIN' || b.role === 'MEMBER') d.role = b.role;
    if (d.role === 'MEMBER' && s.role === 'ADMIN' && (await this.db.orgSeat.count({ where: { orgId: id, role: 'ADMIN', status: 'ACTIVE' } })) === 1) throw new BadRequestException('An institution needs one admin');
    return this.db.orgSeat.update({ where: { id: s.id }, data: d });
  }
  @Delete(':id/members/:seat') async remove(@Uid() uid: string, @Param('id') id: string, @Param('seat') seat: string) {
    await this.o.adminOf(uid, id);
    const s = await this.db.orgSeat.findFirst({ where: { id: seat, orgId: id, status: 'ACTIVE' } });
    if (!s) throw new NotFoundException();
    if (s.userId === uid) throw new BadRequestException('Use Leave for your own seat');
    await this.db.orgSeat.update({ where: { id: s.id }, data: { status: 'REMOVED', endedAt: new Date() } });
    await this.b.refresh(s.userId);
    return { ok: true };
  }
  @Get(':id/seats.csv') async csv(@Uid() uid: string, @Param('id') id: string, @Res() res: Response) {
    const org = await this.o.adminOf(uid, id);
    res.type('text/csv; charset=utf-8').setHeader('content-disposition', `attachment; filename="${org.code}-seats.csv"`);
    res.send(await this.o.csv(id));
  }

  /** A private circle: only this institution's seat holders can join it. */
  @Post(':id/circles') async circle(@Uid() uid: string, @Param('id') id: string, @Body() b: { name: string; emoji?: string } = {} as any) {
    await this.o.adminOf(uid, id);
    need(b, 'name');
    const A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
    let code = '';
    do code = Array.from({ length: 6 }, () => A[Math.floor(Math.random() * A.length)]).join(''); while (await this.db.circle.findUnique({ where: { code } }));
    const c = await this.db.circle.create({ data: { code, name: b.name.trim().slice(0, 60), emoji: b.emoji ?? '🏫', leaderId: uid, orgId: id, purpose: 'CUSTOM' } });
    await this.db.circleMember.create({ data: { circleId: c.id, userId: uid, role: 'LEADER' } });
    await this.db.circlePlan.create({ data: { circleId: c.id } });
    return c;
  }
  @Post(':id/circles/:cid/join') async joinCircle(@Uid() uid: string, @Param('id') id: string, @Param('cid') cid: string) {
    if (!(await this.db.orgSeat.findFirst({ where: { orgId: id, userId: uid, status: 'ACTIVE' } }))) throw new ForbiddenException('Only members of this institution can join');
    const c = await this.db.circle.findFirst({ where: { id: cid, orgId: id, status: 'ACTIVE' } });
    if (!c) throw new NotFoundException();
    await this.db.circleMember.upsert({ where: { circleId_userId: { circleId: c.id, userId: uid } }, create: { circleId: c.id, userId: uid }, update: { status: 'ACTIVE', leftAt: null } });
    return c;
  }
  @Post(':id/templates') async template(@Uid() uid: string, @Param('id') id: string, @Body() b: { name: string; scope?: string; items: { time: string; title: string; category?: string }[] } = {} as any) {
    await this.o.adminOf(uid, id);
    need(b, 'name', 'items');
    const items = (Array.isArray(b.items) ? b.items : []).slice(0, 20).filter((i) => /^\d{2}:\d{2}$/.test(i?.time ?? '') && i.title?.trim())
      .map((i) => ({ time: i.time, title: { en: i.title.trim().slice(0, 80), bn: i.title.trim().slice(0, 80) }, category: ['FAITH', 'FITNESS', 'FOOD', 'SLEEP', 'STUDY', 'WORK', 'MIND', 'FAMILY', 'FINANCE', 'CUSTOM'].includes(i.category ?? '') ? i.category : 'CUSTOM', weight: 4, icon: 'check' }));
    if (!items.length) throw new BadRequestException('Add at least one item with a time');
    return this.db.routineTemplate.create({ data: { orgId: id, scope: b.scope ?? 'DAY', name: { en: b.name.trim(), bn: b.name.trim() }, items } });
  }
  @Delete(':id/templates/:tid') async delTemplate(@Uid() uid: string, @Param('id') id: string, @Param('tid') tid: string) {
    await this.o.adminOf(uid, id);
    await this.db.routineTemplate.updateMany({ where: { id: tid, orgId: id }, data: { isActive: false } });
    return { ok: true };
  }
}

// ---- Admin: plans, promos, payments, refunds, failed queue, grants, institutions ------------------------------------

@FeatureExempt('admin')
@Roles(...FIN)
@Controller('admin/billing')
export class BillingAdminController {
  constructor(private db: Db, private b: Billing, private o: Orgs) {}
  private audit(actorId: string, action: string, entity: string, entityId: string, after?: unknown) {
    return this.db.auditLog.create({ data: { actorId, action, entity, entityId, after: (after ?? undefined) as any } });
  }

  @Get() async overview() {
    const since = new Date(Date.now() - 30 * 86_400_000);
    const [active, paid, failed, pending, refunds, orgs] = await Promise.all([
      this.db.subscription.groupBy({ by: ['provider'], where: { status: { in: ['ACTIVE', 'TRIAL', 'GRACE', 'CANCELED'] }, OR: [{ endsAt: null }, { endsAt: { gt: new Date() } }] }, _count: true }),
      this.db.payment.aggregate({ where: { status: { in: ['PAID', 'PARTLY_REFUNDED'] }, paidAt: { gte: since }, sandbox: false }, _sum: { amount: true, refunded: true }, _count: true }),
      this.db.payment.count({ where: { status: 'FAILED', reviewedAt: null } }),
      this.db.payment.count({ where: { status: 'PENDING' } }),
      this.db.refund.count({ where: { createdAt: { gte: since } } }),
      this.db.organization.count({ where: { status: 'ACTIVE' } }),
    ]);
    return { active, revenue30: (paid._sum.amount ?? 0) - (paid._sum.refunded ?? 0), paid30: paid._count, failedQueue: failed, pending, refunds30: refunds, orgs };
  }

  @Get('plans') plans() { return this.db.planDef.findMany({ orderBy: [{ sortOrder: 'asc' }, { priceBdt: 'asc' }] }); }
  @Put('plans/:code') async plan(@Me() me: AuthUser, @Param('code') code: string, @Body() b: Record<string, any> = {}) {
    if (!/^[A-Z0-9_]{2,40}$/.test(code)) throw new BadRequestException('Plan code: capital letters, digits and _');
    const d = pick(b, ['title', 'priceBdt', 'period', 'features', 'kind', 'trialDays', 'prices', 'storeIds', 'active', 'sortOrder']) as any;
    if (d.priceBdt != null && (!Number.isInteger(d.priceBdt) || d.priceBdt < 0)) throw new BadRequestException('Price must be whole taka');
    if (d.trialDays != null && (!Number.isInteger(d.trialDays) || d.trialDays < 0 || d.trialDays > 90)) throw new BadRequestException('Trial 0-90 days');
    if (d.period && !['MONTH', 'YEAR', 'WEEK', 'FOREVER'].includes(d.period)) throw new BadRequestException('Period MONTH, YEAR, WEEK or FOREVER');
    if (d.kind && !['PERSONAL', 'FAMILY', 'SEAT'].includes(d.kind)) throw new BadRequestException('Kind PERSONAL, FAMILY or SEAT');
    const row = await this.db.planDef.upsert({ where: { code }, create: { code, title: d.title ?? { en: code, bn: code }, priceBdt: d.priceBdt ?? 0, period: d.period ?? 'MONTH', features: d.features ?? [], ...d }, update: d });
    await this.audit(me.id, 'plan.save', 'plan', code, row);
    return row;
  }

  @Get('promos') promos() { return this.db.promoCode.findMany({ orderBy: { createdAt: 'desc' } }); }
  @Post('promos') async promo(@Me() me: AuthUser, @Body() b: Record<string, any> = {}) {
    need(b, 'code', 'kind', 'value');
    const code = String(b.code).trim().toUpperCase();
    if (!/^[A-Z0-9_-]{3,24}$/.test(code)) throw new BadRequestException('Code: 3-24 capital letters or digits');
    if (!['PERCENT', 'AMOUNT', 'FREE_DAYS'].includes(b.kind)) throw new BadRequestException('Kind PERCENT, AMOUNT or FREE_DAYS');
    const value = Number(b.value);
    if (!Number.isInteger(value) || value <= 0 || (b.kind === 'PERCENT' && value > 100)) throw new BadRequestException('Bad value');
    const data = { kind: b.kind, value, plans: Array.isArray(b.plans) ? b.plans : [], maxUses: b.maxUses ? Number(b.maxUses) : null, perUser: Math.max(1, Number(b.perUser ?? 1)), startsAt: b.startsAt ? new Date(b.startsAt) : null, endsAt: b.endsAt ? new Date(b.endsAt) : null, active: b.active !== false, note: String(b.note ?? '') };
    const row = await this.db.promoCode.upsert({ where: { code }, create: { code, ...data }, update: data });
    await this.audit(me.id, 'promo.save', 'promo', code, row);
    return row;
  }
  @Patch('promos/:code') async promoOnOff(@Me() me: AuthUser, @Param('code') code: string, @Body() b: { active?: boolean } = {}) {
    const row = await this.db.promoCode.update({ where: { code }, data: { active: !!b.active } });
    await this.audit(me.id, b.active ? 'promo.on' : 'promo.off', 'promo', code);
    return row;
  }

  @Get('payments') async payments(@Query('status') status?: string, @Query('q') q?: string, @Query('provider') provider?: string) {
    const users = q?.includes('@') ? await this.db.user.findMany({ where: { email: { contains: q.trim(), mode: 'insensitive' } }, select: { id: true } }) : [];
    const rows = await this.db.payment.findMany({
      where: { ...(status ? { status } : {}), ...(provider ? { provider } : {}), ...(q ? { OR: [{ id: q.trim() }, { trxId: q.trim() }, { externalId: q.trim() }, { userId: { in: users.map((u) => u.id) } }] } : {}) },
      orderBy: { createdAt: 'desc' }, take: 200,
    });
    return this.withUsers(rows);
  }
  private async withUsers<T extends { userId: string }>(rows: T[]) {
    const us = new Map((await this.db.user.findMany({ where: { id: { in: [...new Set(rows.map((r) => r.userId))] } }, select: { id: true, name: true, email: true } })).map((u) => [u.id, u]));
    return rows.map((r) => ({ ...r, user: us.get(r.userId) ?? null }));
  }
  @Get('payments/:id') async paymentOne(@Param('id') id: string) {
    const p = await this.db.payment.findUnique({ where: { id } });
    if (!p) throw new NotFoundException();
    const [events, refunds] = await Promise.all([this.db.paymentEvent.findMany({ where: { paymentId: id }, orderBy: { createdAt: 'asc' } }), this.db.refund.findMany({ where: { paymentId: id }, orderBy: { createdAt: 'asc' } })]);
    return { ...(await this.withUsers([p]))[0], events, refunds };
  }
  /** Failed-payment queue: failed and not yet looked at, plus payments stuck pending for over an hour. */
  @Get('failed') async failed() {
    const rows = await this.db.payment.findMany({ where: { OR: [{ status: 'FAILED', reviewedAt: null }, { status: 'PENDING', createdAt: { lt: new Date(Date.now() - 3_600_000) } }] }, orderBy: { createdAt: 'desc' }, take: 200 });
    return this.withUsers(rows);
  }
  @Post('payments/:id/recheck') async recheck(@Me() me: AuthUser, @Param('id') id: string) {
    const p = await this.db.payment.findUnique({ where: { id } });
    if (!p) throw new NotFoundException();
    const gw = Object.keys(GW_PROVIDER).find((k) => GW_PROVIDER[k] === p.provider);
    if (!gw || !p.externalId) throw new BadRequestException('This payment cannot be checked again');
    const v = await GATEWAYS[gw].verify(p, { status: p.provider === 'BKASH' ? 'success' : 'Success', paymentID: p.externalId, payment_ref_id: p.externalId }, await this.b.gatewayCtx(gw)).catch((e) => ({ status: 'PENDING' as const, reason: e.message }));
    // A recheck may turn FAILED into PAID (money did arrive) but never the other way round.
    if (v.status === 'PAID' && p.status !== 'PAID') await this.db.payment.update({ where: { id }, data: { status: 'PENDING' } });
    const after = v.status === 'PAID' ? await this.b.settle(id, v) : p;
    await this.audit(me.id, 'payment.recheck', 'payment', id, { result: v.status, reason: (v as any).reason });
    return { result: v.status, reason: (v as any).reason, payment: after };
  }
  @Post('payments/:id/reviewed') async reviewed(@Me() me: AuthUser, @Param('id') id: string) {
    await this.audit(me.id, 'payment.reviewed', 'payment', id);
    return this.db.payment.update({ where: { id }, data: { reviewedAt: new Date() } });
  }
  @Post('payments/:id/refund') async refund(@Me() me: AuthUser, @Param('id') id: string, @Body() b: { amount: number; reason?: string; manual?: boolean } = {} as any) {
    if (!['SUPER_ADMIN', 'FINANCE_ADMIN'].includes(me.role)) throw new ForbiddenException('Refunds need a super or finance admin');
    need(b, 'amount');
    const r = await this.b.refund(id, Number(b.amount), String(b.reason ?? ''), me.id, !!b.manual);
    await this.audit(me.id, 'payment.refund', 'payment', id, { amount: b.amount, status: r.refund.status });
    return r;
  }
  @Get('refunds') async refunds() {
    const rows = await this.db.refund.findMany({ orderBy: { createdAt: 'desc' }, take: 200 });
    const pays = new Map((await this.db.payment.findMany({ where: { id: { in: rows.map((r) => r.paymentId) } } })).map((p) => [p.id, p]));
    const by = new Map((await this.db.user.findMany({ where: { id: { in: rows.map((r) => r.byId) } }, select: { id: true, name: true } })).map((u) => [u.id, u.name]));
    return rows.map((r) => ({ ...r, payment: pays.get(r.paymentId) ?? null, by: by.get(r.byId) ?? '' }));
  }

  @Get('subscriptions') async subs(@Query('q') q?: string, @Query('status') status?: string) {
    const users = q ? await this.db.user.findMany({ where: { email: { contains: q.trim(), mode: 'insensitive' } }, select: { id: true } }) : [];
    const rows = await this.db.subscription.findMany({ where: { ...(status ? { status } : {}), ...(q ? { userId: { in: users.map((u) => u.id) } } : {}) }, orderBy: { updatedAt: 'desc' }, take: 200 });
    const us = new Map((await this.db.user.findMany({ where: { id: { in: rows.map((r) => r.userId).filter(Boolean) as string[] } }, select: { id: true, name: true, email: true } })).map((u) => [u.id, u]));
    return rows.map((r) => ({ ...r, user: r.userId ? us.get(r.userId) ?? null : null }));
  }
  /** ManualProvider: an admin gives a plan (support, staff, partners). `days` empty = no end. */
  @Post('grant') async grant(@Me() me: AuthUser, @Body() b: { email: string; plan?: string; days?: number | null; note?: string } = {} as any) {
    need(b, 'email');
    const u = await this.db.user.findUnique({ where: { email: b.email.trim().toLowerCase() } });
    if (!u) throw new NotFoundException('No user with that email');
    const plan = await this.db.planDef.findUnique({ where: { code: b.plan ?? 'PREMIUM_MONTHLY' } });
    if (!plan) throw new BadRequestException('Unknown plan');
    const days = b.days == null || (b.days as any) === '' ? null : Number(b.days);
    const s = await this.db.subscription.create({ data: { userId: u.id, planCode: plan.code, provider: 'MANUAL', status: 'ACTIVE', endsAt: days ? new Date(Date.now() + days * 86_400_000) : null, meta: { by: me.id, note: b.note ?? '' } } });
    await this.b.refresh(u.id);
    await this.audit(me.id, 'subscription.grant', 'user', u.id, { plan: plan.code, days, note: b.note });
    return s;
  }
  @Post('subscriptions/:id/revoke') async revoke(@Me() me: AuthUser, @Param('id') id: string, @Body() b: { reason?: string } = {}) {
    const s = await this.db.subscription.findUnique({ where: { id } });
    if (!s) throw new NotFoundException();
    if (['GOOGLE_PLAY', 'APP_STORE'].includes(s.provider)) throw new BadRequestException('Store subscriptions end through a refund in the store');
    const row = await this.db.subscription.update({ where: { id }, data: { status: 'REVOKED', endsAt: new Date() } });
    await this.b.refreshSub(s);
    await this.audit(me.id, 'subscription.revoke', 'subscription', id, { reason: b.reason });
    return row;
  }

  @Get('orgs') async orgs() {
    const orgs = await this.db.organization.findMany({ orderBy: { createdAt: 'desc' } });
    const used = await this.db.orgSeat.groupBy({ by: ['orgId'], where: { status: 'ACTIVE' }, _count: true });
    const due = await this.db.orgInvoice.groupBy({ by: ['orgId'], where: { status: 'DUE' }, _sum: { total: true } });
    return orgs.map((o) => ({ ...o, used: used.find((u) => u.orgId === o.id)?._count ?? 0, due: due.find((d) => d.orgId === o.id)?._sum.total ?? 0 }));
  }
  @Get('orgs/:id') async org(@Param('id') id: string) {
    const org = await this.db.organization.findUnique({ where: { id } });
    if (!org) throw new NotFoundException();
    const [invoices, admins, used, stats] = await Promise.all([
      this.db.orgInvoice.findMany({ where: { orgId: id }, orderBy: { issuedAt: 'desc' } }),
      this.db.orgSeat.findMany({ where: { orgId: id, role: 'ADMIN', status: 'ACTIVE' } }),
      this.db.orgSeat.count({ where: { orgId: id, status: 'ACTIVE' } }), this.o.stats(id, todayStr()),
    ]);
    const adminUsers = await this.db.user.findMany({ where: { id: { in: admins.map((a) => a.userId) } }, select: { name: true, email: true } });
    return { org, invoices, admins: adminUsers, used, report: orgAggregates(stats) };
  }
  @Post('orgs') async createOrg(@Me() me: AuthUser, @Body() b: Record<string, any> = {}) {
    need(b, 'name', 'adminEmail');
    const admin = await this.db.user.findUnique({ where: { email: String(b.adminEmail).trim().toLowerCase() } });
    if (!admin) throw new BadRequestException('The admin must have a DayScore account first');
    let code = orgCode();
    while (await this.db.organization.findUnique({ where: { code } })) code = orgCode();
    const org = await this.db.organization.create({ data: {
      name: String(b.name).trim(), kind: ORG_KINDS.includes(b.kind) ? b.kind : 'OTHER', code, seats: Math.max(1, Number(b.seats ?? 10)), seatPriceBdt: Math.max(0, Number(b.seatPriceBdt ?? 100)),
      vatPct: Math.max(0, Number(b.vatPct ?? 15)), vatNo: String(b.vatNo ?? ''), address: String(b.address ?? ''), contactEmail: String(b.contactEmail ?? admin.email), createdById: me.id,
      status: b.months ? 'PAUSED' : 'ACTIVE', endsAt: b.trialDays ? new Date(Date.now() + Number(b.trialDays) * 86_400_000) : null,
    } });
    await this.db.orgSeat.create({ data: { orgId: org.id, userId: admin.id, role: 'ADMIN' } });
    if (b.months) await this.o.newInvoice(org, { months: Number(b.months) });
    await this.b.refreshOrg(org.id);
    await this.audit(me.id, 'org.create', 'org', org.id, org);
    return org;
  }
  @Patch('orgs/:id') async patchOrg(@Me() me: AuthUser, @Param('id') id: string, @Body() b: Record<string, any> = {}) {
    const d = pick(b, ['name', 'kind', 'seats', 'seatPriceBdt', 'vatPct', 'vatNo', 'address', 'contactEmail', 'status', 'endsAt']) as any;
    if (d.seats != null) { d.seats = Number(d.seats); const used = await this.db.orgSeat.count({ where: { orgId: id, status: 'ACTIVE' } }); if (d.seats < used) throw new BadRequestException(`${used} seats are in use`); }
    if (d.status && !['ACTIVE', 'PAUSED', 'ENDED'].includes(d.status)) throw new BadRequestException('Bad status');
    if (typeof d.endsAt === 'string') d.endsAt = d.endsAt ? new Date(d.endsAt) : null;
    for (const k of ['seatPriceBdt', 'vatPct']) if (d[k] != null) d[k] = Number(d[k]);
    const org = await this.db.organization.update({ where: { id }, data: d });
    await this.b.refreshOrg(id);
    await this.audit(me.id, 'org.update', 'org', id, d);
    return org;
  }
  @Post('orgs/:id/invoices') async invoice(@Me() me: AuthUser, @Param('id') id: string, @Body() b: { seats?: number; months?: number; note?: string } = {}) {
    const org = await this.db.organization.findUnique({ where: { id } });
    if (!org) throw new NotFoundException();
    const inv = await this.o.newInvoice(org, b);
    await this.audit(me.id, 'invoice.create', 'org', id, inv);
    return inv;
  }
  /** Bank transfer or cheque: the finance admin marks it paid. */
  @Post('invoices/:id/paid') async invoicePaid(@Me() me: AuthUser, @Param('id') id: string, @Body() b: { note?: string } = {}) {
    await this.b.invoicePaid(id, null);
    if (b.note) await this.db.orgInvoice.update({ where: { id }, data: { note: b.note } });
    await this.audit(me.id, 'invoice.paid', 'invoice', id, b);
    return this.db.orgInvoice.findUnique({ where: { id } });
  }
  @Post('invoices/:id/void') async invoiceVoid(@Me() me: AuthUser, @Param('id') id: string) {
    const inv = await this.db.orgInvoice.findUnique({ where: { id } });
    if (!inv || inv.status !== 'DUE') throw new BadRequestException('Only due invoices can be voided');
    await this.audit(me.id, 'invoice.void', 'invoice', id);
    return this.db.orgInvoice.update({ where: { id }, data: { status: 'VOID' } });
  }
  @Get('orgs/:id/seats.csv') async csv(@Param('id') id: string, @Res() res: Response) {
    const org = await this.db.organization.findUnique({ where: { id } });
    if (!org) throw new NotFoundException();
    res.type('text/csv; charset=utf-8').setHeader('content-disposition', `attachment; filename="${org.code}-seats.csv"`);
    res.send(await this.o.csv(id));
  }
}

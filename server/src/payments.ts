/**
 * M33 payment providers. One `PaymentProvider` interface for the web gateways (bKash, Nagad, SSLCommerz) plus the
 * Manual provider for admin grants, and store verifiers for Google Play and the App Store. Every key comes from the
 * admin's Integrations page (owner rule): `ctx.values` is the decrypted config, `ctx.mode` picks sandbox or live hosts.
 * Nothing here trusts what the browser or the app says: each result is re-checked with the provider's server.
 */
import { constants, createSign, privateDecrypt, publicEncrypt, randomBytes, sign as edSign } from 'node:crypto';

export type Ctx = { mode: string; values: Record<string, string> };
export type PayIn = { id: string; amount: number; currency: string; externalId?: string | null; trxId?: string | null };
export type Buyer = { name: string; email: string; phone?: string | null };
export type Verified = { status: 'PAID' | 'FAILED' | 'CANCELED' | 'PENDING'; trxId?: string; amount?: number; reason?: string; raw?: unknown };
export type Refunded = { ok: boolean; ref?: string; reason?: string; manual?: boolean };

export interface PaymentProvider {
  id: string;
  integration: string | null;
  create(p: PayIn, callback: string, buyer: Buyer, ctx: Ctx): Promise<{ url: string; externalId?: string }>;
  verify(p: PayIn, query: Record<string, string>, ctx: Ctx): Promise<Verified>;
  refund(p: PayIn, amount: number, reason: string, ctx: Ctx): Promise<Refunded>;
}

const live = (ctx: Ctx) => ctx.mode === 'LIVE';
async function json(r: Response) { const t = await r.text(); try { return JSON.parse(t); } catch { return { raw: t.slice(0, 300) }; } }

// ---- bKash Tokenized Checkout (URL based, mode 0011) -------------------------------------------------------------
const bkHost = (ctx: Ctx) => (live(ctx) ? 'https://tokenized.pay.bka.sh/v1.2.0-beta' : 'https://tokenized.sandbox.bka.sh/v1.2.0-beta');
const bkTokens = new Map<string, { token: string; at: number }>();
async function bkToken(ctx: Ctx) {
  const k = `${ctx.mode}:${ctx.values.appKey}`;
  const hit = bkTokens.get(k);
  if (hit && Date.now() - hit.at < 50 * 60_000) return hit.token;
  const r = await fetch(`${bkHost(ctx)}/tokenized/checkout/token/grant`, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json', username: ctx.values.username, password: ctx.values.password }, body: JSON.stringify({ app_key: ctx.values.appKey, app_secret: ctx.values.appSecret }) });
  const j = await json(r);
  if (!j.id_token) throw new Error(`bKash token: ${j.statusMessage ?? j.msg ?? r.status}`);
  bkTokens.set(k, { token: j.id_token, at: Date.now() });
  return j.id_token as string;
}
async function bkPost(ctx: Ctx, path: string, body: unknown) {
  const r = await fetch(`${bkHost(ctx)}${path}`, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json', authorization: await bkToken(ctx), 'x-app-key': ctx.values.appKey }, body: JSON.stringify(body) });
  return json(r);
}
export const bkash: PaymentProvider = {
  id: 'BKASH', integration: 'bkash',
  async create(p, callback, buyer, ctx) {
    const j = await bkPost(ctx, '/tokenized/checkout/create', { mode: '0011', payerReference: (buyer.phone ?? '').replace(/\D/g, '').slice(-11) || p.id.slice(-10), callbackURL: callback, amount: String(p.amount), currency: 'BDT', intent: 'sale', merchantInvoiceNumber: p.id });
    if (!j.bkashURL || !j.paymentID) throw new Error(`bKash: ${j.statusMessage ?? j.errorMessage ?? 'could not start the payment'}`);
    return { url: j.bkashURL, externalId: j.paymentID };
  },
  async verify(p, q, ctx) {
    if (q.status && q.status !== 'success') return { status: q.status === 'cancel' ? 'CANCELED' : 'FAILED', reason: `bKash ${q.status}` };
    const id = p.externalId ?? q.paymentID;
    if (!id || (q.paymentID && q.paymentID !== p.externalId)) return { status: 'FAILED', reason: 'payment id mismatch' };
    let j = await bkPost(ctx, '/tokenized/checkout/execute', { paymentID: id });
    // Already executed (or a network retry): ask for the status instead.
    if (j.transactionStatus !== 'Completed') { const s = await bkPost(ctx, '/tokenized/checkout/payment/status', { paymentID: id }); if (s.transactionStatus) j = s; }
    if (j.transactionStatus === 'Completed' && j.merchantInvoiceNumber && j.merchantInvoiceNumber !== p.id) return { status: 'FAILED', reason: 'invoice mismatch', raw: j };
    if (j.transactionStatus === 'Completed') return { status: 'PAID', trxId: j.trxID, amount: Math.round(Number(j.amount)), raw: { trxID: j.trxID, amount: j.amount } };
    if (j.transactionStatus === 'Initiated') return { status: 'PENDING' };
    return { status: 'FAILED', reason: j.statusMessage ?? j.errorMessage ?? j.transactionStatus ?? 'not completed' };
  },
  async refund(p, amount, reason, ctx) {
    const j = await bkPost(ctx, '/tokenized/checkout/payment/refund', { paymentID: p.externalId, trxID: p.trxId, amount: String(amount), sku: 'dayscore-premium', reason: (reason || 'refund').slice(0, 250) });
    return j.transactionStatus === 'Completed' ? { ok: true, ref: j.refundTrxID } : { ok: false, reason: j.statusMessage ?? j.errorMessage ?? 'refund failed' };
  },
};

// ---- SSLCommerz (cards, banks, other wallets) ---------------------------------------------------------------------
const sslHost = (ctx: Ctx) => (live(ctx) ? 'https://securepay.sslcommerz.com' : 'https://sandbox.sslcommerz.com');
async function sslValidate(valId: string, ctx: Ctx) {
  const u = `${sslHost(ctx)}/validator/api/validationserverAPI.php?val_id=${encodeURIComponent(valId)}&store_id=${encodeURIComponent(ctx.values.storeId)}&store_passwd=${encodeURIComponent(ctx.values.storePassword)}&v=1&format=json`;
  return json(await fetch(u));
}
export const sslcommerz: PaymentProvider = {
  id: 'SSLCOMMERZ', integration: 'sslcommerz',
  async create(p, callback, buyer, ctx) {
    const f = new URLSearchParams({
      store_id: ctx.values.storeId, store_passwd: ctx.values.storePassword, total_amount: String(p.amount), currency: p.currency || 'BDT', tran_id: p.id,
      success_url: `${callback}?r=success`, fail_url: `${callback}?r=fail`, cancel_url: `${callback}?r=cancel`, ipn_url: `${callback}?r=ipn`,
      cus_name: buyer.name || 'DayScore user', cus_email: buyer.email, cus_add1: 'Bangladesh', cus_city: 'Dhaka', cus_country: 'Bangladesh', cus_phone: buyer.phone || '01700000000',
      shipping_method: 'NO', num_of_item: '1', product_name: 'DayScore Premium', product_category: 'Subscription', product_profile: 'non-physical-goods',
    });
    const j = await json(await fetch(`${sslHost(ctx)}/gwprocess/v4/api.php`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: f }));
    if (j.status !== 'SUCCESS' || !j.GatewayPageURL) throw new Error(`SSLCommerz: ${j.failedreason ?? 'could not start the payment'}`);
    return { url: j.GatewayPageURL, externalId: j.sessionkey };
  },
  async verify(p, q, ctx) {
    if (q.r === 'cancel') return { status: 'CANCELED' };
    if (!q.val_id) return { status: q.r === 'fail' ? 'FAILED' : 'PENDING', reason: q.error ?? 'no validation id' };
    const j = await sslValidate(q.val_id, ctx);
    if (!['VALID', 'VALIDATED'].includes(j.status)) return { status: 'FAILED', reason: `SSLCommerz ${j.status ?? 'invalid'}` };
    if (j.tran_id !== p.id) return { status: 'FAILED', reason: 'transaction mismatch' };
    if ((j.currency_type ?? j.currency) && (j.currency_type ?? j.currency) !== (p.currency || 'BDT')) return { status: 'FAILED', reason: 'currency mismatch' };
    return { status: 'PAID', trxId: j.bank_tran_id, amount: Math.round(Number(j.currency_amount ?? j.amount)), raw: { val_id: q.val_id, bank_tran_id: j.bank_tran_id, card_type: j.card_type, amount: j.amount } };
  },
  async refund(p, amount, reason, ctx) {
    const u = `${sslHost(ctx)}/validator/api/merchantTransIDvalidationAPI.php?bank_tran_id=${encodeURIComponent(p.trxId ?? '')}&refund_amount=${amount}&refund_remarks=${encodeURIComponent((reason || 'refund').slice(0, 200))}&refe_id=${encodeURIComponent(p.id)}&store_id=${encodeURIComponent(ctx.values.storeId)}&store_passwd=${encodeURIComponent(ctx.values.storePassword)}&v=1&format=json`;
    const j = await json(await fetch(u));
    return j.APIConnect === 'DONE' && j.status === 'success' ? { ok: true, ref: j.refund_ref_id } : { ok: false, reason: j.errorReason ?? j.status ?? 'refund failed' };
  },
};

// ---- Nagad (merchant API v-0.2.0: RSA-encrypted, signed sensitive data) ------------------------------------------
const ngBase = (ctx: Ctx) => (live(ctx) ? 'https://api.mynagad.com/api/dfs' : 'http://sandbox.mynagad.com:10080/remote-payment-gateway-1.0/api/dfs');
export function pem(k: string, kind: 'PUBLIC' | 'PRIVATE') {
  const s = (k ?? '').trim();
  if (s.includes('-----BEGIN')) return s;
  const body = s.replace(/\s+/g, '').match(/.{1,64}/g)?.join('\n') ?? '';
  return `-----BEGIN ${kind} KEY-----\n${body}\n-----END ${kind} KEY-----`;
}
const dhakaStamp = (d = new Date()) => new Date(d.getTime() + 6 * 3_600_000).toISOString().replace(/[-:T]/g, '').slice(0, 14);
function ngSeal(data: unknown, ctx: Ctx) {
  const s = JSON.stringify(data);
  const sensitiveData = publicEncrypt({ key: pem(ctx.values.nagadPublicKey, 'PUBLIC'), padding: constants.RSA_PKCS1_PADDING }, Buffer.from(s)).toString('base64');
  const signature = createSign('sha256').update(s).sign(pem(ctx.values.merchantPrivateKey, 'PRIVATE'), 'base64');
  return { sensitiveData, signature };
}
const ngHeaders = { 'content-type': 'application/json', 'X-KM-Api-Version': 'v-0.2.0', 'X-KM-IP-V4': '127.0.0.1', 'X-KM-Client-Type': 'PC_WEB' };
export const nagad: PaymentProvider = {
  id: 'NAGAD', integration: 'nagad',
  async create(p, callback, _buyer, ctx) {
    const m = ctx.values.merchantId; const now = dhakaStamp();
    const init = await json(await fetch(`${ngBase(ctx)}/check-out/initialize/${m}/${p.id}`, { method: 'POST', headers: ngHeaders,
      body: JSON.stringify({ accountNumber: ctx.values.merchantNumber || undefined, dateTime: now, ...ngSeal({ merchantId: m, datetime: now, orderId: p.id, challenge: randomBytes(20).toString('hex') }, ctx) }) }));
    if (!init.sensitiveData) throw new Error(`Nagad: ${init.message ?? init.reason ?? 'could not start the payment'}`);
    const d = JSON.parse(privateDecrypt({ key: pem(ctx.values.merchantPrivateKey, 'PRIVATE'), padding: constants.RSA_PKCS1_PADDING }, Buffer.from(init.sensitiveData, 'base64')).toString());
    const done = await json(await fetch(`${ngBase(ctx)}/check-out/complete/${d.paymentReferenceId}`, { method: 'POST', headers: ngHeaders,
      body: JSON.stringify({ ...ngSeal({ merchantId: m, orderId: p.id, currencyCode: '050', amount: String(p.amount), challenge: d.challenge }, ctx), merchantCallbackURL: callback }) }));
    if (done.status !== 'Success' || !done.callBackUrl) throw new Error(`Nagad: ${done.message ?? done.reason ?? 'could not start the payment'}`);
    return { url: done.callBackUrl, externalId: d.paymentReferenceId };
  },
  async verify(p, q, ctx) {
    if (q.status && q.status !== 'Success') return { status: q.status === 'Aborted' ? 'CANCELED' : 'FAILED', reason: `Nagad ${q.status}` };
    const ref = q.payment_ref_id ?? p.externalId;
    if (!ref) return { status: 'PENDING' };
    const j = await json(await fetch(`${ngBase(ctx)}/verify/payment/${encodeURIComponent(ref)}`, { headers: ngHeaders }));
    if (j.orderId && j.orderId !== p.id) return { status: 'FAILED', reason: 'order mismatch' };
    if (j.status === 'Success') return { status: 'PAID', trxId: j.issuerPaymentRefNo ?? ref, amount: Math.round(Number(j.amount)), raw: { issuerPaymentRefNo: j.issuerPaymentRefNo, amount: j.amount } };
    return { status: j.status === 'Aborted' || j.status === 'Cancelled' ? 'CANCELED' : 'FAILED', reason: j.message ?? j.status ?? 'not paid' };
  },
  async refund() { return { ok: false, manual: true, reason: 'Nagad refunds are made from the Nagad merchant panel; log it here.' }; },
};

/** Admin-granted plans (Phase 1's ManualProvider): no money moves here, so refunds are logged only. */
export const manual: PaymentProvider = {
  id: 'MANUAL', integration: null,
  async create() { throw new Error('Manual plans are granted by an admin'); },
  async verify() { return { status: 'PAID' }; },
  async refund() { return { ok: false, manual: true, reason: 'Manual grant: log the refund here.' }; },
};

export const GATEWAYS: Record<string, PaymentProvider> = { bkash, nagad, sslcommerz };
export const PROVIDERS: Record<string, PaymentProvider> = { BKASH: bkash, NAGAD: nagad, SSLCOMMERZ: sslcommerz, MANUAL: manual };

// ---- Google Play Developer API -----------------------------------------------------------------------------------
const b64u = (b: Buffer | string) => Buffer.from(b).toString('base64url');
const gTokens = new Map<string, { token: string; at: number }>();
export async function googleToken(ctx: Ctx) {
  const sa = JSON.parse(ctx.values.serviceAccountJson || '{}');
  if (!sa.client_email || !sa.private_key) throw new Error('Service account JSON needs client_email and private_key');
  const hit = gTokens.get(sa.client_email);
  if (hit && Date.now() - hit.at < 50 * 60_000) return hit.token;
  const iat = Math.floor(Date.now() / 1000);
  const head = b64u(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const body = b64u(JSON.stringify({ iss: sa.client_email, scope: 'https://www.googleapis.com/auth/androidpublisher', aud: sa.token_uri || 'https://oauth2.googleapis.com/token', iat, exp: iat + 3600 }));
  const sig = createSign('RSA-SHA256').update(`${head}.${body}`).sign(sa.private_key, 'base64url');
  const r = await fetch(sa.token_uri || 'https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${head}.${body}.${sig}` }) });
  const j = await json(r);
  if (!j.access_token) throw new Error(`Google sign-in: ${j.error_description ?? j.error ?? r.status}`);
  gTokens.set(sa.client_email, { token: j.access_token, at: Date.now() });
  return j.access_token as string;
}
const AP = 'https://androidpublisher.googleapis.com/androidpublisher/v3/applications';
export type PlaySub = { subscriptionState: string; lineItems?: { productId: string; expiryTime?: string; autoRenewingPlan?: { autoRenewEnabled?: boolean } }[]; acknowledgementState?: string; latestOrderId?: string; linkedPurchaseToken?: string; testPurchase?: unknown; externalAccountIdentifiers?: { obfuscatedExternalAccountId?: string } };
export async function playGet(token: string, ctx: Ctx): Promise<PlaySub> {
  const r = await fetch(`${AP}/${encodeURIComponent(ctx.values.packageName)}/purchases/subscriptionsv2/tokens/${encodeURIComponent(token)}`, { headers: { authorization: `Bearer ${await googleToken(ctx)}` } });
  const j = await json(r);
  if (!r.ok) throw new Error(`Google Play: ${j.error?.message ?? r.status}`);
  return j;
}
export async function playAck(productId: string, token: string, ctx: Ctx) {
  await fetch(`${AP}/${encodeURIComponent(ctx.values.packageName)}/purchases/subscriptions/${encodeURIComponent(productId)}/tokens/${encodeURIComponent(token)}:acknowledge`, { method: 'POST', headers: { authorization: `Bearer ${await googleToken(ctx)}`, 'content-type': 'application/json' }, body: '{}' });
}
export async function playRefund(orderId: string, ctx: Ctx): Promise<Refunded> {
  const r = await fetch(`${AP}/${encodeURIComponent(ctx.values.packageName)}/orders/${encodeURIComponent(orderId)}:refund?revoke=true`, { method: 'POST', headers: { authorization: `Bearer ${await googleToken(ctx)}` } });
  if (r.ok) return { ok: true, ref: orderId };
  const j = await json(r);
  return { ok: false, reason: j.error?.message ?? `Google Play ${r.status}` };
}

// ---- App Store Server API ----------------------------------------------------------------------------------------
function appleJwt(ctx: Ctx) {
  const iat = Math.floor(Date.now() / 1000);
  const head = b64u(JSON.stringify({ alg: 'ES256', kid: ctx.values.keyId, typ: 'JWT' }));
  const body = b64u(JSON.stringify({ iss: ctx.values.issuerId, iat, exp: iat + 1800, aud: 'appstoreconnect-v1', bid: ctx.values.bundleId }));
  const sig = edSign('sha256', Buffer.from(`${head}.${body}`), { key: pem(ctx.values.privateKey, 'PRIVATE'), dsaEncoding: 'ieee-p1363' }).toString('base64url');
  return `${head}.${body}.${sig}`;
}
/** Payload of a JWS from Apple's own API over TLS (we never trust a JWS that only the app sent). */
export const jwsPayload = (jws: string) => { try { return JSON.parse(Buffer.from(jws.split('.')[1] ?? '', 'base64url').toString()); } catch { return {}; } };
export async function appleStatus(transactionId: string, ctx: Ctx) {
  const host = live(ctx) ? 'https://api.storekit.itunes.apple.com' : 'https://api.storekit-sandbox.itunes.apple.com';
  const r = await fetch(`${host}/inApps/v1/subscriptions/${encodeURIComponent(transactionId)}`, { headers: { authorization: `Bearer ${appleJwt(ctx)}` } });
  const j = await json(r);
  if (!r.ok) throw new Error(`App Store: ${j.errorMessage ?? r.status}`);
  const last = (j.data ?? []).flatMap((g: any) => g.lastTransactions ?? [])[0];
  if (!last) throw new Error('App Store: no subscription for this transaction');
  const tx = jwsPayload(last.signedTransactionInfo);
  const rn = jwsPayload(last.signedRenewalInfo ?? '');
  if (ctx.values.bundleId && tx.bundleId && tx.bundleId !== ctx.values.bundleId) throw new Error('App Store: wrong app');
  return { status: Number(last.status), originalTransactionId: String(last.originalTransactionId ?? tx.originalTransactionId), productId: tx.productId as string, expiresAt: tx.expiresDate ? new Date(Number(tx.expiresDate)) : null, autoRenew: rn.autoRenewStatus === 1, env: tx.environment as string };
}

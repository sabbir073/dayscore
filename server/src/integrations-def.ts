/** Integration definitions and the at-rest encryption of their secrets (shared by Features and Integrations). */
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

export type Field = { key: string; en: string; bn: string; secret?: boolean; textarea?: boolean; hint?: string };
export type IntegrationDef = { id: string; en: string; bn: string; group: string; features: string[]; fields: Field[]; required: string[]; help: string };

export const INTEGRATIONS: IntegrationDef[] = [
  { id: 'bkash', en: 'bKash payments', bn: 'বিকাশ পেমেন্ট', group: 'PAYMENTS', features: ['monetization.gateways', 'monetization.gateways.bkash'], required: ['appKey', 'appSecret', 'username', 'password'],
    help: 'bKash Tokenized Checkout merchant credentials. Sandbox mode uses the bKash sandbox host.',
    fields: [{ key: 'appKey', en: 'App key', bn: 'অ্যাপ কী' }, { key: 'appSecret', en: 'App secret', bn: 'অ্যাপ সিক্রেট', secret: true }, { key: 'username', en: 'Username', bn: 'ইউজারনেম' }, { key: 'password', en: 'Password', bn: 'পাসওয়ার্ড', secret: true }] },
  { id: 'nagad', en: 'Nagad payments', bn: 'নগদ পেমেন্ট', group: 'PAYMENTS', features: ['monetization.gateways', 'monetization.gateways.nagad'], required: ['merchantId', 'merchantPrivateKey', 'nagadPublicKey'],
    help: 'Nagad merchant id, your merchant private key and Nagad\'s public key (PEM).',
    fields: [{ key: 'merchantId', en: 'Merchant id', bn: 'মার্চেন্ট আইডি' }, { key: 'merchantNumber', en: 'Merchant number', bn: 'মার্চেন্ট নম্বর' }, { key: 'merchantPrivateKey', en: 'Merchant private key (PEM)', bn: 'মার্চেন্ট প্রাইভেট কী', secret: true, textarea: true }, { key: 'nagadPublicKey', en: 'Nagad public key (PEM)', bn: 'নগদ পাবলিক কী', textarea: true }] },
  { id: 'sslcommerz', en: 'SSLCommerz (cards and banks)', bn: 'SSLCommerz (কার্ড ও ব্যাংক)', group: 'PAYMENTS', features: ['monetization.gateways', 'monetization.gateways.sslcommerz'], required: ['storeId', 'storePassword'],
    help: 'Store id and store password from SSLCommerz. Sandbox mode uses sandbox.sslcommerz.com.',
    fields: [{ key: 'storeId', en: 'Store id', bn: 'স্টোর আইডি' }, { key: 'storePassword', en: 'Store password', bn: 'স্টোর পাসওয়ার্ড', secret: true }] },
  { id: 'googlePlay', en: 'Google Play Billing', bn: 'গুগল প্লে বিলিং', group: 'STORES', features: ['monetization.playBilling'], required: ['packageName', 'serviceAccountJson'],
    help: 'Package name and a Google Cloud service-account JSON with access to the Play Developer API. Product ids must match the plans.',
    fields: [{ key: 'packageName', en: 'Package name', bn: 'প্যাকেজ নাম', hint: 'app.dayscore' }, { key: 'serviceAccountJson', en: 'Service account JSON', bn: 'সার্ভিস অ্যাকাউন্ট JSON', secret: true, textarea: true }, { key: 'monthlyProductId', en: 'Monthly product id', bn: 'মাসিক প্রোডাক্ট আইডি', hint: 'premium_monthly' }, { key: 'yearlyProductId', en: 'Yearly product id', bn: 'বার্ষিক প্রোডাক্ট আইডি', hint: 'premium_yearly' }, { key: 'familyProductId', en: 'Family product id', bn: 'ফ্যামিলি প্রোডাক্ট আইডি', hint: 'family_monthly' }, { key: 'rtdnToken', en: 'Notification token (any long random text; add ?token=<it> to the Pub/Sub push URL …/v1/billing/play/rtdn)', bn: 'নোটিফিকেশন টোকেন', secret: true }] },
  { id: 'appStore', en: 'App Store purchases', bn: 'অ্যাপ স্টোর কেনাকাটা', group: 'STORES', features: ['monetization.appStore'], required: ['bundleId', 'issuerId', 'keyId', 'privateKey'],
    help: 'App Store Connect API key (issuer id, key id, .p8 private key) for the App Store Server API.',
    fields: [{ key: 'bundleId', en: 'Bundle id', bn: 'বান্ডল আইডি', hint: 'app.dayscore' }, { key: 'issuerId', en: 'Issuer id', bn: 'ইস্যুয়ার আইডি' }, { key: 'keyId', en: 'Key id', bn: 'কী আইডি' }, { key: 'privateKey', en: 'Private key (.p8)', bn: 'প্রাইভেট কী (.p8)', secret: true, textarea: true }] },
  { id: 'admob', en: 'AdMob', bn: 'অ্যাডমব', group: 'ADS', features: ['monetization.ads'], required: ['androidBanner'],
    help: 'Ad unit ids. Until they are set the app shows Google\'s test ads. The AdMob app id also goes in the app build.',
    fields: [{ key: 'androidBanner', en: 'Android banner unit', bn: 'অ্যান্ড্রয়েড ব্যানার' }, { key: 'androidRewarded', en: 'Android rewarded unit', bn: 'অ্যান্ড্রয়েড রিওয়ার্ডেড' }, { key: 'androidInterstitial', en: 'Android interstitial unit', bn: 'অ্যান্ড্রয়েড ইন্টারস্টিশিয়াল' }, { key: 'iosBanner', en: 'iOS banner unit', bn: 'আইওএস ব্যানার' }, { key: 'iosRewarded', en: 'iOS rewarded unit', bn: 'আইওএস রিওয়ার্ডেড' }] },
  { id: 'ai', en: 'AI provider', bn: 'এআই প্রোভাইডার', group: 'AI', features: ['ai.chat', 'food.photo'], required: ['apiKey'],
    help: 'Anthropic (Claude) key. Used for food photo suggestions and doctor-visit question drafts; without a key those use built-in lists and food photo stays off. Model defaults to claude-opus-5-5.',
    fields: [{ key: 'provider', en: 'Provider', bn: 'প্রোভাইডার', hint: 'anthropic' }, { key: 'model', en: 'Model', bn: 'মডেল', hint: 'claude-sonnet-5-5' }, { key: 'apiKey', en: 'API key', bn: 'API কী', secret: true }] },
  { id: 'drugData', en: 'Drug interaction database', bn: 'ওষুধের পারস্পরিক ক্রিয়ার ডেটাবেস', group: 'HEALTH', features: ['health.interactions'], required: ['apiUrl', 'apiKey', 'licence'],
    help: 'Only a licensed source. Interaction warnings stay off until this is filled. DayScore POSTs {drugs: [names]} to the API URL with "Authorization: Bearer <key>" and expects {interactions: [{drugs: [a, b], severity, description}]}; ask the provider for that adapter.',
    fields: [{ key: 'provider', en: 'Provider name', bn: 'প্রোভাইডার' }, { key: 'licence', en: 'Licence / contract ref', bn: 'লাইসেন্স' }, { key: 'apiUrl', en: 'API URL', bn: 'API URL' }, { key: 'apiKey', en: 'API key', bn: 'API কী', secret: true }] },
  { id: 'push', en: 'Push notifications (FCM)', bn: 'পুশ নোটিফিকেশন (FCM)', group: 'MESSAGING', features: [], required: ['serviceAccountJson'],
    help: 'Firebase project for push. Service-account JSON: Firebase console → Project settings → Service accounts → Generate new private key. App id, Web API key and Sender id: Project settings → General (add an Android app with package app.dayscore) and Cloud Messaging. The app starts Firebase only after all of these are saved; no rebuild is needed.',
    fields: [{ key: 'projectId', en: 'Firebase project id', bn: 'ফায়ারবেস প্রজেক্ট' }, { key: 'androidAppId', en: 'Android app id (1:…:android:…)', bn: 'অ্যান্ড্রয়েড অ্যাপ আইডি' }, { key: 'iosAppId', en: 'iOS app id (optional)', bn: 'iOS অ্যাপ আইডি (ঐচ্ছিক)' },
      { key: 'apiKey', en: 'Web API key', bn: 'ওয়েব API কী' }, { key: 'senderId', en: 'Sender id (project number)', bn: 'সেন্ডার আইডি' }, { key: 'serviceAccountJson', en: 'Service account JSON', bn: 'সার্ভিস অ্যাকাউন্ট JSON', secret: true, textarea: true }] },
  { id: 'sms', en: 'SMS (OTP)', bn: 'এসএমএস (ওটিপি)', group: 'MESSAGING', features: ['core.auth.phoneOtp'], required: ['apiUrl', 'apiKey'],
    help: 'Bangladeshi SMS gateway for phone sign-in codes.',
    fields: [{ key: 'provider', en: 'Provider', bn: 'প্রোভাইডার' }, { key: 'apiUrl', en: 'API URL', bn: 'API URL' }, { key: 'apiKey', en: 'API key', bn: 'API কী', secret: true }, { key: 'senderId', en: 'Sender id', bn: 'সেন্ডার আইডি' }] },
  { id: 'email', en: 'Email sending', bn: 'ইমেইল পাঠানো', group: 'MESSAGING', features: ['core.auth.emailVerify'], required: ['apiKey', 'from'],
    help: 'Sends email verification and password reset codes. Provider: resend, sendgrid or brevo (an API key from that service, and a sender address on a domain verified there).',
    fields: [{ key: 'provider', en: 'Provider (resend, sendgrid or brevo)', bn: 'প্রোভাইডার (resend, sendgrid বা brevo)', hint: 'resend' }, { key: 'apiKey', en: 'API key', bn: 'API কী', secret: true }, { key: 'from', en: 'Sender address', bn: 'প্রেরকের ঠিকানা', hint: 'DayScore <no-reply@dayscore.app>' }] },
  { id: 'google', en: 'Google sign-in', bn: 'Google সাইন-ইন', group: 'AUTH', features: ['core.auth.google'], required: ['webClientId'],
    help: 'OAuth client ids from Google Cloud Console (APIs & Services > Credentials). The Web client id is required; also make an Android client with the app id app.dayscore and the SHA-1 of the release key, and an iOS client for iPhone.',
    fields: [{ key: 'webClientId', en: 'Web client id', bn: 'ওয়েব ক্লায়েন্ট আইডি', hint: '1234-abc.apps.googleusercontent.com' }, { key: 'androidClientId', en: 'Android client id', bn: 'অ্যান্ড্রয়েড ক্লায়েন্ট আইডি' }, { key: 'iosClientId', en: 'iOS client id', bn: 'আইওএস ক্লায়েন্ট আইডি' }] },
];

const KEY = createHash('sha256').update(process.env.SECRETS_KEY ?? process.env.JWT_SECRET ?? 'dayscore-dev-secrets').digest();
export function seal(v: Record<string, string>): string {
  const iv = randomBytes(12); const c = createCipheriv('aes-256-gcm', KEY, iv);
  const body = Buffer.concat([c.update(JSON.stringify(v), 'utf8'), c.final()]);
  return [iv, c.getAuthTag(), body].map((b) => b.toString('base64')).join('.');
}
export function open(s: string | null | undefined): Record<string, string> {
  if (!s) return {};
  try {
    const [iv, tag, body] = s.split('.').map((x) => Buffer.from(x, 'base64'));
    const d = createDecipheriv('aes-256-gcm', KEY, iv); d.setAuthTag(tag);
    return JSON.parse(Buffer.concat([d.update(body), d.final()]).toString('utf8'));
  } catch { return {}; }
}
export const mask = (v: string) => (v ? `••••${v.slice(-4)}` : '');


/** Features that only work once their integration is set up: until then they resolve OFF whatever their switch says. */
export const GATED: Record<string, string> = {
  'monetization.gateways.bkash': 'bkash', 'monetization.gateways.nagad': 'nagad', 'monetization.gateways.sslcommerz': 'sslcommerz',
  'monetization.playBilling': 'googlePlay', 'monetization.appStore': 'appStore', 'health.interactions': 'drugData', 'food.photo': 'ai', 'core.auth.phoneOtp': 'sms', 'core.auth.emailVerify': 'email', 'core.auth.google': 'google',
};
export function integrationReady(id: string, row: { config: unknown; secretEnc: string | null; enabled: boolean } | undefined | null) {
  const def = INTEGRATIONS.find((d) => d.id === id);
  if (!def || !row || !row.enabled) return false;
  const v = { ...((row.config as Record<string, string>) ?? {}), ...open(row.secretEnc) };
  return def.required.every((k) => !!v[k]);
}

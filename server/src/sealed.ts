import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

/** Sensitive health, cycle and child values are encrypted at rest (AES-256-GCM). */
const KEY = createHash('sha256').update(process.env.HEALTH_KEY ?? process.env.JWT_SECRET ?? 'dev-only-health-key').digest();
export const enc = (s?: string | null) => {
  if (!s) return null;
  const iv = randomBytes(12); const c = createCipheriv('aes-256-gcm', KEY, iv);
  const out = Buffer.concat([c.update(s, 'utf8'), c.final()]);
  return [iv, c.getAuthTag(), out].map((b) => b.toString('base64')).join('.');
};
export const dec = (s?: string | null) => {
  if (!s) return '';
  try { const [iv, tag, body] = s.split('.').map((x) => Buffer.from(x, 'base64')); const d = createDecipheriv('aes-256-gcm', KEY, iv); d.setAuthTag(tag); return Buffer.concat([d.update(body), d.final()]).toString('utf8'); } catch { return ''; }
};

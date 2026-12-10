/** Small client for the DayScore API. The dashboard is served from the same address as the API. */
const BASE = process.env.NEXT_PUBLIC_API_URL ?? '/v1';
const KEY = 'dayscore-admin';
export type Session = { accessToken: string; refreshToken: string; user: { id: string; name: string; email: string; role: string } };
export const ADMIN_ROLES = ['MODERATOR', 'ADMIN', 'SUPER_ADMIN', 'PRODUCT_ADMIN', 'FINANCE_ADMIN', 'REVIEWER_MEDICAL', 'REVIEWER_FAITH'];
export const REVIEWERS = ['REVIEWER_MEDICAL', 'REVIEWER_FAITH'];

export function getSession(): Session | null {
  try { return JSON.parse(localStorage.getItem(KEY) ?? 'null'); } catch { return null; }
}
function setSession(s: Session | null) {
  if (s) localStorage.setItem(KEY, JSON.stringify(s)); else localStorage.removeItem(KEY);
}
export class ApiError extends Error { constructor(public status: number, message: string) { super(message); } }

async function raw(path: string, method: string, body?: unknown, token?: string) {
  const res = await fetch(BASE + path, {
    method, headers: { ...(body !== undefined ? { 'content-type': 'application/json' } : {}), ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) throw new ApiError(res.status, Array.isArray(data?.message) ? data.message.join(', ') : data?.message ?? `Request failed (${res.status})`);
  return data;
}
let refreshing: Promise<Session | null> | null = null;
async function refresh(): Promise<Session | null> {
  const s = getSession();
  if (!s) return null;
  refreshing ??= raw('/auth/refresh', 'POST', { refreshToken: s.refreshToken })
    .then((r) => { const next = { ...s, accessToken: r.accessToken, refreshToken: r.refreshToken ?? s.refreshToken }; setSession(next); return next; })
    .catch(() => { setSession(null); return null; })
    .finally(() => { refreshing = null; });
  return refreshing;
}
export async function api<T = any>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const s = getSession();
  try { return await raw(path, method, body, s?.accessToken); } catch (e) {
    if (e instanceof ApiError && e.status === 401 && s) {
      const next = await refresh();
      if (next) return raw(path, method, body, next.accessToken);
      window.dispatchEvent(new Event('dayscore-signed-out'));
    }
    throw e;
  }
}
export async function signIn(email: string, password: string): Promise<Session> {
  const r = await raw('/auth/login', 'POST', { email, password, deviceName: 'Admin dashboard', platform: 'web' });
  if (!ADMIN_ROLES.includes(r.user.role) && r.user.role !== 'QA_TESTER') throw new ApiError(403, 'This account is not an admin account.');
  const s = { accessToken: r.accessToken, refreshToken: r.refreshToken, user: r.user };
  setSession(s);
  return s;
}
export async function signOut() {
  try { await api('/auth/logout', 'POST'); } catch { /* already signed out */ }
  setSession(null);
}

export const API_BASE = BASE;
/** Binary calls for uploads (raw body) and private images (returned as an object URL). Retries once after a token refresh. */
export async function apiBinary(path: string, method: 'GET' | 'POST', body?: Blob): Promise<Response> {
  const go = (tok?: string) => fetch(BASE + path, { method, body, headers: { ...(body ? { 'content-type': body.type || 'application/octet-stream' } : {}), ...(tok ? { authorization: `Bearer ${tok}` } : {}) } });
  let res = await go(getSession()?.accessToken);
  if (res.status === 401) { const next = await refresh(); if (next) res = await go(next.accessToken); }
  if (!res.ok) { let m = `Request failed (${res.status})`; try { m = (await res.json()).message ?? m; } catch { /* not json */ } throw new ApiError(res.status, m); }
  return res;
}

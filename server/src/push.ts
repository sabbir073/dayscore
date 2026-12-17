/**
 * Server push through Firebase Cloud Messaging (HTTP v1), used as the backup path for reminders (Master Part E.2b
 * point 4): when a phone has not refreshed its local reminder schedule for 24 hours, critical reminders (medicines,
 * prayers, pregnancy alerts) are also sent as high-priority pushes. Keys come from Admin → Integrations → Push; with no
 * keys nothing is sent and the app never starts Firebase.
 */
import { Injectable, Logger } from '@nestjs/common';
import { createSign } from 'node:crypto';
import { Db } from './db';
import { Integrations } from './integrations';

export type BackupReminder = { key: string; date: string; at: string; critical: boolean; title: string; body: string; quiet?: boolean };
const hm = (s: string) => { const m = /^(\d{1,2}):(\d{2})/.exec(s ?? ''); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };

/** True when the phone's own schedule is too old to trust (never reported counts as old). */
export function needsBackup(syncedAt: string | null | undefined, now: Date, hours = 24): boolean {
  const t = syncedAt ? Date.parse(syncedAt) : NaN;
  return !Number.isFinite(t) || now.getTime() - t > hours * 3_600_000;
}
/** Critical reminders of `date` whose time falls in (fromMin, toMin] and that were not sent yet. */
export function backupDue(list: BackupReminder[], date: string, fromMin: number, toMin: number, sent: Set<string>): BackupReminder[] {
  return list.filter((r) => { const at = hm(r.at); return r.critical && r.date === date && at != null && at > fromMin && at <= toMin && !sent.has(`${r.date}|${r.key}`); });
}
/** The signed request Google exchanges for an access token (RS256, one hour). */
export function serviceJwt(sa: { client_email: string; private_key: string }, nowSec: number): string {
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const head = b64({ alg: 'RS256', typ: 'JWT' });
  const body = b64({ iss: sa.client_email, scope: 'https://www.googleapis.com/auth/firebase.messaging', aud: 'https://oauth2.googleapis.com/token', iat: nowSec, exp: nowSec + 3600 });
  return `${head}.${body}.${createSign('RSA-SHA256').update(`${head}.${body}`).sign(sa.private_key).toString('base64url')}`;
}
/** The FCM v1 message for a reminder: a notification message, so Android shows it even when the app is not running. */
export function fcmMessage(token: string, n: { title: string; body: string; link?: string; quiet?: boolean }) {
  return { message: {
    token, notification: { title: n.title.slice(0, 120), body: n.body.slice(0, 240) }, data: { link: n.link ?? '/home' },
    android: { priority: 'HIGH', ttl: '900s', notification: { channel_id: 'task_reminders', ...(n.quiet ? {} : { default_sound: true }) } },
    apns: { headers: { 'apns-priority': '10' }, payload: { aps: n.quiet ? {} : { sound: 'default' } } },
  } };
}

@Injectable()
export class Push {
  private log = new Logger('Push');
  private access: { token: string; until: number; project: string } | null = null;
  constructor(private db: Db, private ints: Integrations) {}

  /** What the app needs to start Firebase (public client values), or ready: false when admin has not set push up. */
  async clientConfig() {
    const c = await this.ints.get('push');
    const v = c?.values ?? {};
    const projectId = v.projectId || this.account(v.serviceAccountJson)?.project_id || '';
    const ready = !!c?.ready && !!projectId && !!v.androidAppId && !!v.apiKey && !!v.senderId;
    return ready ? { ready, projectId, appId: v.androidAppId, iosAppId: v.iosAppId || null, apiKey: v.apiKey, senderId: v.senderId } : { ready: false };
  }
  private account(json?: string): { client_email: string; private_key: string; project_id?: string } | null {
    try { const o = JSON.parse(json ?? ''); return o?.client_email && o?.private_key ? o : null; } catch { return null; }
  }
  private async token(): Promise<{ token: string; project: string } | null> {
    if (this.access && this.access.until > Date.now() + 60_000) return this.access;
    const c = await this.ints.get('push');
    const sa = c?.ready ? this.account(c.values.serviceAccountJson) : null;
    const project = c?.values.projectId || sa?.project_id;
    if (!sa || !project) return null;
    const res = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: serviceJwt(sa, Math.floor(Date.now() / 1000)) }), signal: AbortSignal.timeout(10_000) });
    const j = (await res.json().catch(() => ({}))) as { access_token?: string; expires_in?: number; error_description?: string };
    if (!res.ok || !j.access_token) throw new Error(`Google did not accept the service account: ${j.error_description ?? res.status}`);
    this.access = { token: j.access_token, until: Date.now() + (j.expires_in ?? 3600) * 1000, project };
    return this.access;
  }
  async ready() { return !!(await this.ints.get('push'))?.ready; }

  /** Sends one notification to every phone of a person. A token Google no longer knows is removed. Returns how many were accepted. */
  async toUser(userId: string, n: { title: string; body: string; link?: string; quiet?: boolean }): Promise<{ sent: number; failed: number; error?: string }> {
    const sessions = await this.db.session.findMany({ where: { userId, pushToken: { not: null } }, select: { id: true, pushToken: true } });
    if (!sessions.length) return { sent: 0, failed: 0, error: 'No phone of this account has registered for push yet' };
    const a = await this.token();
    if (!a) return { sent: 0, failed: sessions.length, error: 'Push is not set up in Admin → Integrations' };
    let sent = 0, failed = 0, error: string | undefined;
    for (const s of sessions) {
      try {
        const res = await fetch(`https://fcm.googleapis.com/v1/projects/${a.project}/messages:send`, { method: 'POST', headers: { authorization: `Bearer ${a.token}`, 'content-type': 'application/json' }, body: JSON.stringify(fcmMessage(s.pushToken!, n)), signal: AbortSignal.timeout(10_000) });
        if (res.ok) { sent++; continue; }
        failed++;
        const j = (await res.json().catch(() => ({}))) as { error?: { status?: string; message?: string } };
        error = j.error?.message ?? `FCM ${res.status}`;
        if (res.status === 404 || j.error?.status === 'UNREGISTERED' || j.error?.status === 'NOT_FOUND') await this.db.session.update({ where: { id: s.id }, data: { pushToken: null } }).catch(() => undefined);
      } catch (e) { failed++; error = (e as Error).message; }
    }
    if (failed) this.log.warn(`push to ${userId}: ${failed} failed (${error})`);
    return { sent, failed, error };
  }
}

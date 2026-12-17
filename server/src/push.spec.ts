import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, createVerify } from 'node:crypto';
import { backupDue, fcmMessage, needsBackup, serviceJwt, type BackupReminder } from './push';

test('backup is needed when the phone has not synced for a day, or never', () => {
  const now = new Date('2026-12-15T12:00:00Z');
  assert.equal(needsBackup(null, now), true);
  assert.equal(needsBackup('not a date', now), true);
  assert.equal(needsBackup('2026-12-14T11:00:00Z', now), true);
  assert.equal(needsBackup('2026-12-14T13:00:00Z', now), false);
});
test('only critical reminders inside the tick, once', () => {
  const r = (key: string, at: string, critical: boolean, date = '2026-12-15'): BackupReminder => ({ key, at, critical, date, title: key, body: '' });
  const list = [r('med|main', '08:00', true), r('walk|main', '08:00', false), r('fajr|main', '07:58', true), r('med2|main', '08:01', true), r('old|main', '08:00', true, '2026-12-14')];
  const sent = new Set<string>(['2026-12-15|fajr|main']);
  assert.deepEqual(backupDue(list, '2026-12-15', 478, 480, sent).map((x) => x.key), ['med|main']);
  assert.deepEqual(backupDue(list, '2026-12-15', 476, 478, new Set()).map((x) => x.key), ['fajr|main']);
});
test('the Google sign-in request is a valid RS256 token for the messaging scope', () => {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const jwt = serviceJwt({ client_email: 'svc@example.iam.gserviceaccount.com', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }) as string }, 1_800_000_000);
  const [h, b, s] = jwt.split('.');
  const claims = JSON.parse(Buffer.from(b, 'base64url').toString());
  assert.equal(claims.scope, 'https://www.googleapis.com/auth/firebase.messaging');
  assert.equal(claims.exp - claims.iat, 3600);
  assert.ok(createVerify('RSA-SHA256').update(`${h}.${b}`).verify(publicKey, Buffer.from(s, 'base64url')));
});
test('message: high priority with a visible notification, quiet without sound', () => {
  const m = fcmMessage('tok', { title: 'Metformin', body: 'After breakfast' }).message;
  assert.equal(m.android.priority, 'HIGH');
  assert.equal(m.notification.title, 'Metformin');
  assert.equal((m.android.notification as any).default_sound, true);
  assert.equal((fcmMessage('tok', { title: 'Fajr', body: '', quiet: true }).message.android.notification as any).default_sound, undefined);
});

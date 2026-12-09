/** CI rule (Part 2.4): every route carries a feature key, every key used in code is in the registry, and the resolver behaves. */
import 'reflect-metadata';
import { strict as assert } from 'node:assert';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { AppModule } from './app.module';
import { CATEGORY_KEY, FlagRow, RES_KEY, bucket, resolveAll } from './features';
import { registry } from './seed/p3/registry';

const KEYS = new Set(registry.map((r) => r.key));

test('every API route has a feature key or an explicit exemption', () => {
  const controllers: any[] = Reflect.getMetadata('controllers', AppModule);
  const missing: string[] = []; const unknown: string[] = [];
  for (const C of controllers) {
    const classKeys: string[] | undefined = Reflect.getMetadata('feature', C);
    const exempt = Reflect.getMetadata('featureExempt', C);
    for (const name of Object.getOwnPropertyNames(C.prototype)) {
      const fn = C.prototype[name];
      if (name === 'constructor' || typeof fn !== 'function' || Reflect.getMetadata('path', fn) === undefined) continue;
      const keys: string[] | undefined = Reflect.getMetadata('feature', fn) ?? classKeys;
      if (!keys?.length && !exempt && !Reflect.getMetadata('featureExempt', fn)) missing.push(`${C.name}.${name}`);
      for (const k of keys ?? []) if (k !== 'r:name' && !KEYS.has(k)) unknown.push(`${C.name}.${name} -> ${k}`);
    }
  }
  assert.deepEqual(missing, [], `Routes without a feature key: ${missing.join(', ')}`);
  assert.deepEqual(unknown, [], `Keys not in the registry: ${unknown.join(', ')}`);
});

test('registry: >= 250 keys, parents exist, names and descriptions set', () => {
  assert.ok(registry.length >= 250, `only ${registry.length} keys`);
  for (const r of registry) {
    if (r.parentKey) assert.ok(KEYS.has(r.parentKey), `${r.key} parent ${r.parentKey} missing`);
    for (const d of r.dependsOn) assert.ok(KEYS.has(d), `${r.key} depends on unknown ${d}`);
    assert.ok(r.nameEn && r.nameBn && r.description, `${r.key} needs bn/en name and description`);
  }
  for (const k of [...Object.values(RES_KEY), ...Object.values(CATEGORY_KEY)]) assert.ok(KEYS.has(k), `code key ${k} not in registry`);
});

test('app keys used by the Flutter app are all in the registry', () => {
  const dir = join(__dirname, '..', '..', 'app', 'lib');
  const files: string[] = [];
  const walk = (d: string) => { for (const f of readdirSync(d, { withFileTypes: true })) f.isDirectory() ? walk(join(d, f.name)) : f.name.endsWith('.dart') && files.push(join(d, f.name)); };
  try { walk(dir); } catch { return; }
  const bad: string[] = [];
  for (const f of files) for (const m of readFileSync(f, 'utf8').matchAll(/(?:feat|on|gate|keyFor)\(\s*'([a-z]+\.[A-Za-z.]+)'/g)) if (!KEYS.has(m[1])) bad.push(`${f.split('/lib/')[1]}: ${m[1]}`);
  assert.deepEqual(bad, [], `App uses unknown keys: ${bad.join(', ')}`);
});

// ---- resolver ----
const row = (key: string, o: Partial<FlagRow> = {}): FlagRow => ({
  key, parentKey: null, level: 'FEATURE', state: 'ON', tier: 'ALL', rolloutPercent: 100, targeting: null, schedule: null, offBehavior: 'HIDE', isCore: false, killSwitch: false,
  dependsOn: [], testers: [], legacyKey: null, enabled: true, nameEn: key, nameBn: key, description: '', phase: 1, requiresTwoPersonApproval: false, updatedAt: new Date(), updatedBy: null, reason: null, ...o,
});
const map = (...rs: FlagRow[]) => new Map(rs.map((r) => [r.key, r]));
const U = { id: 'u1', role: 'USER', plan: 'FREE', platform: 'android', appVersion: '1.2.0', country: 'BD', locale: 'bn' };

test('parent off hides children; turning it back on restores each child to its own state', () => {
  const rows = map(row('area.faith', { state: 'OFF' }), row('faith.quran', { parentKey: 'area.faith' }), row('faith.quran.hifz', { parentKey: 'faith.quran', state: 'OFF' }));
  let m = resolveAll(rows, U);
  assert.equal(m['faith.quran'], 'OFF'); assert.equal(m['faith.quran.hifz'], 'OFF');
  rows.get('area.faith')!.state = 'ON';
  m = resolveAll(rows, U);
  assert.equal(m['faith.quran'], 'ON'); assert.equal(m['faith.quran.hifz'], 'OFF');
});
test('dependencies: off dependency hides the dependent', () => {
  const m = resolveAll(map(row('money.budgets', { state: 'OFF' }), row('home.bazarPlanner', { dependsOn: ['money.budgets'] })), U);
  assert.equal(m['home.bazarPlanner'], 'OFF');
});
test('kill switch ignores everything', () => {
  const m = resolveAll(map(row('x.y', { killSwitch: true, offBehavior: 'READ_ONLY' })), { ...U, role: 'SUPER_ADMIN' });
  assert.equal(m['x.y'], 'OFF');
});
test('off behaviours: coming soon and read-only', () => {
  const m = resolveAll(map(row('a.b', { state: 'OFF', offBehavior: 'SHOW_COMING_SOON' }), row('a.c', { state: 'OFF', offBehavior: 'READ_ONLY' })), U);
  assert.equal(m['a.b'], 'SOON'); assert.equal(m['a.c'], 'RO');
});
test('beta only for testers, internal only for staff', () => {
  const rows = map(row('b.t', { state: 'BETA', testers: ['u2'] }), row('i.s', { state: 'INTERNAL' }));
  assert.equal(resolveAll(rows, U)['b.t'], 'OFF');
  assert.equal(resolveAll(rows, { ...U, id: 'u2' })['b.t'], 'ON');
  assert.equal(resolveAll(rows, U)['i.s'], 'OFF');
  assert.equal(resolveAll(rows, { ...U, role: 'ADMIN' })['i.s'], 'ON');
});
test('rollout is stable per user and roughly matches the percent', () => {
  const rows = map(row('r.o', { rolloutPercent: 30 }));
  let on = 0;
  for (let i = 0; i < 2000; i++) if (resolveAll(rows, { ...U, id: `user${i}` })['r.o'] === 'ON') on++;
  assert.ok(on > 480 && on < 720, `on=${on}`);
  assert.equal(resolveAll(rows, { ...U, id: 'user7' })['r.o'], resolveAll(rows, { ...U, id: 'user7' })['r.o']);
  assert.equal(bucket('a', 'b'), bucket('a', 'b'));
});
test('targeting by platform, version, religion', () => {
  const rows = map(row('t.p', { targeting: { platforms: ['ios'] } }), row('t.v', { targeting: { minAppVersion: '1.3.0' } }), row('t.r', { targeting: { religions: ['ISLAM'] } }));
  const m = resolveAll(rows, { ...U, religion: 'HINDUISM' });
  assert.equal(m['t.p'], 'OFF'); assert.equal(m['t.v'], 'OFF'); assert.equal(m['t.r'], 'OFF');
  const m2 = resolveAll(rows, { ...U, platform: 'ios', appVersion: '1.4.0', religion: 'ISLAM' });
  assert.equal(m2['t.p'], 'ON'); assert.equal(m2['t.v'], 'ON'); assert.equal(m2['t.r'], 'ON');
});
test('schedule window and festival schedule', () => {
  const rows = map(row('s.w', { schedule: { from: '2026-03-01', to: '2026-03-14' } }), row('s.f', { schedule: { festival: 'ramadan' } }));
  const fest = new Map([['ramadan', { date: new Date('2027-02-08'), endDate: new Date('2027-03-09') }]]);
  assert.equal(resolveAll(rows, U, new Date('2026-03-05'), fest)['s.w'], 'ON');
  assert.equal(resolveAll(rows, U, new Date('2026-03-20'), fest)['s.w'], 'OFF');
  assert.equal(resolveAll(rows, U, new Date('2027-02-20'), fest)['s.f'], 'ON');
  assert.equal(resolveAll(rows, U, new Date('2027-04-20'), fest)['s.f'], 'OFF');
});
test('tier: premium-only is LOCKED for free users, ON for premium and family plan', () => {
  const rows = map(row('p.o', { tier: 'PREMIUM_ONLY' }), row('f.p', { tier: 'FAMILY_PLAN' }));
  assert.equal(resolveAll(rows, U)['p.o'], 'LOCKED');
  assert.equal(resolveAll(rows, { ...U, plan: 'PREMIUM' })['p.o'], 'ON');
  assert.equal(resolveAll(rows, { ...U, family: true })['f.p'], 'ON');
});

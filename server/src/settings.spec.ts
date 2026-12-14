/** admin:coverage (Master L.2): every setting the code reads has an editor, and every pointer-tip key exists in the app. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { SETTINGS, shapeError } from './settings-registry';
import { PAGES } from './ui-keys';

const src = join(__dirname, '..', 'src');
const files = (dir: string, ext: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name), ext) : e.name.endsWith(ext) ? [join(dir, e.name)] : []));

test('every AppConfig key the server reads is in the settings registry', { skip: !existsSync(src) }, () => {
  const known = new Set(SETTINGS.map((s) => s.key));
  const missing = new Set<string>();
  for (const f of files(src, '.ts').filter((f) => !f.endsWith('.spec.ts') && !f.includes(`${join('src', 'generated')}`))) {
    const text = readFileSync(f, 'utf8');
    for (const m of text.matchAll(/appConfig\.\w+\(\{\s*where: \{ key: '([^']+)'/g)) if (!known.has(m[1])) missing.add(`${m[1]} (${f.split('/').pop()})`);
    for (const m of text.matchAll(/\bcfg\(this\.db, '([^']+)'\)/g)) if (!known.has(m[1])) missing.add(`${m[1]} (${f.split('/').pop()})`);
  }
  assert.deepEqual([...missing], []);
});

test('settings have unique keys, a page and a label', () => {
  assert.equal(new Set(SETTINGS.map((s) => s.key)).size, SETTINGS.length);
  for (const s of SETTINGS) assert.ok(s.page && s.label && s.note, s.key);
});

test('a new value must keep its shape', () => {
  assert.equal(shapeError({ maxPerDay: 3 }, { maxPerDay: 2 }), null);
  assert.match(shapeError({ maxPerDay: '3' }, { maxPerDay: 2 })!, /number/);
  assert.match(shapeError([], { a: 1 })!, /group/);
  assert.match(shapeError({}, [1])!, /list/);
  assert.match(shapeError(null, {})!, /empty/);
});

test('pointer-tip keys offered in admin are the keys the app tags', { skip: !existsSync(join(src, '..', '..', 'app', 'lib')) }, () => {
  const app = join(src, '..', '..', 'app', 'lib');
  const inApp = new Set<string>();
  for (const f of files(app, '.dart')) for (const m of readFileSync(f, 'utf8').matchAll(/UiKey\(\s*'([^']+)'/g)) inApp.add(m[1]);
  const inAdmin = PAGES.flatMap((p) => p.keys.map((k) => k.key));
  assert.deepEqual(inAdmin.filter((k) => !inApp.has(k)), [], 'offered in admin but not tagged in the app');
  assert.deepEqual([...inApp].filter((k) => !inAdmin.includes(k)), [], 'tagged in the app but not offered in admin');
});

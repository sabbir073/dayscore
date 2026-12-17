import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

// Part L.2: no text a person reads may sit in app code without t('English', 'বাংলা').
// The check itself is tools/lint-strings.py; accepted exceptions are in tools/strings-baseline.json.
test('app strings: every user-facing text goes through t()', (ctx) => {
  const root = join(__dirname, '..', '..');
  if (!existsSync(join(root, 'app', 'lib')) || spawnSync('python3', ['--version']).status !== 0) return ctx.skip('app sources or python3 not here');
  const r = spawnSync('python3', [join(root, 'tools', 'lint-strings.py'), root], { encoding: 'utf8' });
  assert.equal(r.status, 0, `\n${r.stdout}\nWrap the text in t('English', 'বাংলা'), or accept it with: python3 tools/lint-strings.py . --update`);
});

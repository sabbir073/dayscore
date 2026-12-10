import { test } from 'node:test';
import assert from 'node:assert/strict';
import { experimentResults } from './experiments';
import { armOf, NO_EXPERIMENT, resolveAll } from './features';
import { textPdf } from './api-privacy';

const DAY = 86_400_000;
test('experiment arms are stable per user and follow the split', () => {
  const e = { id: 'exp1', splitPercent: 30 };
  let b = 0;
  for (let i = 0; i < 4000; i++) if (armOf(`u${i}`, e) === 'B') b++;
  assert.ok(b > 1000 && b < 1400, `B share ${b}`);
  assert.equal(armOf('u7', e), armOf('u7', e));
});

test('a running experiment turns the key off for arm A only, never for staff', () => {
  const row: any = { key: 'x.y', parentKey: null, level: 'FEATURE', state: 'ON', tier: 'FREE', rolloutPercent: 100, targeting: {}, schedule: null, offBehavior: 'HIDE', isCore: false, killSwitch: false, dependsOn: [], testers: [] };
  const exps = new Map([['x.y', { id: 'e1', featureKey: 'x.y', splitPercent: 50 }]]);
  const rows = new Map([['x.y', row]]);
  const ids = Array.from({ length: 50 }, (_, i) => `user${i}`);
  for (const id of ids) assert.equal(resolveAll(rows, { id }, new Date(), new Map(), new Set(), exps)['x.y'], armOf(id, { id: 'e1', splitPercent: 50 }) === 'B' ? 'ON' : 'OFF');
  assert.equal(resolveAll(rows, { id: ids.find((i) => armOf(i, { id: 'e1', splitPercent: 50 }) === 'A')!, role: 'ADMIN' }, new Date(), new Map(), new Set(), exps)['x.y'], 'ON');
});

test('health, faith, Quran and child keys can never be split', () => {
  for (const k of ['health.cycle', 'faith.duas', 'quran.reader', 'kids.growth']) assert.ok(NO_EXPERIMENT.test(k), k);
  for (const k of ['growth.shareCards', 'social.leaderboards', 'money.smsImport']) assert.ok(!NO_EXPERIMENT.test(k), k);
});

test('D7 retention compares joiners who came back after a week; waiting users are counted apart', () => {
  const start = new Date('2026-11-01'), now = new Date('2026-12-01');
  const users = Array.from({ length: 600 }, (_, i) => {
    const createdAt = new Date(start.getTime() + (i % 20) * DAY);
    const b = armOf(`p${i}`, { id: 'r', splitPercent: 50 }) === 'B';
    const back = b ? i % 2 === 0 : i % 4 === 0; // B 50 %, A 25 %
    return { id: `p${i}`, createdAt, lastActiveAt: now, activeDays: back ? [new Date(createdAt.getTime() + 8 * DAY)] : [], converted: false, done: 0, total: 0 };
  });
  const r = experimentResults('RETENTION_D7', { id: 'r', splitPercent: 50 }, start, now, users);
  const [A, B] = r.arms;
  assert.ok(B.value > A.value);
  assert.equal(r.verdict, 'B_BETTER');
  assert.ok(r.pValue! < 0.05);
  const early = experimentResults('RETENTION_D30', { id: 'r', splitPercent: 50 }, start, now, users);
  assert.ok(early.arms[0].waiting! > 0 && early.verdict === 'NEED_MORE');
});

test('task completion uses each person’s done/total and says NEED_MORE on small samples', () => {
  const start = new Date('2026-11-01'), now = new Date('2026-11-10');
  const users = Array.from({ length: 20 }, (_, i) => ({ id: `q${i}`, createdAt: start, lastActiveAt: now, activeDays: [], converted: false, done: 3, total: 4 }));
  const r = experimentResults('TASK_COMPLETION', { id: 't', splitPercent: 50 }, start, now, users);
  assert.equal(r.verdict, 'NEED_MORE');
  assert.ok(Math.abs(r.arms[0].value - 0.75) < 1e-9);
});

test('summary PDF is a valid single-font PDF with page count and no non-Latin bytes', () => {
  const pdf = textPdf('DayScore - summary', Array.from({ length: 60 }, (_, i) => `line ${i} আমি`)).toString('latin1');
  assert.ok(pdf.startsWith('%PDF-1.4') && pdf.trimEnd().endsWith('%%EOF'));
  assert.match(pdf, /\/Count 2/);
  assert.ok(!/[^\x00-\xff]/.test(pdf));
  const xref = Number(/startxref\n(\d+)/.exec(pdf)![1]);
  assert.equal(pdf.slice(xref, xref + 4), 'xref');
});

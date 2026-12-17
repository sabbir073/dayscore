import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AREAS, CatalogItem, PROVIDERS, sourcesOf, suggest } from './plan-catalog';
import { registry } from './seed/p3/registry';

const keys = new Set(registry.map((r) => r.key));

test('plan:coverage every provider uses a registered feature key and every area has a provider', () => {
  for (const p of PROVIDERS) assert.ok(keys.has(p.key) || keys.has(`area.${p.key}`), `provider key ${p.key} not in the registry`);
  for (const a of AREAS) assert.ok(PROVIDERS.some((p) => p.area === a), `no provider for ${a}`);
  // Part K.3 required providers (by feature key prefix).
  for (const k of ['faith', 'faith.quran', 'fitness.routines', 'fitness.steps', 'fitness.gym', 'food', 'food.water', 'health.medicines', 'health.sickMode', 'mind', 'mind.mood', 'work.study', 'work', 'work.todos', 'money.quickAdd', 'money.bills', 'home.bazarPlanner', 'home.chores', 'kids', 'health.cycle', 'tours', 'social.circles', 'tasks'])
    assert.ok(PROVIDERS.some((p) => p.key === k), `missing provider ${k}`);
});

test('plan:coverage static catalogs give items with an anchor and a completion reaches the plan', async () => {
  const c: any = { uid: 'u', who: { sex: 'MALE' }, on: () => true, religion: 'ISLAM', profession: 'OFFICE', today: '2026-12-14', db: null };
  for (const p of PROVIDERS) {
    let items: CatalogItem[] = [];
    try { items = await p.catalog(c); } catch { continue; } // providers that read the database are covered by the API test
    for (const i of items) assert.ok(i.anchor && i.area === p.area, `${p.key} ${i.id}`);
  }
  assert.deepEqual(sourcesOf('PUT', '/v1/water', {}, { glasses: 5 }), ['water#5']);
  assert.deepEqual(sourcesOf('POST', '/v1/r/moods', { name: 'moods' }, { mood: 4 }), ['mood']);
  assert.deepEqual(sourcesOf('GET', '/v1/water', {}, {}), []);
});

const cat = (ids: string[]) => ids.map((id) => ({ id } as CatalogItem));
test('persona plan suite: AI picks follow age, body and conditions', () => {
  const all = cat(['water-8', 'walk-20', 'sleep', 'study-45', 'routine:chair-balance', 'routine:full-body-7-beginner', 'bp-check', 'sugar-check', 'gym', 'med:1']);
  const old = suggest(all, { who: { sex: 'MALE', ageBand: '65+', conditions: ['DIABETES_T2'] } });
  assert.equal(old[0].id, 'routine:chair-balance');
  assert.ok(old.some((s) => s.id === 'med:1') && old.some((s) => s.id === 'sugar-check'));
  assert.ok(suggest(all, { who: { sex: 'MALE', ageBand: '30-44', conditions: ['HYPERTENSION'] }, bmi: 31 }).some((s) => s.id === 'bp-check'));
  assert.ok(suggest(all, { who: { sex: 'MALE', ageBand: '13-17' } }).some((s) => s.id === 'study-45'));
  assert.ok(suggest(all, { who: { sex: 'MALE', ageBand: '30-44' }, gym: true }).some((s) => s.id === 'gym'));
  for (const s of suggest(all, { who: { sex: 'FEMALE', ageBand: '18-29' } })) assert.ok(s.why.bn.length > 0);
});

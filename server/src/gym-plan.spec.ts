import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GymEx, GymSetup, buildProgram, hasGear, nextNumbers, sessionSummary, splitFor, swapFor, unsafeFor } from './gym-plan';
import { gymExercises } from './seed/p2/health-faith';

const catalog = gymExercises as unknown as GymEx[];
const ALL = ['TREADMILL', 'CYCLE', 'DUMBBELL', 'BARBELL', 'BENCH', 'CABLE', 'LAT_PULLDOWN', 'LEG_PRESS', 'SMITH', 'CHEST_MACHINE', 'KETTLEBELL', 'BAND'];
const S = (more: Partial<GymSetup> = {}): GymSetup => ({ days: 3, experience: 'NEW', goal: 'FITNESS', equipment: ALL, ...more });
const ex = (slug: string) => catalog.find((e) => e.slug === slug)!;

test('F.3b splits: 2-3 days full body, 4 upper/lower, 5-6 push/pull/legs', () => {
  assert.deepEqual([2, 3, 4, 5, 6].map(splitFor), ['FULL', 'FULL', 'UPPER_LOWER', 'PPL', 'PPL']);
});

test('F.3b acceptance: a beginner choosing 3 gym days gets a full-body program on machines and light moves', () => {
  const p = buildProgram(catalog, S());
  assert.equal(p.split, 'FULL');
  assert.equal(p.days.length, 3);
  for (const d of p.days) {
    assert.ok(d.items.length >= 5, d.key);
    const groups = new Set(d.items.map((i) => ex(i.slug).muscleGroup));
    assert.ok(groups.has('CHEST') && groups.has('BACK') && (groups.has('LEGS') || groups.has('GLUTES')), `${d.key} covers the body`);
    assert.equal(new Set(d.items.map((i) => i.slug)).size, d.items.length, 'no move twice');
    for (const i of d.items) {
      assert.ok(!/deadlift|back-squat|pull-up/.test(i.slug), `beginner gets ${i.slug}`);
      if (i.unit === 'REPS') assert.ok(i.sets === 2 && i.reps >= 12 && i.restSec >= 60 && i.restSec <= 90);
    }
    assert.ok(d.minutes >= 25 && d.minutes <= 90);
  }
});

test('F.3b only the equipment the gym has; goal sets the scheme; 5 days gives push, pull, legs', () => {
  const few = buildProgram(catalog, S({ equipment: ['DUMBBELL'], experience: 'MID', goal: 'MUSCLE' }));
  for (const d of few.days) for (const i of d.items) assert.ok(['DUMBBELL', 'BODYWEIGHT'].includes(ex(i.slug).equipment), `${i.slug} needs ${ex(i.slug).equipment}`);
  assert.ok(few.days.every((d) => d.items.every((i) => !/bench|incline/.test(i.slug))), 'no bench moves without a bench');
  assert.equal(hasGear(ex('lat-pulldown'), ['DUMBBELL']), false);
  assert.equal(hasGear(ex('lat-pulldown'), ['LAT_PULLDOWN']), true);
  const ppl = buildProgram(catalog, S({ days: 5, experience: 'MID', goal: 'STRENGTH' }));
  assert.deepEqual(ppl.days.map((d) => d.key).slice(0, 3), ['PUSH', 'PULL', 'LEGS']);
  assert.ok(ppl.days[0].items.every((i) => ['CHEST', 'SHOULDERS', 'ARMS'].includes(ex(i.slug).muscleGroup)));
  assert.ok(ppl.days[0].items.filter((i) => i.unit === 'REPS').every((i) => i.sets === 4 && i.reps === 6 && i.restSec === 90));
  assert.ok(buildProgram(catalog, S({ goal: 'LOSS' })).days.every((d) => d.items.some((i) => i.unit === 'MIN')), 'cardio finisher for weight loss');
});

test('F.3 condition limits', () => {
  const bp = buildProgram(catalog, S({ experience: 'EXPERT', goal: 'STRENGTH', days: 4, conditions: new Set(['HYPERTENSION']) }));
  for (const d of bp.days) for (const i of d.items) {
    assert.ok(!/deadlift|back-squat|bench-press$|ohp/.test(i.slug), `high BP gets ${i.slug}`);
    if (i.unit === 'REPS') assert.ok(i.reps >= 12, 'lighter, more reps');
  }
  assert.ok(buildProgram(catalog, S({ conditions: new Set(['HEART_DISEASE']) })).needsClearance);
  assert.ok(unsafeFor(ex('lunge'), new Set(['ARTHRITIS']), 'MID'));
  assert.ok(unsafeFor(ex('deadlift'), new Set(['BACK_PAIN']), 'EXPERT'));
  assert.ok(!unsafeFor(ex('leg-press'), new Set(['BACK_PAIN']), 'EXPERT'));
  assert.equal(buildProgram(catalog, S({ conditions: new Set(['PREGNANCY']) })).days.every((d) => d.items.length === 0), true);
});

test('F.3b point 7: the next session reflects the last one', () => {
  const plan = { slug: 'leg-press', sets: 3, reps: 10, restSec: 60, unit: 'REPS' as const };
  const first = nextNumbers(plan, 'MACHINE', []);
  assert.ok(first.findWeight && first.kg === 0);
  const full = (reps: number, kg: number, target = reps) => ({ targetReps: target, sets: [1, 2, 3].map(() => ({ reps, kg, done: true })) });
  assert.deepEqual([nextNumbers(plan, 'MACHINE', [full(10, 40)]).reps, nextNumbers(plan, 'MACHINE', [full(10, 40)]).kg], [11, 40], 'one more rep');
  const top = nextNumbers(plan, 'MACHINE', [full(12, 40)]);
  assert.deepEqual([top.reps, top.kg], [10, 45], 'smallest weight step at the top of the range');
  const short = { targetReps: 10, sets: [{ reps: 8, kg: 40, done: true }, { reps: 7, kg: 40, done: true }, { reps: 6, kg: 40, done: false }] };
  assert.equal(nextNumbers(plan, 'MACHINE', [short]).kg, 40, 'missed once: same again');
  assert.equal(nextNumbers(plan, 'MACHINE', [short, short]).kg, 35, 'missed twice: lighter');
  const body = nextNumbers({ ...plan, slug: 'push-up-gym' }, 'BODYWEIGHT', []);
  assert.equal(body.findWeight, false);
});

test('F.3b "বদলাও" swaps to the same muscles with the gear the gym has', () => {
  const s = S({ experience: 'MID' });
  const alt = swapFor('lat-pulldown', catalog, s, ['lat-pulldown', 'machine-row'])!;
  assert.equal(alt.muscleGroup, 'BACK');
  assert.ok(!['lat-pulldown', 'machine-row'].includes(alt.slug));
  assert.ok(hasGear(alt, s.equipment));
  assert.equal(swapFor('lat-pulldown', catalog, S({ equipment: ['LAT_PULLDOWN'], experience: 'MID' }), ['lat-pulldown'])!.muscleGroup, 'BACK');
});

test('F.3b point 6: the summary counts sets, weight lifted, bests and the score share', () => {
  const item = (slug: string, sets: [number, number, boolean][], skipped = false) => ({ slug, name: { en: slug, bn: slug }, muscle: 'LEGS', equipment: 'MACHINE', unit: 'REPS' as const, targetReps: 10, restSec: 60, skipped, sets: sets.map(([reps, kg, done]) => ({ reps, kg, done })) });
  const sum = sessionSummary([item('leg-press', [[10, 60, true], [10, 60, true], [8, 60, false]]), item('leg-curl', [[12, 20, true], [12, 20, true]]), item('calf-raise', [[12, 30, false], [12, 30, false]], true)], 48, { 'leg-press': 70, 'leg-curl': 20 });
  assert.equal(sum.sets, 4);
  assert.equal(sum.totalSets, 7);
  assert.equal(sum.volumeKg, 10 * 60 * 2 + 12 * 20 * 2);
  assert.deepEqual(sum.bests, ['leg-press', 'leg-curl']);
  assert.equal(sum.share, 0.57);
});

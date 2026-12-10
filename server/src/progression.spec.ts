/** Part 10.6 acceptance: progression engine (>= 30 unit tests). */
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import {
  Chain, ChainState, Rating, SESSIONS_PER_WEEK, afterSession, atCeiling, ceilingsFor, comeBack, dose, endWeek, habitNext, habitStart, isDeload,
  notchDown, notchUp, place, resume, retest, splitDose, volumeOf,
} from './progression-engine';
import { animatedSlugs } from './seed/p3/poses';
import { ceilingRules, chains, habitTracks } from './seed/p3/progression';

const C = (id: string) => chains.find((c) => c.id === id)!.chain as Chain;
const H = (id: string) => habitTracks.find((t) => t.id === id)!.track;
const push = C('push');
const healthy = ceilingsFor(ceilingRules, 'HEALTHY', '30_44', []);

/** Simulate weeks of 3 sessions rated `r` each; returns states per week. */
function simulate(chain: Chain, s: ChainState, ceiling: any, weeks: number, r: Rating = 'OK') {
  const out: ChainState[] = [s];
  for (let w = 0; w < weeks; w++) {
    let cur = out[out.length - 1];
    const ratings: Rating[] = [];
    for (let i = 0; i < SESSIONS_PER_WEEK; i++) { cur = afterSession(chain, cur, r); ratings.push(r); }
    out.push(endWeek(chain, cur, ratings, ceiling));
  }
  return out;
}
const weekVolumes = (states: ChainState[]) => states.slice(1).map((s) => s.history[s.history.length - 1]);

test('1. beginner on the push chain starts at wall push-ups', () => { const s = place(push, { self: 'NEW' }, healthy.ceilings.push); assert.equal(push.levels[s.step].item, 'pushup-wall'); });
test('2. start test of 0 places at the first variation', () => assert.equal(place(push, { test: 0 }, healthy.ceilings.push).step, 0));
test('3. start test of 12 knee push-ups places at full push-ups', () => assert.equal(push.levels[place(push, { test: 12 }, healthy.ceilings.push).step].item, 'pushup'));
test('4. placement never starts above the ceiling', () => { const s = place(push, { test: 40 }, healthy.ceilings.push); assert.ok(atCeiling(push, s, healthy.ceilings.push)); assert.equal(s.phase, 'MAINTAIN'); });
test('5. self-pick "regular" starts on the third variation', () => assert.equal(place(push, { self: 'REGULAR' }, healthy.ceilings.push).step, 2));
test('6. notchUp adds reps inside the range', () => assert.deepEqual(notchUp(push, { step: 0, sets: 2, reps: 10 }, 2), { step: 0, sets: 2, reps: 11, extra: 0 }));
test('7. notchUp at the top of the range adds a set at the bottom', () => assert.deepEqual(notchUp({ id: 'x', levels: [{ ...push.levels[0], maxSets: 3 }, push.levels[1]] }, { step: 0, sets: 2, reps: push.levels[0].max }), { step: 0, sets: 3, reps: push.levels[0].min, extra: 0 }));
test('8. notchUp at top reps and max sets moves to the next variation at its bottom', () => assert.deepEqual(notchUp(push, { step: 0, sets: push.levels[0].maxSets, reps: push.levels[0].max }), { step: 1, sets: push.levels[1].sets, reps: push.levels[1].min, extra: 0 }));
test('9. notchDown goes back within the range, then to the previous variation', () => {
  assert.deepEqual(notchDown(push, { step: 1, sets: 2, reps: 12 }), { step: 1, sets: 2, reps: 10, extra: 0 });
  assert.deepEqual(notchDown(push, { step: 1, sets: 2, reps: push.levels[1].min }), { step: 0, sets: push.levels[0].maxSets, reps: push.levels[0].max, extra: 0 });
});
test('10. every 4th week is a lighter week (-30%)', () => {
  assert.ok(isDeload(4) && isDeload(8) && !isDeload(3) && !isDeload(5));
  const s = { ...place(push, { self: 'NEW' }, healthy.ceilings.push), week: 4, reps: 10 };
  assert.equal(dose(push, s).reps, 7); assert.equal(dose(push, s).deload, true);
});
test('11. simulated beginner reaches the goal ceiling within 24 weeks, from wall push-ups', () => {
  const states = simulate(push, place(push, { self: 'NEW' }, healthy.ceilings.push), healthy.ceilings.push, 24);
  const last = states[states.length - 1];
  assert.ok(atCeiling(push, last, healthy.ceilings.push), `ended at step ${last.step} ${last.sets}x${last.reps}`);
  assert.equal(last.phase, 'MAINTAIN');
});
test('12. no normal week grows more than 10% over the last normal week', () => {
  const states = simulate(push, place(push, { self: 'NEW' }, healthy.ceilings.push), healthy.ceilings.push, 24);
  const v = weekVolumes(states).filter((x) => !x.deload);
  for (let i = 1; i < v.length; i++) assert.ok(v[i].volume <= Math.ceil(v[i - 1].volume * 1.1), `week ${v[i].week}: ${v[i - 1].volume} -> ${v[i].volume}`);
});
test('13. one lighter week in every four', () => {
  const v = weekVolumes(simulate(push, place(push, { self: 'NEW' }, healthy.ceilings.push), healthy.ceilings.push, 24));
  for (let w = 0; w + 4 <= v.length; w += 4) assert.equal(v.slice(w, w + 4).filter((x) => x.deload).length, 1);
});
test('14. a heart-condition profile never exceeds its ceiling', () => {
  const heart = ceilingsFor(ceilingRules, 'STRENGTH', '45_59', ['HEART_DISEASE']);
  for (const id of ['push', 'squat', 'core', 'cardio']) {
    const chain = C(id); const ceil = heart.ceilings[id];
    for (const s of simulate(chain, place(chain, { self: 'NEW' }, ceil), ceil, 30, 'EASY')) assert.ok(!ceil || volumeOf(s) <= volumeOf(ceil) * (s.step < ceil.step ? 99 : 1) && s.step <= ceil.step, `${id} passed ceiling`);
  }
  assert.equal(heart.noMaxTests, true);
});
test('15. at the ceiling the plan switches to maintain and offers no more increase', () => {
  const ceil = healthy.ceilings.push!;
  let s: ChainState = { ...place(push, { self: 'NEW' }, ceil), step: ceil.step, sets: ceil.sets, reps: ceil.reps, phase: 'MAINTAIN' };
  for (let i = 0; i < 8; i++) s = endWeek(push, s, ['EASY', 'EASY', 'EASY'], ceil);
  assert.deepEqual([s.step, s.sets, s.reps, s.phase], [ceil.step, ceil.sets, ceil.reps, 'MAINTAIN']);
});
test('16. two hard ratings in a row step back one notch', () => {
  let s = { ...place(push, { self: 'NEW' }, healthy.ceilings.push), reps: 12 };
  s = afterSession(push, s, 'HARD'); assert.equal(s.reps, 12);
  s = afterSession(push, s, 'HARD'); assert.equal(s.reps, 10);
});
test('17. a hard then ok rating does not step back', () => {
  let s = { ...place(push, { self: 'NEW' }, healthy.ceilings.push), reps: 12 };
  s = afterSession(push, afterSession(push, s, 'HARD'), 'OK'); assert.equal(s.reps, 12); assert.equal(s.hardStreak, 0);
});
test('18. "can\'t" counts like hard', () => { let s = { ...place(push, { self: 'NEW' }, healthy.ceilings.push), reps: 12 }; s = afterSession(push, afterSession(push, s, 'CANT'), 'CANT'); assert.equal(s.reps, 10); });
test('19. a pain report pauses the movement', () => assert.equal(afterSession(push, place(push, { self: 'NEW' }, healthy.ceilings.push), 'PAIN').phase, 'PAUSED'));
test('20. a paused movement does not grow', () => {
  const s = { ...place(push, { self: 'NEW' }, healthy.ceilings.push), phase: 'PAUSED' as const };
  const n = endWeek(push, s, ['EASY'], healthy.ceilings.push); assert.equal(n.reps, s.reps); assert.equal(n.phase, 'PAUSED');
});
test('21. resume after pain comes back one notch lower', () => { const s = { ...place(push, { self: 'NEW' }, healthy.ceilings.push), reps: 12, phase: 'PAUSED' as const }; const r = resume(push, s); assert.equal(r.reps, 10); assert.equal(r.phase, 'GROW'); });
test('22. a week with a hard rating holds the dose', () => { const s = { ...place(push, { self: 'NEW' }, healthy.ceilings.push), reps: 10 }; assert.equal(endWeek(push, s, ['OK', 'HARD', 'OK'], healthy.ceilings.push).reps, 10); });
test('23. a lighter week never grows the dose', () => { const s = { ...place(push, { self: 'NEW' }, healthy.ceilings.push), week: 4, reps: 10 }; assert.equal(endWeek(push, s, ['EASY', 'EASY', 'EASY'], healthy.ceilings.push).reps, 10); });
test('24. missed weeks drop a level gently instead of restarting', () => {
  const s = { ...place(push, { self: 'NEW' }, healthy.ceilings.push), step: 3, sets: 3, reps: 10 };
  const back = comeBack(push, s, 4); assert.equal(back.step, 3); assert.ok(volumeOf(back) < 30 && volumeOf(back) >= 16, `got ${back.sets}x${back.reps}`);
  const long = comeBack(push, s, 20); assert.ok(long.step >= 2, 'never back to zero after a long break');
});
test('25. re-test moves at most one variation up', () => { const s = place(push, { self: 'NEW' }, C('push').levels && healthy.ceilings.push); const r = retest(push, s, 30, ceilingsFor(ceilingRules, 'STRENGTH', '18_29', []).ceilings.push); assert.equal(r.step, 1); });
test('26. re-test can move down when the person is weaker', () => { const s = { ...place(push, { self: 'NEW' }, healthy.ceilings.push), step: 3, sets: 2, reps: 8 }; assert.ok(retest(push, s, 2, healthy.ceilings.push).step < 3); });
test('27. a back-pain goal caps at mobility and core levels with no lunges or crunches', () => {
  const b = ceilingsFor(ceilingRules, 'BACK_PAIN', '30_44', []).ceilings; assert.equal(b.lunge, null); assert.equal(b.abs, null); assert.equal(b.mobility!.step, 3);
});
test('28. seniors get lower ceilings and no max tests', () => { const s = ceilingsFor(ceilingRules, 'HEALTHY', '60_PLUS', []); assert.ok(s.ceilings.push!.step <= 1); assert.equal(s.ceilings.lunge, null); assert.equal(s.noMaxTests, true); });
test('29. pregnancy lowers the strength goal', () => { const s = ceilingsFor(ceilingRules, 'STRENGTH', '18_29', ['PREGNANCY']); assert.equal(s.ceilings.push!.step, 0); assert.equal(s.ceilings.abs, null); });
test('30. a strength goal sets a higher ceiling through harder variations', () => { assert.ok(ceilingsFor(ceilingRules, 'STRENGTH', '18_29', []).ceilings.push!.step > healthy.ceilings.push!.step); });
test('31. every chain level points to an animated exercise', () => {
  for (const c of chains) for (const L of c.chain.levels) assert.ok(animatedSlugs.includes(L.item), `${c.id}: ${L.item} has no animation`);
  assert.ok(chains.length >= 12);
});
test('32. walking grows 10% a week and stops at the ceiling', () => {
  let s = habitStart(H('walking'), 3000);
  for (let w = 0; w < 30; w++) { const prev = s.target; s = habitNext(H('walking'), s, true); assert.ok(s.target <= prev * 1.1 + 0.01); }
  assert.equal(s.target, 8000); assert.equal(s.phase, 'MAINTAIN');
});
test('33. seniors walk to a lower ceiling', () => { let s = habitStart(H('walking'), 3000, 6000); for (let w = 0; w < 30; w++) s = habitNext(H('walking'), s, true); assert.equal(s.target, 6000); });
test('34. Quran reading grows half a page a week to the goal and holds', () => {
  let s = habitStart(H('quran'), 0.25, 1);
  s = habitNext(H('quran'), s, true); assert.equal(s.target, 0.75);
  s = habitNext(H('quran'), s, true); assert.equal(s.target, 1); assert.equal(s.phase, 'MAINTAIN');
  s = habitNext(H('quran'), s, true); assert.equal(s.target, 1);
});
test('35. study grows 5 minutes a week to 90 and holds', () => { let s = habitStart(H('study'), 15); for (let w = 0; w < 20; w++) s = habitNext(H('study'), s, true); assert.equal(s.target, 90); assert.equal(s.phase, 'MAINTAIN'); });
test('36. a missed habit week steps back but never below the start', () => {
  let s = habitStart(H('study'), 15); s = habitNext(H('study'), s, true); s = habitNext(H('study'), s, false); assert.equal(s.target, 15);
  s = habitNext(H('study'), s, false); assert.equal(s.target, 15);
});
test('37. sleep timing moves 15 minutes earlier a week toward the target', () => { let s = habitStart(H('sleep'), 180); s = habitNext(H('sleep'), s, true); assert.equal(s.target, 165); for (let w = 0; w < 10; w++) s = habitNext(H('sleep'), s, true); assert.equal(s.target, 90); });
test('38. saving grows 1% a month to the goal', () => { let s = habitStart(H('saving'), 2, 10); for (let m = 0; m < 12; m++) s = habitNext(H('saving'), s, true); assert.equal(s.target, 10); });
test('39. a total dose is split by level: "20" is 2 x 10 for a beginner, 1 x 20 later', () => {
  assert.deepEqual(splitDose(20, 'BEGINNER'), { sets: 2, reps: 10 }); assert.deepEqual(splitDose(20, 'ADVANCED'), { sets: 1, reps: 20 }); assert.deepEqual(splitDose(6, 'BEGINNER'), { sets: 1, reps: 6 });
});
test('40. squat and core chains also reach their ceilings under the same rules', () => {
  for (const id of ['squat', 'core']) {
    const chain = C(id); const ceil = healthy.ceilings[id];
    const states = simulate(chain, place(chain, { self: 'NEW' }, ceil), ceil, 36);
    assert.ok(atCeiling(chain, states[states.length - 1], ceil), `${id} did not reach the ceiling`);
    // compare like with like: reps with reps, seconds with seconds (a switch from reps to a hold is not a volume jump)
    const v = weekVolumes(states).map((x, i) => ({ ...x, unit: chain.levels[states[i].step].unit })).filter((x) => !x.deload);
    for (let i = 1; i < v.length; i++) if (v[i].unit === v[i - 1].unit) assert.ok(v[i].volume <= Math.ceil(v[i - 1].volume * 1.1), `${id} week ${v[i].week} grew too fast`);
  }
});

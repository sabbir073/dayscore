import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ANCHORS, anchorsOf, hhmm, inferAnchor, mins, place } from './anchors';
import { taskTemplates } from './seed/content';

/** Part K.2 check `plan:anchors`. */
{
  let n = 7;
  const rnd = () => ((n = (n * 1664525 + 1013904223) >>> 0) / 2 ** 32);
  const fwd = (a: number, b: number) => (((b - a) % 1440) + 1440) % 1440;

  test('plan:anchors no template has a fixed clock time without an anchor', () => {
    for (const t of taskTemplates) assert.ok(!!t.anchor && [...ANCHORS, 'PRAYER'].includes(t.anchor), t.id);
    for (const t of taskTemplates) assert.doesNotMatch(JSON.stringify(t.title), /[০-৯\d]+টা|before \d|by \d{1,2}\b/);
  });

  test('plan:anchors 200 random days: every item is inside the waking day, the wake item equals the saved wake time', () => {
    for (let i = 0; i < 200; i++) {
      const wake = 240 + Math.floor(rnd() * 481); // 04:00-12:00
      const night = rnd() < 0.15;
      const w = night ? 900 + Math.floor(rnd() * 120) : wake; // night shift wakes 15:00-17:00
      const sleep = (w + 900 + Math.floor(rnd() * 180)) % 1440; // 15-18 hours awake
      const a = anchorsOf({ wakeTime: hhmm(w), sleepTime: hhmm(sleep), workStart: hhmm(w + 120), workEnd: hhmm(w + 600) });
      const day = fwd(a.WAKE, a.SLEEP);
      for (const t of taskTemplates) {
        if (t.anchor === 'PRAYER') continue;
        const time = place(t.anchor, t.offsetMin, a, t.time)!;
        assert.ok(fwd(a.WAKE, mins(time)) <= day, `${t.id} ${time} wake ${hhmm(a.WAKE)} sleep ${hhmm(a.SLEEP)}`);
        if (t.id === 'tpl_wake') assert.equal(time, hhmm(w));
      }
    }
  });

  test('plan:anchors moving the wake time moves wake-anchored items by the same amount', () => {
    const a6 = anchorsOf({ wakeTime: '06:00', sleepTime: '23:30' });
    const a10 = anchorsOf({ wakeTime: '10:00', sleepTime: '23:30' });
    for (const t of taskTemplates.filter((x) => x.anchor === 'WAKE' || x.anchor === 'BREAKFAST' || x.anchor === 'LUNCH')) {
      assert.equal(fwd(mins(place(t.anchor, t.offsetMin, a6)!), mins(place(t.anchor, t.offsetMin, a10)!)), 240, t.id);
    }
    assert.equal(place('WAKE', 0, a10), '10:00');
  });

  test('plan:anchors old fixed times map back onto the default day unchanged', () => {
    for (const time of ['06:00', '07:00', '08:00', '13:15', '18:30', '21:30', '23:00']) {
      const { anchor, offset } = inferAnchor(time);
      assert.equal(place(anchor, offset, anchorsOf({})), time);
    }
  });
}

import assert from 'node:assert/strict';
import test from 'node:test';
import { strings, useTree } from '../effects/engine/draw.js';
import livingRoom from '../shared/trees/living_room.js';
import naturalTree from '../shared/trees/natural.js';

const gaps = points => points.slice(1).map((p, i) => Math.hypot(...p.map((v, c) => v - points[i][c])));
const heights = (tree, k) => tree.strings[k].points.map(p => p[2]);
const average = list => list.reduce((a, v) => a + v, 0) / list.length;
/** How often a string goes round, above 0 against the clock seen from above. */
const winding = points =>
  points.slice(1).reduce((sum, p, i) => {
    const d = Math.atan2(p[1], p[0]) - Math.atan2(points[i][1], points[i][0]);
    return sum + d / (2 * Math.PI) - Math.round(d / (2 * Math.PI));
  }, 0);

test('the wire is long enough between any two neighbours', () => {
  for (const settings of [
    {},
    { leds: [50] },
    { leds: [1000] },
    { leds: [200, 50, 120] },
    { leds: [100, 100], stacked: true, width: 0.9 },
    { smooth: true },
  ])
    for (const seed of [1, 2, 3]) {
      const tree = naturalTree({ ...settings, seed });
      assert.deepEqual(
        tree.strings.map(s => s.points.length),
        settings.leds || [200, 200],
      );
      for (const s of tree.strings) assert.ok(Math.max(...gaps(s.points)) < 1.002);
    }
});

test('the same settings give the same tree, another seed another one', () => {
  assert.deepEqual(naturalTree({ seed: 7 }), naturalTree({ seed: 7 }));
  assert.notDeepEqual(naturalTree({ seed: 7 }), naturalTree({ seed: 8 }));
});

test('turns, direction, start and arrangement are as asked', () => {
  const tree = naturalTree({ leds: [200], turns: 9 });
  assert.ok(Math.abs(winding(tree.strings[0].points) - 9) < 0.1);
  assert.ok(winding(naturalTree({ leds: [200], turns: 9, clockwise: true }).strings[0].points) < -8.9);
  assert.ok(heights(tree, 0)[0] < heights(tree, 0)[199]);
  const down = naturalTree({ leds: [200], from: 'top' });
  assert.ok(heights(down, 0)[0] > heights(down, 0)[199]);
  assert.ok(winding(down.strings[0].points) > 0);
  assert.ok(winding(naturalTree({ leds: [200], from: 'top', clockwise: true }).strings[0].points) < 0);
  const stacked = naturalTree({ leds: [100, 100], stacked: true });
  const beside = naturalTree({ leds: [100, 100] });
  assert.ok(average(heights(stacked, 1)) > 2 * average(heights(stacked, 0)));
  assert.ok(Math.abs(average(heights(beside, 1)) / average(heights(beside, 0)) - 1) < 0.25);
});

test('it is shaped like the scanned tree', () => {
  const shape = layout => {
    useTree(layout);
    const leds = strings().flat();
    const radius = L => Math.hypot(L.x, L.y);
    // The spread of the LEDs in and out of the branches, at the same height.
    const spread = leds.map(L => {
      const near = leds.filter(o => Math.abs(o.z - L.z) < 1.5).map(radius);
      return Math.abs(radius(L) - average(near)) / average(near);
    });
    const third = k => average(leds.filter(L => Math.floor(3 * Math.min(L.height, 0.999)) === k).map(radius));
    return [average(spread), third(0), third(1), third(2)];
  };
  const real = shape(livingRoom);
  for (const seed of [1, 2, 3, 4])
    shape(naturalTree({ seed })).forEach((v, k) =>
      assert.ok(v > 0.6 * real[k] && v < 1.6 * real[k], `seed ${seed}, number ${k}: ${v}, scanned ${real[k]}`),
    );
});

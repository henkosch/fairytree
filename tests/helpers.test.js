/* The helpers of the effects (web/effects/helpers.js) by themselves. */
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ZTOP,
  Random,
  bell,
  comeAndGo,
  cycle,
  decay,
  distance,
  mix,
  onSurface,
  radiusAt,
  ramp,
  recent,
  rise,
  shade,
  somewhere,
  trail,
  turned,
} from '../web/effects/helpers.js';

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} is not ${b}`);

test('light comes, goes and ends as it says', () => {
  assert.deepEqual([rise(1, 2, 4), rise(3, 2, 4), rise(9, 2, 4)], [0, 0.5, 1]);
  assert.deepEqual([bell(0, 2), bell(-3, 2) === bell(3, 2)], [1, true]);
  assert.ok(bell(6, 2) < 0.012);
  assert.deepEqual([decay(-0.1, 2), decay(0, 2)], [0, 1]);
  near(decay(2, 2), 1 / Math.E);
  assert.deepEqual(
    [-1, 0, 1, 5, 9, 10, 11].map(age => comeAndGo(age, 10, 1, 2)),
    [0, 0, 1, 1, 0.5, 0, 0],
  );
});

test('what happens again and again, now and then, and what is left behind', () => {
  assert.deepEqual(cycle(12, 5), { round: 2, age: 2, share: 0.3999999999999999 });
  assert.equal(cycle(12, 5, 3).round, 3);
  // Every event that lasts 3 seconds and is up to 5 late can be seen among these.
  assert.deepEqual(recent(12, 5, 3), [0, 1, 2]);
  assert.deepEqual(
    trail(1, 0.25, 0.6).map(grain => grain.born),
    [0.5, 0.75],
  );
  assert.deepEqual(
    trail(1, 0.25, 0.6).map(grain => grain.age),
    [0.5, 0.25],
  );
});

test('colours and places', () => {
  assert.deepEqual(mix([0, 10, 20], [100, 20, 0], 0.5), [50, 15, 10]);
  assert.deepEqual(shade([200, 100, 0], 0.5), [100, 50, 0]);
  assert.deepEqual(
    [-1, 0.25, 2].map(
      x =>
        ramp(
          [
            [0, [0, 0, 0]],
            [0.5, [100, 0, 0]],
            [1, [255, 0, 0]],
          ],
          x,
        )[0],
    ),
    [0, 50, 255],
  );
  const { angle, z, point } = somewhere(Random(3));
  assert.deepEqual(point, onSurface(angle, z));
  assert.ok(z > 0 && z < ZTOP);
  near(distance(turned(onSurface(1, 10), 0.5), onSurface(1.5, 10)), 0);
  near(Math.hypot(point.x, point.y), radiusAt(z));
});

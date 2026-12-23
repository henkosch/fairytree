/* The helpers of the effects (web/effects/helpers.js) by themselves. */
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ZTOP,
  Random,
  alive,
  awake,
  bell,
  between,
  comeAndGo,
  cycle,
  decay,
  distance,
  fromMiddle,
  glimmer,
  happenings,
  keep,
  mix,
  onSurface,
  onTrunk,
  ownSeed,
  radiusAt,
  ramp,
  recent,
  rise,
  shade,
  sleepy,
  slow,
  somewhere,
  strings,
  tilted,
  trail,
  turned,
  wireOf,
} from '../web/effects/helpers.js';
import { knownReason } from '../web/shared/reasons.js';

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} is not ${b}`);

test('light comes, goes and ends as it says', () => {
  assert.deepEqual([rise(1, 2, 4), rise(3, 2, 4), rise(9, 2, 4)], [0, 0.5, 1]);
  assert.equal(bell(0, 2), 1);
  assert.equal(bell(-3, 2) === bell(3, 2), true);
  assert.ok(bell(6, 2) < 0.012);
  assert.equal(decay(-0.1, 2), 0);
  assert.equal(decay(0, 2), 1);
  near(decay(2, 2), 1 / Math.E);
  assert.deepEqual(
    [-1, 0, 1, 5, 9, 10, 11].map(age => comeAndGo(age, 10, 1, 2)),
    [0, 0, 1, 1, 0.5, 0, 0],
  );
});

test('what happens again and again, now and then, and what is left behind', () => {
  assert.deepEqual(cycle(12, 5), { round: 2, age: 2, share: 0.3999999999999999 });
  assert.equal(cycle(12, 5, 3).round, 3);
  const steady = recent(12, { every: 5, lasts: 8, seed: 4, late: 0 });
  assert.deepEqual(
    steady.map(({ number, age }) => [number, age]),
    [
      [1, 7],
      [2, 2],
    ],
    'what has begun and is not over',
  );
  assert.equal(steady[0].chance.random(), Random(5).random(), 'the event has a chance of its own');
  // However irregular, each comes once, keeps its age as time goes on, and is there as long as it lasts.
  const began = new Map();
  for (let time = 0; time < 60; time += 0.25)
    for (const { number, age } of recent(time, { every: 5, lasts: 3 })) {
      assert.ok(age >= 0 && age < 3);
      near(began.get(number) ?? time - age, time - age);
      began.set(number, time - age);
    }
  assert.ok(began.size >= 11);
  assert.deepEqual(
    trail(1, 0.25, 0.6).map(grain => grain.born),
    [0.5, 0.75],
  );
  assert.deepEqual(
    trail(1, 0.25, 0.6).map(grain => grain.age),
    [0.5, 0.25],
  );
  assert.deepEqual(
    trail(0.3, 0.25, 10).map(grain => grain.born),
    [0, 0.25],
    'nothing was dropped before the start',
  );
  const touches = [...Array(200).keys()].flatMap(time => happenings(time, { every: 5, lasts: 1 }));
  assert.equal(new Set(touches.map(touch => touch.number)).size, touches.length, 'each has a number of its own');
  for (const { age, angle, point } of touches) {
    assert.ok(age >= 0 && age < 1);
    near(distance(point, onSurface(angle, point.z)), 0);
  }
});

test('a bulb lives a life of its own, also if the effect names no seed', () => {
  for (const life of [alive, awake, slow, sleepy, glimmer]) {
    const lives = [...Array(60).keys()].map(number => life(7, {}, number));
    assert.ok(new Set(lives).size > 5, life.name);
    assert.ok(lives.every(Number.isFinite), life.name);
  }
  assert.equal(new Set([0, 1, 2, 3].flatMap(i => [0, 1, 2, 3, 4].map(k => ownSeed({}, i) + k))).size, 20);
});

test('what is kept is worked out once, and again for something else', () => {
  let times = 0;
  const count = (places, key) => keep(places, key, () => ++times);
  const [one, other] = [strings[0], strings[1]];
  assert.deepEqual([count(one, 'test a'), count(one, 'test a'), count(one, 'test b'), count(other, 'test a')], [1, 1, 2, 3]);
  assert.deepEqual([count(one, 'test a'), count(other, 'test a')], [1, 3]);
});

test('the wire goes on evenly from LED to LED', () => {
  const wire = wireOf({ string: 2 });
  assert.equal(wire.length, strings[1].length);
  assert.equal(wire[0], 0);
  assert.ok(wire[1] > 0.5 && wire[1] <= 1);
  near(wire[100], 100 * wire[1]);
});

test('painting on a colour changes nobody else', () => {
  const one = [[10, 20, 30]];
  const scale = [
    [0.2, [1, 1, 1]],
    [0.8, [2, 2, 2]],
  ];
  for (const colour of [between(one, 3), mix(one[0], one[0], 1), shade(one[0], 1)]) colour[0] = 99;
  for (const x of [0, 0.2, 0.8, 1]) ramp(scale, x)[0] = 99;
  assert.deepEqual(one[0], [10, 20, 30]);
  assert.deepEqual(scale[0][1], [1, 1, 1]);
  assert.deepEqual(scale[1][1], [2, 2, 2]);
  assert.deepEqual(ramp(scale, 0), [1, 1, 1], 'below the first step it stays the first');
});

test('what goes through the middle of the tree', () => {
  const { axis, level, uphill } = tilted(0.7, 2);
  for (const [a, b] of [
    [axis, level],
    [axis, uphill],
    [level, uphill],
  ])
    near(a.x * b.x + a.y * b.y + a.z * b.z, 0);
  for (const { x, y, z } of [axis, level, uphill]) near(Math.hypot(x, y, z), 1);
  assert.ok(uphill.z > 0);
  assert.equal(level.z, 0);
  near(fromMiddle(onTrunk(ZTOP / 2), axis), 0);
  near(fromMiddle(onTrunk(ZTOP), { x: 0, y: 0, z: 1 }), ZTOP / 2);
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
  for (let seed = 0; seed < 300; seed++) {
    const { z: height } = somewhere(Random(seed), 5, 20);
    assert.ok(height >= 5 && height <= 20);
  }
  near(distance(turned(onSurface(1, 10), 0.5), onSurface(1.5, 10)), 0);
  near(Math.hypot(point.x, point.y), radiusAt(z));
});

test('a misspelt name or a time that makes no sense is an error in our words', () => {
  const known = action => {
    try {
      action();
      return null;
    } catch (e) {
      const { reason, message } = knownReason(e.known);
      return `${reason}: ${message}`;
    }
  };
  assert.equal(
    known(() => recent(1, { evry: 3 })),
    'unknown_name: recent does not know this: evry. It takes { every, lasts, seed, late }',
  );
  assert.match(
    known(() => happenings(1, { late: 1 })),
    /happenings does not know this: late/,
  );
  assert.match(
    known(() => recent(1, 5, 3)),
    /recent does not know this: 5/,
  );
  for (const no of [-1, NaN, undefined, Infinity])
    for (const wrong of [() => recent(1, { every: no }), () => happenings(1, { lasts: no }), () => trail(1, no, 2)])
      assert.match(known(wrong), new RegExp(`is a time, so it cannot be ${no}`));
  assert.match(
    known(() => trail(1, 0, 2)),
    /every in trail is a time, so it cannot be 0/,
  );
  assert.deepEqual([trail(9, 1, 0), recent(9, { lasts: 0 })], [[], []], 'nothing to see is no mistake');
  assert.equal(recent(9, { seed: undefined }).length, recent(9, { every: 5, lasts: 5 }).length);
  assert.ok(recent(50, { every: 1e-9, lasts: 5 }).length <= 2001, 'more than that would only take all the memory');
  assert.ok(trail(50, 1e-9, 5).length <= 2001);
  assert.deepEqual([knownReason(undefined), knownReason({ reason: 'constructor' })], [null, null]);
});

import assert from 'node:assert/strict';
import test from 'node:test';
import { treeOf } from '../tools/lib/measure.js';
import { drawer, useTree } from '../effects/engine/draw.js';
import calibrate from '../effects/measuring/calibrate.js';
import levels from '../effects/measuring/levels.js';
import scan, { SCAN, codeFor, litIn } from '../effects/measuring/scan.js';
import livingRoom from '../shared/trees/living_room.js';
import naturalTree from '../shared/trees/natural.js';

test('every LED blinks its own number, as long as needed', () => {
  for (const [tree, bits] of [
    [livingRoom, 9],
    [treeOf('1x50'), 6],
    [treeOf('3x100'), 9],
    [treeOf('1x1000'), 10],
    [treeOf('4x256'), 10],
  ]) {
    useTree(tree);
    const total = tree.strings.reduce((a, s) => a + s.points.length, 0);
    const code = codeFor(total);
    assert.equal(code.bits, bits + 1);
    assert.equal(code.codes.length, total);
    // What a camera sees in a cycle: the number, read back from the light.
    let id = 0;
    tree.strings.forEach((s, k) => {
      const draw = drawer(scan, {}, k + 1);
      const cycle = Array.from({ length: code.slots }, (_, slot) =>
        draw((slot + 0.5) * SCAN.slot_s).map(([r]) => r > 0),
      );
      s.points.forEach((_, i) => {
        const lit = cycle.map(slot => slot[i]);
        assert.deepEqual(lit.slice(0, 4), [true, false, true, false]);
        assert.deepEqual(
          lit,
          cycle.map((lights, slot) => litIn(code, id, slot)),
        );
        let number = 0;
        for (let b = 0; b < bits; b++) if (lit[4 + 2 * b]) number += 2 ** b;
        assert.equal(number, id++);
      });
    });
  }
});

test('LEDs that always show one colour blink one number', () => {
  useTree(treeOf('3x100'));
  const { slots, codes } = codeFor(100 + 50 + 34);
  assert.equal(codes.length, 184);
  const seen = [1, 2, 3].map(string => {
    const draw = drawer(scan, { sharing: [1, 2, 3] }, string);
    return Array.from({ length: slots }, (_, slot) => draw((slot + 0.5) * SCAN.slot_s).map(([red]) => red > 0));
  });
  const isNumber = (string, led, number) =>
    seen[string - 1].every((lights, slot) => lights[led] === litIn({ codes }, number, slot));
  for (const [string, led, number] of [
    [1, 99, 99],
    [2, 0, 100],
    [2, 1, 100],
    [2, 2, 101],
    [2, 99, 149],
    [3, 2, 150],
    [3, 3, 151],
    [3, 99, 183], // alone in its group
  ])
    assert.ok(isNumber(string, led, number), `string ${string}, LED ${led}`);
  assert.equal(drawer(scan, { sharing: [2] }, 3)(1).flat().every(Number.isFinite), true, 'more strings than it was begun with');
});

test('the brightness steps fit on a short string', () => {
  useTree(treeOf('1x50'));
  const reds = new Set(drawer(levels, {}, 1)(1).map(px => px[0]));
  for (const v of levels.defaults.values) assert.ok(reds.has(v), `no LED shows ${v}`);
});

test('the turn check goes by the map of the string it is on', () => {
  // The same string twice, the second counted from its other end: the picture is turned round with it.
  const { points } = treeOf('1x100').strings[0];
  const show = strings => {
    useTree({ strings });
    return drawer(calibrate, {}, strings.length)(1);
  };
  assert.deepEqual(
    show([{ points }, { points: points.toReversed() }]).slice(1, -1),
    show([{ points: points.toReversed() }]).slice(1, -1),
  );
  assert.notDeepEqual(show([{ points }, { points: points.toReversed() }]), show([{ points }, { points }]));
});

test('the turn check counts the turns, whichever way the wire goes', () => {
  for (const clockwise of [false, true]) {
    useTree(naturalTree({ leds: [300], turns: 8, clockwise, smooth: true }));
    const draw = drawer(calibrate, {}, 1);
    // Every turn lights once: the coloured LEDs climb, and after the last turn it starts over.
    const lit = k =>
      draw((k + 0.9) * calibrate.defaults.step_s)
        .map((px, i) => [px, i])
        .filter(([px, i]) => i > 0 && i < 299 && Math.max(...px) - Math.min(...px) > 60)
        .map(([, i]) => i);
    // A first turn of one LED, which has a colour of its own, does not count.
    const middles = Array.from({ length: 8 }, (_, k) => lit(k))
      .filter(at => at.length)
      .map(at => at.reduce((a, i) => a + i, 0) / at.length);
    assert.ok(middles.length >= 7, `${middles.length} turns, clockwise ${clockwise}`);
    for (let k = 1; k < middles.length; k++)
      assert.ok(middles[k] > middles[k - 1] + 10, `turn ${k + 1}, clockwise ${clockwise}`);
  }
});

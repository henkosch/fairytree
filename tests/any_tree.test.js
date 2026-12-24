import assert from 'node:assert/strict';
import test from 'node:test';
import { contrast, flips, light, movement, proper, treeOf } from '../tools/lib/measure.js';
import { drawer, strings, useTree } from '../effects/engine/draw.js';
import { EFFECTS } from '../effects/index.js';
import { distance } from '../shared/math/math.js';
import { onTrunk, pointAt } from '../effects/engine/lib/tree.js';
import livingRoom from '../shared/trees/living_room.js';
import parker from '../shared/trees/matt_parker_2021.js';
import naturalTree from '../shared/trees/natural.js';

/** The same tree with one string's LEDs counted from the other end. */
function fromTheTop(layout, k) {
  return { strings: layout.strings.map((s, i) => ({ points: i === k ? s.points.toReversed() : s.points })) };
}
const TREES = {
  '1x50': treeOf('1x50'),
  '1x100': treeOf('1x100'),
  '3x100': treeOf('3x100'),
  '2x250': treeOf('2x250'),
  '1x1000': treeOf('1x1000'),
  '100+300': treeOf('100+300'),
  "Matt Parker's": parker,
  'two stacked': naturalTree({ leds: [100, 100], stacked: true }),
  'the second from the top': fromTheTop(naturalTree(), 1),
  'stacked, unequal, from the top': naturalTree({ leds: [150, 60, 90], stacked: true, from: 'top', clockwise: true }),
};
/** Pairs of frames a second apart, spread over a minute: enough to judge light, contrast and movement. */
const film = draw =>
  Array.from({ length: 9 }, (_, k) => 3 + 6.7 * k).flatMap(t => [draw(t).flat(), draw(t + 1).flat()]);
/** An effect on the tree in use, averaged over the strings. */
function look(effect) {
  const films = strings().map((leds, k) => film(drawer(effect, {}, k + 1)));
  const average = of => films.reduce((a, frames) => a + of(frames), 0) / films.length;
  return { films, light: average(light), contrast: average(contrast), movement: average(f => movement(f, 1, 2)) };
}

const usual = {};
useTree(livingRoom);
for (const effect of EFFECTS) usual[effect.id] = look(effect);

for (const [name, layout] of Object.entries(TREES))
  test(`every effect keeps its look on ${name}`, () => {
    useTree(layout);
    for (const effect of EFFECTS) {
      const before = usual[effect.id];
      const now = look(effect);
      now.films.forEach((frames, k) =>
        assert.ok(
          frames.every(f => proper(f, layout.strings[k].points.length)),
          `${effect.id}: bad frame on string ${k + 1}`,
        ),
      );
      if (effect.measuring) continue; // not there to be looked at
      assert.ok(now.light > 0.5, `${effect.id} is black`);
      for (const what of ['light', 'contrast', 'movement'])
        assert.ok(
          now[what] > 0.4 * before[what],
          `${effect.id}: ${what} ${now[what].toFixed(3)}, on the living-room tree ${before[what].toFixed(3)}`,
        );
    }
  });

const shown = (id, n = 1) =>
  drawer(
    EFFECTS.find(e => e.id === id),
    {},
    n,
  );

test('a candle at one end of the wire does not light the other', () => {
  const tip = { always: [], whileFootBurns: [] };
  for (const layout of [livingRoom, naturalTree(), TREES['3x100']]) {
    useTree(layout);
    strings().forEach((_, k) => {
      const draw = shown('candles_3d', k + 1);
      for (let t = 20; t < 1500; t += 1.5) {
        const levels = draw(t).map(px => Math.max(...px));
        const isLit = levels.at(-1) > 60;
        tip.always.push(isLit);
        if (levels[0] > 150) tip.whileFootBurns.push(isLit);
      }
    });
  }
  // A candle of its own may burn at the tip, but no more often than at any other time.
  const often = list => list.filter(Boolean).length / list.length;
  assert.ok(tip.whileFootBurns.length > 100, `${tip.whileFootBurns.length} times`);
  assert.ok(often(tip.whileFootBurns) < often(tip.always) + 0.15, `${often(tip.whileFootBurns)}, ${often(tip.always)}`);
});

test('sparse trees do not tremble', () => {
  const trembling = () =>
    ['golden_comets_3d', 'sparkler'].map(id => {
      const draw = shown(id);
      return flips(Array.from({ length: 300 }, (_, k) => draw(5 + k / 30).flat())) / strings()[0].length;
    });
  useTree(livingRoom);
  const usually = trembling();
  for (const name of ['1x50', '1x100']) {
    useTree(TREES[name]);
    trembling().forEach((v, k) => assert.ok(v < 1.5 * usually[k] + 0.2, `${name}: ${v}, usually ${usually[k]}`));
  }
});

test('a string without LEDs draws nothing, and the others go on', () => {
  useTree({ strings: [{ points: [] }, ...treeOf('1x50').strings, { points: [] }] });
  for (const effect of EFFECTS)
    for (const n of [1, 2, 3]) assert.equal(drawer(effect, {}, n)(3).length, n === 2 ? 50 : 0, effect.id);
});

test('a bad layout is refused and the tree stays', () => {
  useTree(TREES['1x50']);
  const before = strings();
  const bad = [
    null,
    {},
    { strings: [] },
    { strings: [{ points: [] }] },
    { strings: [{}] },
    { strings: [{ points: [[1, 2]] }] },
    { strings: [{ points: [[1, 2, NaN]] }] },
    { strings: [{ points: [[1, '2', 3]] }] },
    { strings: [{ points: [[1, 2, Infinity]] }] },
    {
      strings: [
        {
          points: [
            [0, 0, 0],
            [0, 0, 1e-320],
          ],
        },
      ],
    },
    { strings: [{ points: Array.from({ length: 150000 }, (_, i) => [0, 0, i]) }] },
  ];
  for (const layout of bad) assert.throws(() => useTree(layout), /layout|LED/);
  assert.equal(strings(), before);
});

test('trees by name', () => {
  assert.deepEqual(
    treeOf('2x50+30').strings.map(s => s.points.length),
    [50, 50, 30],
  );
  for (const name of ['', '3y4', '0x50', '3x', '-1x5', '100+', '9999x9999'])
    assert.throws(() => treeOf(name), /no such tree/);
});

test('one LED is a tree too', () => {
  useTree({ strings: [{ points: [[1, 2, 3]] }] });
  for (const effect of EFFECTS) assert.ok(proper(drawer(effect, {}, 1)(7).flat(), 1), effect.id);
});

test('nothing is left over from the tree before', () => {
  const draw = effect => strings().map((_, k) => drawer(effect, {}, k + 1)(12.3));
  for (const effect of EFFECTS) {
    useTree(livingRoom);
    const first = draw(effect);
    // As many LEDs in other places, then the first tree again.
    useTree(naturalTree({ leds: [200, 200], seed: 5 }));
    if (!effect.measuring) assert.notDeepEqual(draw(effect), first, effect.id);
    useTree(livingRoom);
    assert.deepEqual(draw(effect), first, effect.id);
  }
});

test('an LED is a point of the room, and distances are the same both ways', () => {
  useTree(livingRoom);
  const [led, other] = strings()[0];
  assert.deepEqual(Object.keys(led), ['height', 'angle', 'x', 'y', 'z']);
  assert.ok(distance(led, pointAt(led.angle, Math.hypot(led.x, led.y), led.z)) < 1e-9);
  assert.equal(distance(led, other), distance(other, led));
  assert.equal(distance(onTrunk(3), { x: 0, y: 4, z: 0 }), 5);
});

test('the size and place of a layout do not matter', () => {
  const same = {
    strings: livingRoom.strings.map(s => ({
      points: s.points.map(([x, y, z]) => [8 * x + 64, 8 * y - 32, 8 * z + 16]),
    })),
  };
  useTree(livingRoom);
  const before = strings()
    .flat()
    .flatMap(led => Object.values(led));
  useTree(same);
  strings()
    .flat()
    .flatMap(led => Object.values(led))
    .forEach((v, i) => assert.ok(Math.abs(v - before[i]) < 1e-9));
});

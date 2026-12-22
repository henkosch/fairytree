import assert from 'node:assert/strict';
import test from 'node:test';
import { contrast, light, movement, proper, treeOf } from '../tools/measure.js';
import { drawer, strings, useTree } from '../web/effects/draw.js';
import { EFFECTS } from '../web/effects/index.js';
import livingRoom from '../web/trees/living_room.js';
import naturalTree from '../web/trees/natural.js';

const TREES = {
  '1x50': treeOf('1x50'), '1x100': treeOf('1x100'), '3x100': treeOf('3x100'), '2x250': treeOf('2x250'), '1x1000': treeOf('1x1000'),
  'stacked, unequal, from the top': naturalTree({ leds: [150, 60, 90], stacked: true, from: 'top', clockwise: true }),
};
/** Pairs of frames a second apart, spread over a minute: enough to judge light, contrast and movement. */
const film = draw => Array.from({ length: 9 }, (_, k) => 3 + 6.7 * k).flatMap(t => [draw(t).flat(), draw(t + 1).flat()]);
/** An effect on the tree in use, averaged over the strings. */
function look(effect) {
  const films = strings().map((leds, k) => film(drawer(effect, {}, k + 1)));
  const average = of => films.reduce((a, frames) => a + of(frames), 0) / films.length;
  return { films, light: average(light), contrast: average(contrast), movement: average(f => movement(f, 1, 2)) };
}

// The patterns for measuring are not there to be looked at, and the scan goes by the clock.
const TOOLS = ['levels', 'space', 'scan', 'calibrate'];

const usual = {};
useTree(livingRoom);
for (const effect of EFFECTS) usual[effect.id] = look(effect);

for (const [name, layout] of Object.entries(TREES)) test(`every effect keeps its look on ${name}`, () => {
  useTree(layout);
  for (const effect of EFFECTS) {
    const before = usual[effect.id], now = look(effect);
    now.films.forEach((frames, k) => assert.ok(frames.every(f => proper(f, layout.strings[k].points.length)), `${effect.id}: bad frame on string ${k + 1}`));
    if (TOOLS.includes(effect.id)) continue;
    assert.ok(now.light > 0.5, `${effect.id} is black`);
    for (const what of ['light', 'contrast', 'movement'])
      assert.ok(now[what] > 0.4 * before[what], `${effect.id}: ${what} ${now[what].toFixed(3)}, on the living-room tree ${before[what].toFixed(3)}`);
  }
});

test('one LED is a tree too', () => {
  useTree({ strings: [{ points: [[1, 2, 3]] }] });
  for (const effect of EFFECTS) assert.ok(proper(drawer(effect, {}, 1)(7).flat(), 1), effect.id);
});

test('nothing is left over from the tree before', () => {
  const draw = effect => strings().map((_, k) => drawer(effect, {}, k + 1)(12.3));
  for (const effect of EFFECTS.filter(e => e.id !== 'scan')) {
    useTree(livingRoom);
    const first = draw(effect);
    // As many LEDs in other places, then the first tree again.
    useTree(naturalTree({ leds: [200, 200], seed: 5 }));
    if (!TOOLS.includes(effect.id)) assert.notDeepEqual(draw(effect), first, effect.id);
    useTree(livingRoom);
    assert.deepEqual(draw(effect), first, effect.id);
  }
});

test('the size and place of a layout do not matter', () => {
  const same = { strings: livingRoom.strings.map(s => ({ points: s.points.map(([x, y, z]) => [8 * x + 64, 8 * y - 32, 8 * z + 16]) })) };
  useTree(livingRoom);
  const before = strings().flat(2);
  useTree(same);
  strings().flat(2).forEach((v, i) => assert.ok(Math.abs(v - before[i]) < 1e-9));
});

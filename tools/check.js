#!/usr/bin/env node
/* Checks the effects without the tree: do they draw proper frames, do they
 * flicker, how much do they move, and are they fast enough?
 *
 *   node tools/check.js [--tree 1x50,3x100,...] [--seconds N] [NAME ...]
 *
 * An effect of your own, a file in data/effects, is own-NAME; --data names another
 * folder than data/ (or TREE_DATA). A recipe of the effect lab is the name of its
 * file, ending in .json.
 *
 * Trees are given as strings x LEDs, as 100+300 for unequal strings on one tree, or as
 * 'living', the scanned one (the default); a comma stands between several trees.
 *
 * flicker: jumps away and back within four frames, a second, for each 200
 *   LEDs; on the tree that looks like trembling. Quiet effects should have
 *   none; sparks and beats have some by nature.
 * moves: the share of the light that is elsewhere a second later. Below
 *   about 20% an effect looks frozen (dim night effects aside).
 * contrast: how dark the darkest quarter of the LEDs is.
 * flashes: only for those asked for by name, and only if it does. An effect that
 *   flashes fast over a large part of the tree can harm people; it gets a warning
 *   on its card, and nobody sees it who wants no flashing.
 * frame: the average time to compute one, for one string. Above 25 ms an own effect is
 *   refused. The slowest one, in brackets, says more about how busy the computer was.
 *   A Raspberry Pi 4 needs about six times as long, and has 33 ms.
 */
import { parseArgs } from 'node:util';
import { strings } from '../player/drawing/built-in-effects.js';
import { contrast, flips, light, movement, treeOf } from './lib/measure.js';
import { drawingOf, inWords, label, putUp } from './lib/drawings.js';

const FPS = 30;
const FROM_S = 5; // what an effect does at its very beginning says little
const { values, positionals: asked } = parseArgs({
  allowPositionals: true,
  options: {
    tree: { type: 'string', default: 'living' },
    seconds: { type: 'string', default: '60' },
    data: { type: 'string' },
  },
});
function stop(why) {
  console.error(why);
  process.exit(2);
}
const seconds = Number(values.seconds);
if (!(seconds >= 2)) stop('at least 2 seconds');

const percent = v => `${Math.round(100 * v)}%`.padStart(4);

/** Draws one string and says in a line how it looks. */
async function check(drawing, string, leds) {
  const frames = [];
  let slowest = 0;
  let total = 0;
  await drawing.frames(0, 1, { string }); // what is worked out once does not count
  for (let number = FROM_S * FPS; frames.length < seconds * FPS; number++) {
    const { frames: bytes, ms } = await drawing.frames(number, 1, { string });
    frames.push([...bytes]);
    slowest = Math.max(slowest, ms);
    total += ms;
  }
  return [
    `flicker ${(((flips(frames) / seconds) * 200) / leds).toFixed(1).padStart(6)}`,
    `moves ${percent(movement(frames, FPS, FPS / 2))}`,
    `contrast ${percent(contrast(frames))}`,
    `light ${light(frames).toFixed(0).padStart(3)}`,
    `frame ${(total / frames.length).toFixed(2)} ms (the slowest ${slowest.toFixed(0)} ms)`,
  ].join('  ');
}

function treesNamed(names) {
  try {
    return names.map(name => [name, treeOf(name)]);
  } catch (e) {
    return stop(e.message);
  }
}
let bad = false;
for (const [name, layout] of treesNamed(values.tree.split(','))) {
  const chosen = await putUp(layout, asked, values.data);
  console.log(`tree ${name}`);
  for (const id of chosen) {
    const drawing = await drawingOf(id);
    try {
      for (const [k, string] of strings().entries()) {
        const looks = await check(drawing, k + 1, string.length);
        const flashes = asked.length && k === 0 && (await drawing.flashes());
        console.log(label(id).padEnd(20), 'string', k + 1, looks, flashes ? ' FLASHES' : '');
      }
    } catch (e) {
      bad = true;
      console.log(label(id).padEnd(20), 'BAD FRAMES:', inWords(e));
    } finally {
      drawing.close();
    }
  }
}
if (bad) {
  console.error('some effects drew bad frames');
  process.exitCode = 1;
}

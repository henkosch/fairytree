#!/usr/bin/env node
/* Checks the effects without the tree: do they draw proper frames, do they
 * flicker, how much do they move, and are they fast enough?
 *
 *   node tools/check.js [--tree 1x50,3x100,...] [--seconds N] [NAME ...]
 *
 * Trees are given as strings x LEDs, as 100+300 for unequal strings, or as
 * 'living', the scanned one (the default).
 *
 * flicker: jumps away and back within four frames, a second, for each 200
 *   LEDs; on the tree that looks like trembling. Quiet effects should have
 *   none; sparks and beats have some by nature.
 * moves: the share of the light that is elsewhere a second later. Below
 *   about 20% an effect looks frozen (dim night effects aside).
 * contrast: how dark the darkest quarter of the LEDs is.
 * frame: the average and the longest time to compute one, for one string.
 *   A Raspberry Pi 4 needs about six times as long, and has 33 ms.
 */
import { parseArgs } from 'node:util';
import { drawer, strings, useTree } from '../web/effects/draw.js';
import { EFFECTS } from '../web/effects/index.js';
import { fromRecipe } from '../web/effects/lib/layers.js';
import { RECIPES } from '../web/effects/recipes/index.js';
import { contrast, flips, light, movement, proper, treeOf } from './measure.js';

const { values, positionals: asked } = parseArgs({ allowPositionals: true, options: { tree: { type: 'string', default: 'living' }, seconds: { type: 'string', default: '60' } } });
const FPS = 30, seconds = Number(values.seconds);
const all = [...EFFECTS, ...RECIPES.map(fromRecipe)], unknown = asked.filter(id => !all.some(e => e.id === id));
if (unknown.length || !(seconds >= 2)) { console.error(unknown.length ? 'unknown: ' + unknown.join(', ') : 'at least 2 seconds'); process.exit(2); }
const chosen = all.filter(e => (asked.length ? asked.includes(e.id) : !['scan', 'calibrate', 'levels'].includes(e.id)));
const percent = v => `${Math.round(100 * v)}%`.padStart(4);
let bad = 0, trees;
try { trees = values.tree.split(',').map(name => [name, treeOf(name)]); } catch (e) { console.error(e.message); process.exit(2); }
for (const [name, layout] of trees) {
  useTree(layout);
  console.log(`tree ${name}`);
  for (const e of chosen) strings().forEach((leds, k) => {
    const draw = drawer(e, {}, k + 1), frames = [];
    let slowest = 0, total = 0, wrong = 0;
    draw(0);                                  // what is worked out once does not count
    for (let f = 0; f < seconds * FPS; f++) {
      const from = performance.now(), px = draw(5 + f / FPS), took = performance.now() - from;
      slowest = Math.max(slowest, took); total += took;
      const frame = px.flat();
      if (!proper(frame, leds.length)) wrong++;
      frames.push(frame);
    }
    if (wrong) bad++;
    console.log(e.id.padEnd(20), 'string', k + 1, ' flicker', (flips(frames) / seconds * 200 / leds.length).toFixed(1).padStart(6), ' moves', percent(movement(frames, FPS, FPS / 2)),
      ' contrast', percent(contrast(frames)), ' light', light(frames).toFixed(0).padStart(3),
      ` frame ${(total / frames.length).toFixed(2)} ms, longest ${slowest.toFixed(1)} ms`, wrong ? ` ${wrong} BAD FRAMES` : '');
  });
}
if (bad) { console.error('some effects drew bad frames'); process.exitCode = 1; }

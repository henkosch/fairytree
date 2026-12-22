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
 * frame: the average and the longest time to compute one, for one string.
 *   A Raspberry Pi 4 needs about six times as long, and has 33 ms.
 */
import { parseArgs } from 'node:util';
import { drawing, flashes, strings } from '../player/effects.js';
import { contrast, flips, light, movement, proper, treeOf } from './measure.js';
import { label, putUp } from './shows.js';

const { values, positionals: asked } = parseArgs({
  allowPositionals: true,
  options: {
    tree: { type: 'string', default: 'living' },
    seconds: { type: 'string', default: '60' },
    data: { type: 'string' },
  },
});
const FPS = 30;
const seconds = Number(values.seconds);
if (!(seconds >= 2)) {
  console.error('at least 2 seconds');
  process.exit(2);
}
const percent = v => `${Math.round(100 * v)}%`.padStart(4);
process.on('uncaughtException', e => {
  const [, file, line] = /([\w-]+\.js)\?own=[\w.]+:(\d+)/.exec(e.stack) || [];
  console.error(file ? `${file}, line ${line}: ${e.message}` : e.stack);
  process.exit(1);
});
let bad = 0;
let trees;
try {
  trees = values.tree.split(',').map(name => [name, treeOf(name)]);
} catch (e) {
  console.error(e.message);
  process.exit(2);
}
for (const [name, layout] of trees) {
  const chosen = await putUp(layout, asked, values.data);
  console.log(`tree ${name}`);
  for (const id of chosen)
    for (const [k, leds] of strings().entries()) {
      const draw = drawing(id, {}, k + 1);
      const frames = [];
      let slowest = 0;
      let total = 0;
      let wrong = 0;
      draw(0); // what is worked out once does not count
      for (let f = 0; f < seconds * FPS; f++) {
        const from = performance.now();
        const px = draw(5 + f / FPS);
        const took = performance.now() - from;
        slowest = Math.max(slowest, took);
        total += took;
        const frame = px.flat();
        if (!proper(frame, leds.length)) wrong++;
        frames.push(frame);
      }
      if (wrong) bad++;
      console.log(
        label(id).padEnd(20),
        'string',
        k + 1,
        ' flicker',
        (((flips(frames) / seconds) * 200) / leds.length).toFixed(1).padStart(6),
        ' moves',
        percent(movement(frames, FPS, FPS / 2)),
        ' contrast',
        percent(contrast(frames)),
        ' light',
        light(frames).toFixed(0).padStart(3),
        asked.length && k === 0 && (await flashes(id, {}, 30)) ? ' FLASHES' : '',
        ` frame ${(total / frames.length).toFixed(2)} ms, longest ${slowest.toFixed(1)} ms`,
        wrong ? ` ${wrong} BAD FRAMES` : '',
      );
    }
}
if (bad) {
  console.error('some effects drew bad frames');
  process.exitCode = 1;
}

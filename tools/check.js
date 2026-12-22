#!/usr/bin/env node
/* Checks the effects without the tree: do they draw proper frames, do they
 * flicker, and how much do they move?
 *
 *   node tools/check.js [NAME ...]
 *
 * flicker: LED colours a second that jump away and back within four frames;
 *   on the tree that looks like trembling. Quiet effects should have none;
 *   sparks and beats have some by nature.
 * moves: the share of the light that is elsewhere a second later. Below
 *   about 20% an effect looks frozen (dim night effects aside).
 */
import { EFFECTS } from '../web/effects/index.js';

const FPS = 30, SECONDS = 60, asked = process.argv.slice(2);
const chosen = EFFECTS.filter(e => (asked.length ? asked.includes(e.id) : !['scan', 'calibrate', 'levels'].includes(e.id)));
let bad = 0;
for (const e of chosen) {
  for (const [string, p] of [[1, e.defaults], [2, e.second ? e.second(e.defaults) : e.defaults]]) {
    const frames = [];
    let slowest = 0, wrong = 0;
    for (let k = 0; k < SECONDS * FPS; k++) {
      const from = performance.now(), px = e.colors(5 + k / FPS, p);
      slowest = Math.max(slowest, performance.now() - from);
      const flat = px.flat();
      if (px.length !== 200 || flat.length !== 600 || flat.some(v => !(Number.isInteger(v) && v >= 0 && v <= 255))) wrong++;
      frames.push(flat);
    }
    let flips = 0, moved = 0, light = 0, seconds = 0;
    for (let k = 1; k < frames.length - 4; k++)
      for (let j = 0; j < 600; j++) {
        const a = frames[k - 1][j], b = frames[k][j], hi = Math.max(a, b);
        if (Math.abs(a - b) < 4 || Math.min(a, b) >= 0.5 * hi) continue;
        for (let q = 1; q <= 3; q++) {
          const z = frames[k + q][j];
          if ((z - b) * (b - a) < 0 && Math.abs(z - a) <= 0.35 * hi) { flips++; break; }
        }
      }
    for (let k = 0; k + FPS < frames.length; k += FPS / 2, seconds++) {
      let off = 0, sum = 0;
      for (let j = 0; j < 600; j++) { off += Math.abs(frames[k][j] - frames[k + FPS][j]); sum += frames[k][j] + frames[k + FPS][j]; }
      moved += sum ? off / sum : 0; light += sum / 1200;
    }
    if (wrong) bad++;
    console.log(e.id.padEnd(20), 'string', string, ' flicker', (flips / SECONDS).toFixed(1).padStart(6), ' moves', `${Math.round(100 * moved / seconds)}%`.padStart(4),
      ' light', (light / seconds).toFixed(0).padStart(3), ' slowest frame', slowest.toFixed(1) + ' ms', wrong ? ` ${wrong} BAD FRAMES` : '');
  }
}
if (bad) { console.error('some effects drew bad frames'); process.exitCode = 1; }

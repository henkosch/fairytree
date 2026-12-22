#!/usr/bin/env node
/* Measures which effects flash (web/app/flashing.js says what that means), and
 * records it for the tests. An effect that does carries `flashes: true`.
 *
 *   node tools/flashing.js [NAME ...]
 *
 * An effect with a tempo is also tried at twice its own, only to be shown here.
 */
import fs from 'node:fs';
import path from 'node:path';
import { shows } from '../web/app/catalogue.js';
import { isFlashing, watchFlashes } from '../web/app/flashing.js';
import { atTempo, tempo } from '../web/app/settings.js';
import { useTree } from '../web/effects/draw.js';
import livingRoom from '../web/trees/living_room.js';

const FILE = path.join(import.meta.dirname, '..', 'tests', 'flashing.json'), SECONDS = 90;
const frames = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, '..', 'tests', 'frames.json'), 'utf8'));
const asked = process.argv.slice(2), recorded = fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, 'utf8')) : {}, kept = {};
const measure = (effect, params) => { let last; for (last of watchFlashes(effect, params, { seconds: SECONDS })); return last; };

useTree(livingRoom);
for (const { id, effect } of shows()) {
  if (asked.length && !asked.includes(id)) { if (recorded[id]) kept[id] = recorded[id]; continue; }
  const { most, at } = measure(effect, {}), fast = tempo({}, effect.defaults) === null ? null : measure(effect, atTempo({}, effect.defaults, 2)).most;
  // Of these frames; if the effect draws others one day, it has to be measured again.
  kept[id] = { most, at: Math.round(at * 10) / 10, frames: frames[id].join(' ') };
  const wrong = isFlashing(most) !== !!effect.flashes;
  console.log(id.padEnd(20), `${most} a second`, fast === null ? '' : `, ${fast} at double tempo`, wrong ? `  <- ${isFlashing(most) ? 'needs' : 'must not have'} "flashes: true"` : '');
  if (wrong) process.exitCode = 1;
}
fs.writeFileSync(FILE, JSON.stringify(kept, null, 1) + '\n');

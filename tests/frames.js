/* The reference frames: a fingerprint of what every effect draws on the
 * living-room tree. Run this file to record them again after an effect was
 * changed on purpose:
 *
 *   node tests/frames.js [NAME ...]
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { drawer, useTree } from '../web/effects/draw.js';
import { EFFECTS } from '../web/effects/index.js';
import { fromRecipe } from '../web/effects/recipes/layers.js';
import { RECIPES } from '../web/effects/recipes/index.js';
import livingRoom from '../web/trees/living_room.js';

export const FILE = path.join(import.meta.dirname, 'frames.json');
/** The scan pattern has a test of its own (measuring.test.js). */
export const measured = [...EFFECTS.filter(e => e.id !== 'scan'), ...RECIPES.map(fromRecipe)];

/** One fingerprint per string: two seconds of every frame, then a minute in steps. */
export function fingerprints(e) {
  useTree(livingRoom);
  return livingRoom.strings.map((_, k) => {
    const draw = drawer(e, {}, k + 1);
    const hash = createHash('sha256');
    for (let f = 0; f < 60; f++) hash.update(Uint8Array.from(draw(f / 30).flat()));
    for (let t = 2; t < 62; t += 0.77) hash.update(Uint8Array.from(draw(t).flat()));
    return hash.digest('hex').slice(0, 16);
  });
}

if (process.argv[1] === import.meta.filename) {
  const asked = process.argv.slice(2);
  const all = fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, 'utf8')) : {};
  for (const e of measured) if (!asked.length || asked.includes(e.id)) all[e.id] = fingerprints(e);
  fs.writeFileSync(FILE, JSON.stringify(all, null, 1) + '\n');
  console.log(Object.keys(all).length, 'effects recorded');
}

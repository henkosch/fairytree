/* The reference frames: a fingerprint of what every effect draws on the
 * living-room tree. Run this file to record them again after an effect was
 * changed on purpose:
 *
 *   node tests/frames.js [NAME ...]
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { EFFECTS } from '../web/effects/index.js';

export const FILE = path.join(import.meta.dirname, 'frames.json');
/** The scan pattern follows the clock, so it has no fixed frames. */
export const measured = EFFECTS.filter(e => e.id !== 'scan');

/** One fingerprint per string: two seconds of every frame, then a minute in steps. */
export function fingerprints(e) {
  return [1, 2].map(string => {
    const p = string === 2 && e.second ? e.second(e.defaults) : e.defaults, hash = createHash('sha256');
    for (let k = 0; k < 60; k++) hash.update(Uint8Array.from(e.colors(k / 30, p).flat()));
    for (let t = 2; t < 62; t += 0.77) hash.update(Uint8Array.from(e.colors(t, p).flat()));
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

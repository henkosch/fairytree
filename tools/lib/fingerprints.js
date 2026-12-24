/* What is recorded of every effect for the tests (tools/record.js writes it): a
 * fingerprint of the pictures it draws on the living-room tree, so that a change
 * nobody meant shows up, and how much it flashes.
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { drawer, useTree } from '../../effects/engine/draw.js';
import { EFFECTS } from '../../effects/index.js';
import { RECIPES } from '../../effects/recipes/index.js';
import { fromRecipe } from '../../effects/engine/recipes/layers.js';
import livingRoom from '../../shared/trees/living_room.js';

const FPS = 30;
const EVERY_FRAME_S = 2;
const LONGEST_S = 62;
const STEP_S = 0.77;

const fileOf = name => path.join(import.meta.dirname, '..', '..', 'tests', name);
/** effect -> a fingerprint for each string */
export const FINGERPRINTS = fileOf('frames.json');
/** effect -> { score, at, frames }: how much it flashes (effects/engine/flashing.js), where most, in which pictures */
export const FLASHING = fileOf('flashing.json');
export const readRecord = file => JSON.parse(fs.readFileSync(file, 'utf8'));
export const writeRecord = (file, record) => fs.writeFileSync(file, JSON.stringify(record, null, 1) + '\n');

/** All that have a fingerprint. The scan pattern has a test of its own (measuring.test.js). */
export const recordable = [...EFFECTS.filter(effect => effect.id !== 'scan'), ...RECIPES.map(fromRecipe)];

/** One for each string: of every picture of the first seconds, then of a minute in steps. */
export function fingerprints(effect) {
  useTree(livingRoom);
  return livingRoom.strings.map((_, i) => {
    const draw = drawer(effect, {}, i + 1);
    const hash = createHash('sha256');
    const add = second => hash.update(Uint8Array.from(draw(second).flat()));
    for (let frame = 0; frame < EVERY_FRAME_S * FPS; frame++) add(frame / FPS);
    for (let second = EVERY_FRAME_S; second < LONGEST_S; second += STEP_S) add(second);
    return hash.digest('hex').slice(0, 16);
  });
}

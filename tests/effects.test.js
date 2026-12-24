/* What every effect of ours needs. The messages say what to do: whoever adds one
 * meets them here first (CONTRIBUTING.md). */
import assert from 'node:assert/strict';
import test from 'node:test';
import { fingerprints, FINGERPRINTS, readRecord, recordable } from '../tools/lib/fingerprints.js';
import { EFFECTS } from '../effects/index.js';
import { shows } from '../effects/engine/catalogue/catalogue.js';

const recorded = readRecord(FINGERPRINTS);

test('effect ids are unique and usable in addresses', () => {
  const ids = EFFECTS.map(effect => effect.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const id of ids) assert.match(id, /^[a-z0-9_]+$/);
});

for (const effect of recordable) {
  const { id } = effect;
  test(`${id} draws the recorded pictures`, () => {
    assert.ok(recorded[id], `${id} is new: npm run record -- ${id}`);
    assert.deepEqual(fingerprints(effect), recorded[id], `${id} changed; if on purpose: npm run record -- ${id}`);
  });
}

test('every effect of ours has its place under a filter', () => {
  for (const { id, effect } of shows()) {
    assert.ok(['calm', 'party', 'night'].includes(effect.mood), `${id} needs a mood: calm, party or night`);
  }
});

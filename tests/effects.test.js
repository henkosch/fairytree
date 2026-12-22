import assert from 'node:assert/strict';
import fs from 'node:fs';
import { shows } from '../web/shared/catalogue.js';
import test from 'node:test';
import { EFFECTS } from '../web/effects/index.js';
import { FILE, fingerprints, measured } from './frames.js';

const recorded = JSON.parse(fs.readFileSync(FILE, 'utf8'));

test('effect ids are unique and usable in addresses', () => {
  const ids = EFFECTS.map(e => e.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const id of ids) assert.match(id, /^[a-z0-9_]+$/);
});

for (const e of measured)
  test(`${e.id} draws the recorded frames`, () => {
    assert.deepEqual(fingerprints(e), recorded[e.id], `${e.id} changed; if on purpose: node tests/frames.js ${e.id}`);
  });

test('every effect of ours has its place under a filter', () => {
  for (const { id, effect } of shows())
    assert.ok(['calm', 'party', 'night'].includes(effect.mood), `${id} has no mood`);
});

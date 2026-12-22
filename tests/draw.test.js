import assert from 'node:assert/strict';
import test from 'node:test';
import { drawer, strings, useTree } from '../web/effects/draw.js';
import { EFFECTS } from '../web/effects/index.js';
import livingRoom from '../web/trees/living_room.js';

test('an effect draws every LED of every string', () => {
  useTree(livingRoom);
  const effect = EFFECTS.find(e => e.id === 'village');
  strings().forEach((leds, k) => assert.equal(drawer(effect, {}, k + 1)(3).length, leds.length));
});

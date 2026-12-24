import test from 'node:test';
import assert from 'node:assert/strict';
import { applyGiven, given } from '../shared/given.js';

test('only what somebody left out is missing: null, false and 0 are there', () => {
  assert.deepEqual(given({ a: null, b: false, c: 0, d: undefined }), { a: null, b: false, c: 0 });
});
test('each part that is there is dealt with, one after the other and in the order of the acts', async () => {
  const done = [];
  await applyGiven({ on: false, fps: 20 }, {
    fps: async rate => {
      await null;
      done.push(rate);
    },
    port: () => done.push('port'),
    on: isOn => done.push(isOn),
  });
  assert.deepEqual(done, [20, false]);
});

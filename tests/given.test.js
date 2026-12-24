import test from 'node:test';
import assert from 'node:assert/strict';
import { applyGiven, given, isFineIfGiven } from '../shared/given.js';

test('only what somebody left out is missing: null, false and 0 are there', () => {
  assert.deepEqual(given({ a: null, b: false, c: 0, d: undefined }), { a: null, b: false, c: 0 });
});
test('what was left out is fine, and what is there has to be', () => {
  const isText = value => typeof value === 'string';
  assert.deepEqual([undefined, 'calm', null, 0].map(value => isFineIfGiven(value, isText)), [true, true, false, false]);
});
test('each part that is there is dealt with, one after the other and in the order of the acts', () => {
  const done = [];
  applyGiven({ on: false, fps: 20, mood: null }, {
    fps: rate => done.push(rate),
    port: () => done.push('port'),
    on: isOn => done.push(isOn),
    mood: its => done.push(its),
  });
  assert.deepEqual(done, [20, false, null]);
});
test('an error comes out at once', () => {
  const refuse = () => {
    throw new Error('no');
  };
  assert.throws(() => applyGiven({ mood: '' }, { mood: refuse }), /no/);
});

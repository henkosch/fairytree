/* What lights are left with when the program ends. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { openAverageColour } from '../player/average-colour.js';

test('the colour of all LEDs together, of the last pictures and not of one flash', () => {
  const average = openAverageColour();
  assert.equal(average.colour(), null);
  const few = new Uint8Array(30);
  few.set([200, 80, 10]);
  average.add(few, 0.03);
  assert.deepEqual(average.colour(), [20, 8, 1]);
  average.add(new Uint8Array(30).fill(255), 0.03);
  const [red] = average.colour();
  assert.ok(red > 20 && red < 40, `${red}`);
  // In the dark only two are sent a second.
  for (let i = 0; i < 8; i++) average.add(new Uint8Array(30), 0.5);
  assert.deepEqual(average.colour().map(Math.round), [0, 0, 0]);
});

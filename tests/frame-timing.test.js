import assert from 'node:assert/strict';
import test from 'node:test';
import { frameTiming } from '../player/string/frame-timing.js';

/** Plays for so many seconds from `t` on, all frames in time. Returns when it ended. */
function play(even, t, seconds) {
  for (let k = 1; k <= seconds * 30; k++) even.frame(t + k / 30, 0);
  return t + seconds;
}

test('a freeze is counted and gets a line at once', () => {
  const said = [];
  const even = frameTiming(30, line => said.push(line));
  even.begin('candles');
  let t = play(even, 0, 6);
  assert.deepEqual(said, ['candles: 30.0 frames/s, longest gap 33 ms, 0 late']);
  t += 8;
  even.frame(t, 240);
  assert.equal(even.late(), 240);
  assert.match(said[1], /stood still for 8\.0 s/);
  // Another one soon after is counted, and told with the minute's line.
  t += 2;
  even.frame(t, 60);
  assert.equal(said.length, 2);
  play(even, t, 60);
  assert.match(said[2], /longest gap 2000 ms|longest gap 8000 ms/);
  assert.match(said[2], /300 late/);
});

test('a night asleep is neither a freeze nor late frames', () => {
  const said = [];
  const even = frameTiming(30, line => said.push(line));
  even.begin('candles');
  const t = play(even, 0, 6);
  even.frame(t + 8 * 3600, 864000);
  assert.equal(even.late(), 0);
  assert.match(said[1], /nothing for 480 min/);
  even.pause(); // told to send nothing: no gap at all
  even.frame(t + 9 * 3600, 0);
  assert.equal(said.length, 2);
});

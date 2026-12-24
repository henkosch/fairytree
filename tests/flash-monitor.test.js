/* What looks at a show before the lights show it: every picture once, and only the show that is on. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { now } from '../shared/node/clock.js';
import { openFlashMonitor } from '../player/drawing/flash-monitor.js';
import { flashWatcher, picturesFlash } from '../effects/engine/flashing.js';
import { placesOf } from '../effects/engine/draw.js';
import livingRoom from '../shared/trees/living_room.js';
import { eventually, pause } from './help/wait.js';

const leds = livingRoom.strings.map(string => string.points.length);
const SIZE = 3 * leds.reduce((sum, count) => sum + count, 0);
const DARK = () => 0;
const FLICKER = number => (Math.floor(number / 4) % 2 ? 230 : 0);

/** A run whose pictures are of one grey, `greyOf(number)`. It notes which numbers it was asked for. */
function runOf(greyOf, { hangs = false } = {}) {
  const asked = [];
  let end;
  const ended = new Promise((_, reject) => {
    end = reject;
  });
  ended.catch(() => {});
  const run = {
    leds,
    asked,
    closed: null,
    async frames(from, count) {
      if (hangs) return ended;
      const numbers = Array.from({ length: count }, (_, k) => from + k);
      asked.push(...numbers);
      return { frames: Uint8Array.from(numbers.flatMap(number => Array(SIZE).fill(greyOf(number)))), ms: 0.01 };
    },
    close() {
      run.closed = new Error('closed');
      end(run.closed);
    },
  };
  return run;
}
const isInOrder = numbers => numbers.every((number, i) => number === numbers[0] + i);

/** A flash monitor, and what it is told and says. `runs` has what draws each effect. */
function lookoutOn(t, runs, isHeard) {
  const opened = [];
  const flashed = [];
  let shown;
  const flashMonitor = openFlashMonitor({
    isHeard,
    onFlash: ({ id }) => flashed.push(id),
    open({ effect }) {
      opened.push(effect);
      return runs[effect];
    },
  });
  t.after(flashMonitor.close);
  return {
    opened,
    flashed,
    put(effect, params = {}, start = now()) {
      shown = { id: effect, effect, params, start, mayFlash: false };
      flashMonitor.follow(shown, livingRoom);
    },
    /** Something else has changed, as when the brightness of another tree does. */
    noticed() {
      shown = { ...shown };
      flashMonitor.follow(shown, livingRoom);
    },
  };
}

test('every picture is looked at once, in order, however the work is divided', async () => {
  const run = runOf(DARK);
  const watch = flashWatcher(placesOf(livingRoom));
  for (let from = 0; from < 100; from += 20) {
    assert.equal(await picturesFlash(run, watch, {}, { from, to: from + 20, rest: 0 }), false);
  }
  assert.equal(run.asked.length, 100);
  assert.ok(isInOrder(run.asked), run.asked.join(' '));
});

test('the flash monitor sees every picture once, some seconds ahead, and nothing begins anew without a reason', async t => {
  const calm = runOf(DARK);
  const { put, noticed, opened, flashed } = lookoutOn(t, { calm });
  put('calm');
  for (let i = 0; i < 10; i++) {
    noticed();
    await pause(20);
  }
  await eventually('it is ahead', () => calm.asked.length > 200);
  noticed();
  await pause(400);
  assert.deepEqual(opened, ['calm']);
  assert.ok(isInOrder(calm.asked), calm.asked.join(' '));
  assert.deepEqual(flashed, []);
});

test('while an effect hangs, the next show is looked at all the same', async t => {
  const { put, flashed } = lookoutOn(t, { stuck: runOf(DARK, { hangs: true }), wild: runOf(FLICKER) });
  put('stuck');
  await pause(50);
  assert.deepEqual(flashed, []);
  put('wild');
  await eventually('it is found', () => flashed.length, 2000);
  assert.deepEqual(flashed, ['wild']);
});

test('while a microphone is followed nobody looks at the made-up rhythm, and afterwards somebody does again', async t => {
  let isHeard = true;
  const wild = runOf(FLICKER);
  const { put, flashed } = lookoutOn(t, { wild }, () => isHeard);
  put('wild', {}, now() - 5);
  await pause(600);
  assert.deepEqual([wild.asked, flashed], [[], []]);
  isHeard = false;
  await eventually('it is found', () => flashed.length, 2000);
  assert.ok(wild.asked[0] >= 5.5 * 30, 'it begins with what is due by now');
});

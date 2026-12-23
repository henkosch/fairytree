/* What plays on the 3D tree, and how one effect blends into the next
 * (web/app/tree3d/playback.js), without anything of 3D. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { useTree } from '../web/effects/draw.js';
import livingRoom from '../web/trees/living_room.js';
import { openPlayback } from '../web/app/tree3d/playback.js';

useTree(livingRoom);
const SIZES = livingRoom.strings.map(({ points }) => points.length);
/** An effect whose every LED has the same colour, with the time in its blue. */
const plain = red => ({
  id: `plain ${red}`,
  defaults: { green: 0 },
  colors: (time, settings) => Array.from({ length: SIZES[settings.string - 1] }, () => [red, settings.green, time]),
});

/** Plays with a clock that stands until it is moved. */
function withClock(t) {
  let now = 1000;
  t.mock.method(performance, 'now', () => now);
  const playback = openPlayback();
  playback.setSizes(SIZES);
  return {
    playback,
    wait(seconds) {
      now += 1000 * seconds;
    },
    first: () => playback.next({ again: true })[0][0],
  };
}

test('the same frame is not drawn twice, unless it is asked for', t => {
  const { playback, wait } = withClock(t);
  assert.equal(playback.next({ again: true }), null, 'nothing plays yet');
  playback.play(plain(100), {}, {});
  assert.equal(playback.next({ again: false }).length, SIZES.length);
  assert.equal(playback.next({ again: false }), null);
  assert.ok(playback.next({ again: true }));
  wait(0.05);
  assert.ok(playback.next({ again: false }));
});

test('another effect blends in over a second, the same one goes on with its new settings', t => {
  const { playback, wait, first } = withClock(t);
  playback.play(plain(100), {}, {});
  first();
  wait(10);
  playback.play(plain(200), {}, {});
  assert.equal(first()[0], 100);
  assert.equal(playback.seconds(), 0);
  wait(0.5);
  assert.equal(Math.round(first()[0]), 150);
  wait(0.6);
  assert.equal(first()[0], 200);

  const effect = plain(50);
  playback.play(effect, {}, { at: 7, blend: 0 });
  assert.deepEqual([first()[0], playback.seconds()], [50, 7]);
  wait(1);
  playback.play(effect, { green: 90 }, {});
  assert.equal(playback.seconds(), 8, 'it goes on where it is');
  wait(0.5);
  assert.equal(first()[1], 90);
});

test('a paused picture stands still and goes on from there', t => {
  const { playback, wait, first } = withClock(t);
  playback.play(plain(100), {}, {});
  wait(3);
  playback.pause(true);
  const still = first();
  wait(60);
  assert.deepEqual([first(), playback.seconds(), playback.isPaused], [still, 3, true]);
  playback.pause(false);
  wait(1);
  assert.deepEqual([playback.seconds(), playback.isPaused], [4, false]);
});

test('a program that has no picture yet leaves the one before on the tree', t => {
  const { playback, wait, first } = withClock(t);
  playback.play(plain(100), {}, {});
  first();
  let ready = false;
  const slow = { id: 'slow', defaults: {}, colors: (...now) => (ready ? plain(200).colors(...now) : null) };
  playback.play(slow, {}, {});
  wait(5);
  assert.equal(first()[0], 100);
  ready = true;
  assert.equal(first()[0], 100, 'the blend begins only now');
  wait(1.1);
  assert.equal(first()[0], 200);
});

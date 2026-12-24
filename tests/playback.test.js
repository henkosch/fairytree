/* What plays on the 3D tree, and how one effect blends into the next
 * (frontend/tree3d/playback.js), without anything of 3D. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { useTree } from '../effects/engine/draw.js';
import livingRoom from '../shared/trees/living_room.js';
import { openPlayback } from '../frontend/tree3d/playback.js';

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

test('pictures can cover what plays: they come in softly, the newest counts, and the show goes on below', t => {
  const { playback, wait, first } = withClock(t);
  const all = value => new Uint8Array(3 * SIZES.reduce((sum, count) => sum + count, 0)).fill(value);
  playback.play(plain(100), {}, {});
  first();
  assert.equal(playback.cover(new Uint8Array(3)), false, 'one for another tree');
  assert.equal(playback.cover(all(200)), true);
  assert.ok(playback.next({ again: false }), 'it is seen at once');
  assert.equal(Math.round(first()[0]), 100);
  /** One picture every thirtieth of a second. */
  const goOn = (seconds, value) => {
    for (let i = 0; i < seconds * 30; i++) {
      wait(1 / 30);
      playback.cover(all(value));
    }
  };
  goOn(0.75, 200);
  assert.ok(Math.abs(first()[0] - 150) < 5);
  goOn(1, 200);
  goOn(0.1, 50);
  assert.deepEqual(first(), [50, 50, 50]);
  assert.equal(playback.next({ again: false }), null);
  // Another effect is chosen elsewhere: nobody sees that yet.
  playback.play(plain(220), {}, {});
  goOn(1, 50);
  assert.equal(first()[0], 50);
  playback.uncover({ rest_s: 0.5, fade_s: 1 });
  wait(0.4);
  assert.equal(first()[0], 50);
  wait(0.6);
  assert.ok(playback.next({ again: false }), 'it goes on by itself');
  assert.equal(first()[0], 135);
  wait(1);
  assert.equal(first()[0], 220);
  assert.ok(Math.abs(playback.seconds() - 3) < 0.1);
});

test('paused, a picture that covers the show stands still, and fades only when it goes on', t => {
  const { playback, wait, first } = withClock(t);
  playback.play(plain(100), {}, {});
  playback.cover(new Uint8Array(3 * SIZES.reduce((sum, count) => sum + count, 0)).fill(200));
  wait(3);
  assert.equal(first()[0], 200);
  playback.pause(true);
  playback.uncover({ rest_s: 0, fade_s: 1 });
  playback.next({ again: true });
  for (let i = 0; i < 5; i++) {
    wait(1);
    assert.equal(playback.next({ again: false }), null, 'nothing is drawn');
  }
  assert.equal(first()[0], 200);
  playback.pause(false);
  wait(0.5);
  assert.equal(Math.round(first()[0]), 150, 'halfway to the show');
  wait(0.6);
  assert.equal(first()[0], 100);
});

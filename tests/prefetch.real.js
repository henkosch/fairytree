/* Pictures ahead of time (player/drawing/prefetch.js): from a run that takes its time,
 * makes mistakes or ends, on the real clock but without a process. */
import assert from 'node:assert/strict';
import test, { afterEach } from 'node:test';
import { playPrefetched } from '../player/drawing/prefetch.js';
import { now, sleep } from '../shared/node/clock.js';

const FPS = 30;
/** A run whose picture shows its own number and the setting `v`. One takes `ms`, and `mistakes(number)` says which
 * fail. */
function slowRun({ ms = 1, mistakes = () => false } = {}) {
  const run = {
    leds: [1],
    ready: Promise.resolve({}),
    closed: null,
    asked: [],
    ms,
    async frames(from, count, { v = 0 }) {
      run.asked.push([from, count]);
      if (run.ms) await sleep(run.ms * count);
      if (run.closed) throw run.closed;
      const wrong = Array.from({ length: count }, (_, k) => from + k).find(number => mistakes(number, v));
      if (wrong !== undefined) throw Object.assign(new Error('number ' + wrong), { problem: { at: wrong / FPS } });
      return {
        frames: Uint8Array.from({ length: 3 * count }, (_, i) => [(from + Math.floor(i / 3)) % 256, v, 0][i % 3]),
        ms: run.ms,
      };
    },
  };
  return run;
}
/** Plays it for some seconds like the player; returns what was seen and what was thrown. */
async function watch(play, start, seconds) {
  const seen = [];
  const thrown = [];
  const end = now() + seconds;
  while (now() < end) {
    const t = now() - start;
    try {
      const [[number, v]] = play.at(t);
      seen.push({ due: Math.round(t * FPS) % 256, number, v });
    } catch (e) {
      thrown.push(e.message);
    }
    await sleep(1000 / FPS);
  }
  return { seen, thrown };
}
/** Never back, and most of them about when they are due: the computer that runs the tests may be busy. */
function inTime(seen) {
  const text = JSON.stringify(seen);
  assert.ok(
    seen.every(({ number }, i) => !i || number >= seen[i - 1].number),
    text,
  );
  assert.ok(seen.filter(({ due, number }) => due - number <= 2).length >= 0.6 * seen.length, text);
}
const playing = [];
afterEach(() => playing.splice(0).forEach(play => play.close()));
const begin = async (run, params = {}) => {
  const start = now();
  const play = playPrefetched(run, { string: 1, fps: FPS, params, seconds: () => now() - start });
  playing.push(play);
  await play.ready;
  return { play, start };
};

test('every picture is there when it is due, even if the next answer is late', async () => {
  const run = slowRun({ ms: 5 });
  const { play, start } = await begin(run);
  await sleep(1000);
  const quiet = await watch(play, start, 1);
  inTime(quiet.seen);
  // The computer is busy for a moment: one answer takes half a second.
  run.ms = 50;
  setTimeout(() => Object.assign(run, { ms: 5 }), 200);
  const busy = await watch(play, start, 0.7);
  inTime(busy.seen);
});

test('it is ready only when there is something to show at that moment', async () => {
  for (const ms of [0, 0, 0, 0, 5, 60]) {
    // Saved while it plays, it begins in the middle of the show.
    const start = now() - 100;
    const play = playPrefetched(slowRun({ ms }), { string: 1, fps: FPS, params: {}, seconds: () => now() - start });
    playing.push(play);
    await play.ready;
    const { length } = play.at(now() - start);
    assert.equal(length, 1, `${ms} ms for a picture`);
  }
});

test('it is never more than a second ahead', async () => {
  const run = slowRun();
  const { play, start } = await begin(run);
  await watch(play, start, 1.5);
  const [from, count] = run.asked.at(-1);
  assert.ok(from + count <= (now() - start + 1.1) * FPS, `${from} at ${now() - start}`);
});

test('one that is too slow leaves pictures out, and never goes back', async () => {
  const { play, start } = await begin(slowRun({ ms: 80 }));
  const { seen } = await watch(play, start, 2);
  assert.ok(
    seen.every(({ number }, i) => !i || number >= seen[i - 1].number),
    JSON.stringify(seen),
  );
  assert.ok(new Set(seen.map(({ number }) => number)).size > 15, JSON.stringify(seen));
  assert.ok(
    seen.every(({ due, number }) => due - number < 10),
    JSON.stringify(seen),
  );
});

test('new settings are seen soon, with no picture of the old ones after them, however fast they come', async () => {
  const { play, start } = await begin(slowRun({ ms: 3 }), { v: 1 });
  const watched = watch(play, start, 1.6);
  for (let v = 2; v <= 12; v++) {
    play.tune({ v });
    await sleep(50);
  }
  const last = now();
  await play.tune({ v: 99 });
  assert.ok(now() - last < 1);
  const { seen } = await watched;
  inTime(seen);
  assert.ok(
    seen.every(({ v }, i) => !i || v >= seen[i - 1].v),
    JSON.stringify(seen),
  );
  assert.equal(seen.at(-1).v, 99);
  assert.ok(new Set(seen.map(({ v }) => v)).size > 4, 'while the slider moves it follows');
});

test('settings that do not work: the ones before go on', async () => {
  const { play, start } = await begin(slowRun({ mistakes: (number, v) => v === 13 }), { v: 1 });
  await assert.rejects(play.tune({ v: 13 }), /number/);
  const { seen, thrown } = await watch(play, start, 0.5);
  inTime(seen);
  assert.deepEqual(thrown, []);
  assert.equal(
    seen.every(({ v }) => v === 1),
    true,
  );
});

test('a mistake costs its own picture only', async () => {
  // Three in a row: a busy computer leaves out one or two.
  const { play, start } = await begin(slowRun({ mistakes: number => number > 40 && number % 20 < 3 }));
  const { seen, thrown } = await watch(play, start, 3);
  assert.ok(thrown.length >= 1, 'some of them are told');
  inTime(seen);
});

test('one that makes a mistake at once does not begin', async () => {
  await assert.rejects(begin(slowRun({ mistakes: () => true })), /number/);
});

test('when the run ends, what is there is still shown, then it says why', async () => {
  const run = slowRun();
  const { play, start } = await begin(run);
  await watch(play, start, 0.5);
  run.closed = new Error('endless');
  const { seen, thrown } = await watch(play, start, 1.5);
  assert.ok(seen.length > 0, 'something was there');
  inTime(seen);
  assert.ok(thrown.length > 0);
  assert.ok(thrown.every(message => message === 'endless'));
});

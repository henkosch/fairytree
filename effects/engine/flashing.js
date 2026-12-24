/* Does it flash? Fast flashing of a large area can be dangerous for people with
 * photosensitive epilepsy, and is unpleasant for many others.
 *
 * The idea is that of the WCAG rule "three flashes": in any second, no large
 * part of the picture may get clearly brighter and darker three times. Here a
 * large part is a third of the tree's height or a quarter of its circumference,
 * and clearly means by a tenth of full brightness and a quarter of its own.
 * Strong red counts by itself, too: from red to another colour just as bright is
 * a flash. Single lights that twinkle do not count, however many there are.
 *
 * One flash of lightning over the whole tree is no three in a second, but it is
 * what people sensitive to light worry about. So a sudden rise of the whole tree
 * counts as well.
 *
 * Here is the rule only: pictures go in, the answer comes out. The page asks it
 * directly, the server through server/playback/flash-checks.js, which keeps the answers.
 */
import { drawer, strings } from './draw.js';
import { SONG_S } from './hearing/rhythm.js';

const FPS = 30;
const STEP = 0.1;
const SHARE = 0.75;
const FLASHES = 3;
// Lightning and impacts brighten the tree by a quarter of full brightness within
// this many frames, what does not flash by a seventh at most.
const SUDDEN = 0.17;
const SUDDEN_FRAMES = 5;

/** Counts the flashes of one part from its brightness, 0..1, frame by frame. */
function counter() {
  let high = 0;
  let low = 0;
  let falling = false;
  let first = true;
  const ends = []; // the frames in which a flash of the last second was over
  return (v, frame) => {
    if (first) high = low = v;
    first = false;
    if (falling) {
      low = Math.min(low, v);
      if (v - low >= STEP && low <= SHARE * v) {
        falling = false;
        high = v;
      }
    } else {
      high = Math.max(high, v);
      if (high - v >= STEP && v <= SHARE * high) {
        falling = true;
        low = v;
        ends.push(frame);
      }
    }
    while (ends.length && frame - ends[0] >= FPS) ends.shift();
    return ends.length;
  };
}

/** Watches pictures as they come, on a tree whose LEDs are at these `places` (see
 * draw.js). Call it with each picture, for every string its [r, g, b], and the
 * picture's number: 30 for a second, and for pictures that come at another pace a
 * number with a fraction. It tells about the last second: how many `flashes`, the
 * `rise` of the whole tree, and a `score` of both: from 1 on it flashes. */
export function flashWatcher(places) {
  const parts = places.map(string =>
    string.map(({ height, angle }) => [
      Math.min(2, Math.floor(height * 3)),
      3 + (Math.floor((4 * angle) / (2 * Math.PI)) % 4),
    ]),
  );
  // For each of the seven parts its brightness, then for each its red.
  const PARTS = 7;
  const size = Array(PARTS).fill(0);
  const counters = Array.from({ length: 2 * PARTS }, counter);
  for (const p of parts.flat(2)) size[p]++;
  const total = size[0] + size[1] + size[2];
  const before = [];
  return (picture, f) => {
    const sum = counters.map(() => 0);
    picture.forEach((px, k) => {
      parts[k].forEach(([band, side], i) => {
        const [r, g, b] = px[i];
        const bright = Math.max(r, g, b) / 255;
        const red = Math.max(0, r - g - b) / 255;
        for (const part of [band, side]) {
          sum[part] += bright;
          sum[PARTS + part] += red;
        }
      });
    });
    const most = Math.max(...counters.map((count, k) => count(sum[k] / (size[k % PARTS] || 1), f)));
    const whole = (sum[0] + sum[1] + sum[2]) / total;
    // A picture stands until the next one comes, however long that takes.
    while (before.length > 1 && f - before[1].f >= SUDDEN_FRAMES) before.shift();
    const rise = before.length ? Math.max(0, whole - Math.min(...before.map(one => one.whole))) : 0;
    before.push({ f, whole });
    return { flashes: most, rise, score: Math.max(most / FLASHES, rise / SUDDEN) };
  };
}

/** Watches an effect frame by frame, on the tree in use. Yields what was the
 * worst so far: `most` flashes in one second, the most `sudden` rise of the
 * whole tree, a `score` of both (from 1 on it flashes), and when that was. */
export function* watchFlashes(effect, params = {}, { from = 0, seconds = 30 } = {}) {
  const places = strings();
  const draws = places.map((_, k) => drawer(effect, params, k + 1));
  const watch = flashWatcher(places);
  let most = 0;
  let sudden = 0;
  let score = 0;
  let at = from;
  for (let f = 0; f < seconds * FPS; f++) {
    const now = watch(
      draws.map(draw => draw(from + f / FPS)),
      f,
    );
    most = Math.max(most, now.flashes);
    sudden = Math.max(sudden, now.rise);
    if (now.score > score) {
      score = now.score;
      at = from + f / FPS;
    }
    yield { most, sudden, score, at };
  }
}

const THOROUGH_S = 30;
/** So many seconds are looked at if so many are wanted. Who looks thoroughly at something that moves to `sound` sees the
 * whole made-up song: no phrase of it is like the others. */
export const secondsOf = (wanted, sound) => (sound && wanted >= THOROUGH_S ? Math.max(wanted, Math.ceil(SONG_S)) : wanted);

/** So long we work at a time, before anything else gets its turn. */
const WORK_MS = 8;
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
/** The same without holding anything else up: resolves to whether it flashes.
 * `rest` is the pause in ms after every bit of work. */
export async function flashes(effect, params, seconds = 30, rest = 4) {
  // In the page, one that somebody wrote: it is drawn elsewhere (frontend/sandbox/sandboxed-effect.js).
  if (effect.run) return runFlashes(effect.run, strings(), params, { seconds, rest });
  let since = performance.now();
  for (const { score } of watchFlashes(effect, params, { seconds })) {
    if (score >= 1) return true;
    if (performance.now() - since > WORK_MS) {
      await pause(rest);
      since = performance.now();
    }
  }
  return false;
}

const MOST_TOGETHER = 15;

/** One picture as the watcher wants it, from its bytes: r, g, b of every LED, string after string. */
export function pictureOf(bytes, leds) {
  let next = 0;
  return leds.map(count => {
    const from = next;
    next += 3 * count;
    return Array.from({ length: count }, (_, i) => bytes.subarray(from + 3 * i, from + 3 * i + 3));
  });
}
/** The same for a run (player/drawing/effect-run.js), on a tree whose LEDs are at these `places`. `goOn()` is called
 * after each bit of work: it ends with the error that throws. */
export function runFlashes(run, places, params, { seconds = 30, rest = 4, goOn } = {}) {
  return picturesFlash(run, flashWatcher(places), params, { from: 0, to: seconds * FPS, rest, goOn });
}
/** Whether something flashes in the pictures of a run from number `from` up to `to`. `watch` has seen those before,
 * and goes on. */
export async function picturesFlash(run, watch, params, { from, to, rest, goOn = () => {} }) {
  const size = 3 * run.leds.reduce((sum, count) => sum + count, 0);
  let since = performance.now();
  let number = from;
  let together = 1;
  while (number < to) {
    const { frames, ms } = await run.frames(number, Math.min(together, to - number), params);
    goOn();
    for (let at = 0; at < frames.length; at += size) {
      if (watch(pictureOf(frames.subarray(at, at + size), run.leds), number).score >= 1) return true;
      number++;
    }
    together = Math.min(MOST_TOGETHER, Math.max(1, Math.floor(WORK_MS / ms)));
    if (performance.now() - since > WORK_MS) {
      await pause(rest);
      since = performance.now();
    }
  }
  return false;
}

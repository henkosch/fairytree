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
 */
import { drawer, strings } from '../effects/draw.js';

const FPS = 30, STEP = 0.1, SHARE = 0.75, FLASHES = 3;
// Lightning and impacts brighten the tree by a quarter of full brightness within
// this many frames, what does not flash by a seventh at most.
const SUDDEN = 0.17, SUDDEN_FRAMES = 5;

/** Counts the flashes of one part from its brightness, 0..1, frame by frame. */
function counter() {
  let high = 0, low = 0, falling = false, first = true;
  const ends = [];                       // the frames in which a flash of the last second was over
  return (v, frame) => {
    if (first) { high = low = v; first = false; }
    if (falling) {
      low = Math.min(low, v);
      if (v - low >= STEP && low <= SHARE * v) { falling = false; high = v; }
    } else {
      high = Math.max(high, v);
      if (high - v >= STEP && v <= SHARE * high) { falling = true; low = v; ends.push(frame); }
    }
    while (ends.length && frame - ends[0] >= FPS) ends.shift();
    return ends.length;
  };
}

/** Watches pictures as they come, on a tree whose LEDs are at these `places` (see
 * draw.js). Call it with each picture, for every string its [r, g, b], and the
 * picture's number. It tells about the last second: how many `flashes`, the
 * `rise` of the whole tree, and a `score` of both: from 1 on it flashes. */
export function flashWatcher(places) {
  const parts = places.map(string => string.map(({ height, angle }) => [Math.min(2, Math.floor(height * 3)), 3 + Math.floor(4 * angle / (2 * Math.PI)) % 4]));
  // For each of the seven parts its brightness, then for each its red.
  const PARTS = 7, size = Array(PARTS).fill(0), counters = Array.from({ length: 2 * PARTS }, counter);
  for (const p of parts.flat(2)) size[p]++;
  const total = size[0] + size[1] + size[2], before = [];
  return (picture, f) => {
    const sum = counters.map(() => 0);
    picture.forEach((px, k) => {
      parts[k].forEach(([band, side], i) => {
        const [r, g, b] = px[i], bright = Math.max(r, g, b) / 255, red = Math.max(0, r - g - b) / 255;
        for (const part of [band, side]) { sum[part] += bright; sum[PARTS + part] += red; }
      });
    });
    let flashes = 0;
    counters.forEach((count, k) => { flashes = Math.max(flashes, count(sum[k] / (size[k % PARTS] || 1), f)); });
    const whole = (sum[0] + sum[1] + sum[2]) / total, rise = before.length ? Math.max(0, whole - Math.min(...before)) : 0;
    before.push(whole); if (before.length > SUDDEN_FRAMES) before.shift();
    return { flashes, rise, score: Math.max(flashes / FLASHES, rise / SUDDEN) };
  };
}

/** Watches an effect frame by frame, on the tree in use. Yields what was the
 * worst so far: `most` flashes in one second, the most `sudden` rise of the
 * whole tree, a `score` of both (from 1 on it flashes), and when that was. */
export function* watchFlashes(effect, params = {}, { from = 0, seconds = 30 } = {}) {
  const places = strings(), draws = places.map((_, k) => drawer(effect, params, k + 1)), watch = flashWatcher(places);
  let most = 0, sudden = 0, score = 0, at = from;
  for (let f = 0; f < seconds * FPS; f++) {
    const now = watch(draws.map(draw => draw(from + f / FPS)), f);
    most = Math.max(most, now.flashes); sudden = Math.max(sudden, now.rise);
    if (now.score > score) { score = now.score; at = from + f / FPS; }
    yield { most, sudden, score, at };
  }
}

/** The same without holding anything else up: resolves to whether it flashes.
 * `rest` is the pause in ms after every 8 of work. */
export async function flashes(effect, params, seconds = 30, rest = 4) {
  let since = performance.now();
  for (const { score } of watchFlashes(effect, params, { seconds })) {
    if (score >= 1) return true;
    if (performance.now() - since > 8) { await new Promise(r => setTimeout(r, rest)); since = performance.now(); }
  }
  return false;
}

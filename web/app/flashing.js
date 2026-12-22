/* Does it flash? Fast flashing of a large area can be dangerous for people with
 * photosensitive epilepsy, and is unpleasant for many others.
 *
 * The idea is that of the WCAG rule "three flashes": in any second, no large
 * part of the picture may get clearly brighter and darker three times. Here a
 * large part is a third of the tree's height or a quarter of its circumference,
 * and clearly means by a tenth of full brightness and a quarter of its own.
 * Single lights that twinkle do not count, however many there are.
 */
import { drawer, strings } from '../effects/draw.js';

const FPS = 30, STEP = 0.1, SHARE = 0.75, FLASHES = 3;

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

/** Watches an effect frame by frame, on the tree in use. Yields the most
 * flashes in one second so far, and when that was: { most, at }. */
export function* watchFlashes(effect, params = {}, { from = 0, seconds = 30 } = {}) {
  const leds = strings(), draws = leds.map((_, k) => drawer(effect, params, k + 1));
  const parts = leds.map(string => string.map(([height, angle]) => [Math.min(2, Math.floor(height * 3)), 3 + Math.floor(4 * angle / (2 * Math.PI)) % 4]));
  const size = Array(7).fill(0), counters = size.map(counter);
  for (const p of parts.flat(2)) size[p]++;
  let most = 0, at = from;
  for (let f = 0; f < seconds * FPS; f++) {
    const sum = size.map(() => 0);
    draws.forEach((draw, k) => {
      const px = draw(from + f / FPS);
      parts[k].forEach(([band, side], i) => { const v = Math.max(px[i][0], px[i][1], px[i][2]) / 255; sum[band] += v; sum[side] += v; });
    });
    counters.forEach((count, k) => { const now = size[k] ? count(sum[k] / size[k], f) : 0; if (now > most) { most = now; at = from + f / FPS; } });
    yield { most, at };
  }
}
export const isFlashing = most => most >= FLASHES;

/** The same without holding anything else up: resolves to whether it flashes. */
export async function flashes(effect, params, seconds = 30) {
  let since = performance.now();
  for (const { most } of watchFlashes(effect, params, { seconds })) {
    if (isFlashing(most)) return true;
    if (performance.now() - since > 8) { await new Promise(r => setTimeout(r, 4)); since = performance.now(); }
  }
  return false;
}

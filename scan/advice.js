/* What would help the scan most, as words the page has texts for
 * (web/locales/<language>/scan.js).
 */
import { enough } from './start.js';

const quarter = Math.PI / 2;

/** What to do better in a video: a word, or null if it is fine. The worst first. */
export function aboutVideo(view) {
  const { points, leds, width, height, lost, shake, room, glare = 0, cycles } = view, long = Math.max(width, height), few = points.length < Math.max(enough(leds), 0.2 * leds);
  const vs = points.map(p => p.v), us = points.map(p => p.u);
  const tall = points.length ? Math.max(Math.max(...vs) - Math.min(...vs), Math.max(...us) - Math.min(...us)) / long : 0;
  const edge = 0.02 * long, cut = points.filter(({ u, v }) => u < edge || v < edge || u > width - edge || v > height - edge).length;
  if (glare > 45 && (few || lost > 0.3 || shake > 4)) return 'too_bright';
  if (lost > 0.3 || shake > 4) return 'shaky';
  if (room > 90 || (few && room > 60)) return 'bright_room';
  if (cut > 0.01 * points.length + 1) return 'too_close';
  if (tall < 0.4 && points.length < 0.5 * leds) return 'too_far';
  if (cycles < 2) return 'short';
  return few ? 'few' : null;
}

/** Where to film from next: 'front' for the first video, 'left', 'right' or 'between', or 'enough'.
 * `sides` are the angles the videos were taken from, `seen` from how many directions each LED was seen. */
export function whereNext(sides, layout, seen) {
  const taken = (sides || []).filter(s => s !== null).sort((a, b) => a - b);
  if (!taken.length) return 'front';
  // Three places well apart put nearly every light within a quarter of a spacing, and more hardly help.
  const apart = taken.filter((side, i) => !i || side - taken[i - 1] > quarter / 9).length, unseen = seen.filter(n => !n).length / seen.length;
  if (apart >= 3 && taken.at(-1) - taken[0] > 0.75 * quarter && unseen < 0.2) return 'enough';
  const angles = layout.strings.flatMap(s => s.points).map(([x, y]) => Math.atan2(y, x));
  // An LED needs two videos to be placed well. What would one from there add?
  const adds = side => angles.reduce((sum, a, i) => sum + (seen[i] < 2 && Math.cos(a - side) > 0.25 ? (seen[i] ? 0.7 : 1) : 0), 0);
  let best = null, most = 0.07 * angles.length;
  for (let side = taken[0] - quarter; side <= taken.at(-1) + quarter; side += quarter / 9) {
    if (taken.some(t => Math.abs(t - side) < quarter / 5)) continue;
    // Half way round there may be a wall: rather a place not far from the others.
    const far = Math.max(0, taken[0] - side, side - taken.at(-1)), worth = adds(side) * (1 - 0.35 * far / quarter);
    if (worth > most) { most = worth; best = side; }
  }
  if (best === null) return 'enough';
  return best < taken[0] ? 'left' : best > taken.at(-1) ? 'right' : 'between';
}

/* What would help the scan most, as words the page has texts for
 * (shared/locales/<language>/scan.js).
 */
import { enoughRead } from '../lib/led-points.js';

const QUARTER = Math.PI / 2;
/** Two videos from places closer than this are as good as one. */
const APART = QUARTER / 9;
/** A place this near to a video there is already is not worth the way. */
const TOO_NEAR = QUARTER / 5;

/** What to do better in a video: a word, or null if it is fine. The worst first. */
export function aboutVideo(view) {
  const { points, leds, width, height, lost, shake, room, glare = 0, cycles } = view;
  const few = points.length < Math.max(enoughRead(leds), 0.2 * leds), shaky = lost > 0.3 || shake > 4;
  const high = extent(points) / Math.max(width, height);
  if (glare > 45 && (few || shaky)) return 'too_bright';
  if (shaky) return 'shaky';
  if (room > 90 || (few && room > 60)) return 'bright_room';
  if (atTheEdge(points, width, height) > 0.01 * points.length + 1) return 'too_close';
  if (high < 0.4 && points.length < 0.5 * leds) return 'too_far';
  if (cycles < 2) return 'short';
  return few ? 'few' : null;
}
/** How many lights are so near to the edge that others are probably outside. */
function atTheEdge(points, width, height) {
  const edge = 0.02 * Math.max(width, height);
  return points.filter(({ u, v }) => u < edge || v < edge || u > width - edge || v > height - edge).length;
}
/** How large the tree is in the picture, in pixels. */
function extent(points) {
  if (!points.length) return 0;
  const range = values => Math.max(...values) - Math.min(...values);
  return Math.max(range(points.map(p => p.v)), range(points.map(p => p.u)));
}

/** Where to film from next: 'front' for the first video, 'left', 'right' or 'between', or 'enough'.
 * `sides` are the angles the videos were taken from, `seen` from how many directions each LED was seen. */
export function whereNext(sides, layout, seen) {
  const taken = (sides || []).filter(side => side !== null).sort((a, b) => a - b);
  if (!taken.length) return 'front';
  const first = taken[0], last = taken.at(-1);
  // Three places well apart put nearly every light within a quarter of a spacing, and more hardly help.
  const apart = taken.filter((side, i) => i === 0 || side - taken[i - 1] > APART).length;
  const unseen = seen.filter(directions => directions === 0).length / seen.length;
  if (apart >= 3 && last - first > 0.75 * QUARTER && unseen < 0.2) return 'enough';

  const best = bestSide(taken, layout, seen);
  if (best === null) return 'enough';
  if (best < first) return 'left';
  return best > last ? 'right' : 'between';
}
/** The side that would add most to the map, null if none adds enough. */
function bestSide(taken, layout, seen) {
  const angles = layout.strings.flatMap(string => string.points).map(([x, y]) => Math.atan2(y, x));
  // An LED needs two videos to be placed well. What would one from there add?
  const adds = side => angles.reduce((sum, angle, i) => {
    if (seen[i] >= 2 || Math.cos(angle - side) <= 0.25) return sum;
    return sum + (seen[i] === 1 ? 0.7 : 1);
  }, 0);
  const first = taken[0], last = taken.at(-1);
  let best = null, most = 0.07 * angles.length;
  for (let side = first - QUARTER; side <= last + QUARTER; side += APART) {
    if (taken.some(other => Math.abs(other - side) < TOO_NEAR)) continue;
    // Half way round there may be a wall: rather a place not far from the others.
    const beyond = Math.max(0, first - side, side - last), worth = adds(side) * (1 - 0.35 * beyond / QUARTER);
    if (worth > most) {
      most = worth;
      best = side;
    }
  }
  return best;
}

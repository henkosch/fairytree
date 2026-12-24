/* Which points belong to which string. A layout has its strings in the order of
 * strings.json, so whoever changes that order, or takes a string away, must
 * take the points along: otherwise each string plays another one's part.
 */
import { placeOf, sameId } from '../player/drivers/index.js';
import livingRoom from '../shared/trees/living_room.js';
import { widened } from '../shared/trees/look.js';
import naturalTree from '../shared/trees/natural.js';

const USUAL_LEDS = 200;
export const ledsOf = entry => entry.leds ?? USUAL_LEDS;
/** Whether two entries mean the same lights. An id says it best: addresses change. Simulated ones have neither. */
export function sameLights(a, b) {
  if (!a.id || !b.id) return placeOf(a) === placeOf(b);
  return sameId(a.id, b.id) && placeOf({ ...a, address: b.address }) === placeOf(b);
}

/** How a tree of these points stands in the room: the middle of it, how far it reaches from there, and its height. */
export function extentOf(points) {
  const mean = axis => points.reduce((sum, point) => sum + point[axis], 0) / points.length;
  const x = mean(0), y = mean(1), heights = points.map(point => point[2]);
  const reach = Math.max(...points.map(point => Math.hypot(point[0] - x, point[1] - y))) || 1;
  return { x, y, reach, low: Math.min(...heights), high: Math.max(...heights) };
}
/** Where a string probably is on a tree that was measured without it: wound
 * like the others, as high and as wide as the measured points. */
function guess(leds, layout) {
  const { strings: [{ points: natural }] } = naturalTree({ leds: [leds], ...layout.wound, stacked: false });
  const measured = layout.strings.flatMap(string => string.points);
  if (!measured.length) return natural;
  const tree = extentOf(measured);
  // A natural tree stands on the floor, and its trunk is at 0, 0.
  const top = Math.max(...natural.map(point => point[2])) || 1;
  const reach = Math.max(...natural.map(([x, y]) => Math.hypot(x, y))) || 1;
  const wider = tree.reach / reach, higher = (tree.high - tree.low) / top;
  const placed = natural.map(([x, y, z]) => [tree.x + x * wider, tree.y + y * wider, tree.low + z * higher]);
  return placed.map(point => point.map(value => Number(value.toFixed(3))));
}

/** The layout for the strings `after`, from the one that was made for `before`.
 * A string that has no points in it, or too few, gets guessed ones. With no
 * strings left it is kept as it is, and remembers in `of` whose points they are. */
export function carryOver(layout, before, after) {
  const known = layout.strings.map((string, i) => ({ string, entry: before[i] ?? string.of ?? {} }));
  if (!after.length) {
    const whose = ({ driver, id, address, universe, first }) => ({ driver, id, address, universe, first });
    return { ...layout, strings: known.map(({ string, entry }) => ({ ...string, of: whose(entry) })) };
  }
  const strings = after.map(entry => {
    const leds = ledsOf(entry);
    const i = known.findIndex(one => sameLights(one.entry, entry) && one.string.points.length >= leds);
    if (i < 0) return { points: guess(leds, layout), guessed: true };
    // Each one's points only once.
    return known.splice(i, 1)[0].string;
  });
  return { ...layout, strings };
}

/** The layout to play on: the stored one, with points for every string. Null is
 * the ready-made tree, if its strings are as long as ours. What was not measured
 * is as wide as its owner says (shared/trees/look.js). */
export function layoutFor(stored, entries, width) {
  if (stored) return widened(carryOver(stored, entries, entries), width);
  const leds = entries.map(ledsOf), ready = livingRoom.strings.map(string => string.points.length);
  if (leds.length <= ready.length && leds.every((count, i) => count === ready[i])) return null;
  return widened({ ...naturalTree({ leds }), guessed: true }, width);
}

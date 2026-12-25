/* On some strings a few LEDs next to each other always show one colour (`sharing` of the driver, see
 * docs/contracts/driver.md). They blink one number together, so the scan measures where each such group is, as if it
 * were one light, and lays its LEDs along the wire afterwards.
 *
 * `leds` and `sharing` are lists with a number for each string: how many LEDs it has, and how many of them share a colour.
 */
import { groupsOf } from '../../effects/measuring/scan.js';

/** How many LEDs blink each number: a list for all strings together. */
export const togetherOf = (leds, sharing) =>
  groupsOf(leds, sharing).flatMap((count, s) =>
    // The last group has what is left.
    Array.from({ length: count }, (_, group) => Math.min(sharing[s], leds[s] - group * sharing[s])));

/** The place at `along` on the wire through these points, 0 at the first; before the first and after the last it goes
 * straight on. */
function placeAt(points, along) {
  if (points.length === 1) return points[0];
  const k = Math.min(points.length - 2, Math.max(0, Math.floor(along))), part = along - k;
  return points[k].map((value, axis) => Number((value + part * (points[k + 1][axis] - value)).toFixed(3)));
}
/** The LEDs of a string, from the middles of its groups. */
function ledsAmong(points, count, share) {
  if (share === 1) return points;
  return Array.from({ length: count }, (_, led) => placeAt(points, (led - (share - 1) / 2) / share));
}

/** What the solver has found for the groups (worker/solve.js), for each LED. */
export function forEachLed(found, leds, sharing) {
  const groups = groupsOf(leds, sharing);
  const firsts = groups.map((_, s) => groups.slice(0, s).reduce((sum, count) => sum + count, 0));
  const one = ({ layout, seen, ...rest }) => ({
    ...rest,
    layout: { strings: layout.strings.map(({ points }, s) => ({ points: ledsAmong(points, leds[s], sharing[s]) })) },
    seen: leds.flatMap((count, s) => Array.from({ length: count }, (_, led) => seen[firsts[s] + Math.floor(led / sharing[s])])),
  });
  return { ...one(found), other: found.other && one(found.other) };
}

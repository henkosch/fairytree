/* A map that lights brought along: some know where their LEDs are, because their
 * owner measured them with the maker's own app. Such a map has the right shape and
 * nothing else: no size, no place on the tree, and its height and its width may be
 * in different units (docs/contracts/driver.md). So it is fitted into the room that
 * the string has now, by the answers about the winding or beside the others that
 * were measured.
 */
import { turnsOf } from '../scan/worker/solve.js';
import { extentOf } from './layout-points.js';

const FRONT = Math.PI / 4;               // the page looks at the tree from here, so the side it was measured from goes here
const FLAT = 0.1;                        // less deep than this part of its width: it was measured from one side only

const isPoint = point => Array.isArray(point) && point.length === 3 && point.every(Number.isFinite);
/** Whether a map can be meant for a string with so many LEDs. */
export const isMapFor = (map, leds) => Array.isArray(map) && map.length >= leds && map.every(isPoint);

function sizeAlong(map, axis) {
  const values = map.map(point => point[axis]);
  return Math.max(...values) - Math.min(...values);
}
/** A picture from one side does not say what is in front of the trunk and what behind it, or how high it is. */
export const isFlat = map => sizeAlong(map, 1) < FLAT * sizeAlong(map, 0) || !sizeAlong(map, 2);

/** The points of a string by its map. `room`: the points it has had so far. `clockwise`: which way the wire goes
 * round, if its owner said so: nobody can tell for sure whether a map is not its own mirror image. */
export function fitted(map, room, clockwise) {
  const from = extentOf(map), to = extentOf(room), turns = turnsOf(map.flat(), [map.length]);
  const isClockwise = turns < 0, isMirrored = Math.abs(turns) >= 1 && clockwise === !isClockwise;
  const wider = to.reach / from.reach, higher = (to.high - to.low) / (from.high - from.low);
  // From the front, x of the map is to the right and y is away.
  const cos = Math.cos(FRONT + Math.PI / 2), sin = Math.sin(FRONT + Math.PI / 2);
  return map.map(([right, away, up]) => {
    const x = wider * (right - from.x), y = wider * (away - from.y) * (isMirrored ? -1 : 1);
    const point = [to.x + cos * x - sin * y, to.y + sin * x + cos * y, to.low + higher * (up - from.low)];
    return point.map(value => Number(value.toFixed(3)));
  });
}

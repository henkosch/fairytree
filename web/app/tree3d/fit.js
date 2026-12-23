/* Where the tree stands in the room, and how large it is. */
import * as THREE from '../../vendor/three/three.module.min.js';
import { FIRS } from './kinds.js';
import { sizeOf } from './size.js';

/** Where the trunk stands: in the corner of the room, in metres. */
export const CENTER = { x: 0.95, z: 0.95 };
const FLOOR = 0.3; // the lowest LED's height
export const HEIGHT = 1.48; // from the lowest LED to the highest, if nobody says otherwise
const REACH = 0.88; // no LED further from the trunk: there is a wall

/** Places the LEDs in the room, and finds the fir that fits them: just wide
 * enough around the LEDs, which sit in the branches, not at the tips.
 * `strings` as useTree makes them: { height, angle, x, y, z } for each LED; `high`
 * is the height in metres from the lowest LED to the highest, `kind` one of FIRS. */
export function fit(strings, { high = HEIGHT, kind = 'nordmann' } = {}) {
  const all = strings.flat();
  const highest = Math.max(1e-6, ...all.map(L => L.z));
  const widest = Math.max(1e-6, ...all.map(L => Math.hypot(L.x, L.y)));
  const k = Math.min(high / highest, REACH / widest);
  const size = sizeOf(high);
  const top = highest * k + 0.42 * size;
  const need = all
    .map(
      ({ x, y, z }) =>
        (Math.hypot(x, y) * k) / Math.max(0.15, 1 - (FLOOR * size + z * k - 0.22 * size) / (top - 0.18 * size)),
    )
    .sort((a, b) => a - b);
  const radius = Math.min(1, FIRS[kind].wide * Math.max(0.3 * size, 1.08 * need[Math.floor(need.length * 0.9)]));
  // The layout is x, y on the floor and z up; in the drawing y is up. Putting
  // the layout's y along the drawing's x (and x along z) keeps the turns of
  // the string going the same way as on the real tree, not mirrored.
  const leds = strings.map(s =>
    s.map(({ x, y, z }) => new THREE.Vector3(CENTER.x + y * k, FLOOR * size + z * k, CENTER.z + x * k)),
  );
  return { shape: { top, radius, size, center: CENTER }, leds };
}

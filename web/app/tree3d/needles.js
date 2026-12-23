/* The needles of the fir, each a thin triangle, and the arrays they are for the
 * graphics card. There are some 230 000, so nothing here makes objects.
 */
import * as THREE from '../../vendor/three/three.module.min.js';
import { nearestOf } from './nearest.js';

const UP = new THREE.Vector3(0, 1, 0);
/** The dark greens are stored so many times as bright, to use the whole range of a byte. */
export const TINT_SCALE = 5;

/** The needles as arrays for the graphics card, three corners each. Every
 * second needle comes in the first half, so a slow phone can draw only that
 * half and still has the whole tree. Small numbers go as bytes. */
function packed({ rows, count: m }) {
  const half = Math.ceil(m / 2);
  const out = {
    position: new Float32Array(m * 9),
    normal: new Int8Array(m * 12),
    tint: new Uint8Array(m * 12),
    near: new Uint16Array(m * 12),
    nearW: new Float32Array(m * 12),
  };
  for (let j = 0; j < m; j++) {
    const at = j % 2 ? half + (j - 1) / 2 : j / 2;
    const row = j * ROW;
    for (let q = 0; q < 9; q++) out.position[at * 9 + q] = rows[row + q];
    for (let k = 0; k < 3; k++) {
      const o = (at * 3 + k) * 4;
      const light = k === 2 ? 1.35 : 1; // the tip is a little lighter
      for (let q = 0; q < 3; q++) {
        out.normal[o + q] = Math.round(rows[row + 9 + q] * 127);
        out.tint[o + q] = Math.min(255, Math.round(rows[row + 12 + q] * light * TINT_SCALE * 255));
      }
      out.tint[o + 3] = Math.round(rows[row + 15] * 255);
      for (let q = 0; q < 4; q++) {
        out.near[o + q] = rows[row + 16 + q];
        out.nearW[o + q] = rows[row + 20 + q];
      }
    }
  }
  return out;
}
/** The needles that have grown, a row of numbers for each: three corners, the
 * normal, the colour, how open it stands, its four LEDs and their weights. An object
 * for each took several times as long. */
const ROW = 24;
function openRows() {
  return {
    rows: new Float64Array(ROW * 4096),
    count: 0,
    /** Where the next one goes. */
    next() {
      if (ROW * (this.count + 1) > this.rows.length) {
        const more = new Float64Array(2 * this.rows.length);
        more.set(this.rows);
        this.rows = more;
      }
      return ROW * this.count++;
    },
  };
}

/** `leds` holds every LED's x, y, z in a row; `size` is that of the tree (fit.js), and `thick` that of a needle. */
export function openNeedles(leds, { size, thick }) {
  const nearest = nearestOf(leds);
  const grown = openRows();
  // Used again for every needle.
  const V = THREE.Vector3;
  const a = new V();
  const b = new V();
  const c = new V();
  const wide = new V();
  const n = new V();
  const ab = new V();
  const ac = new V();
  /** One needle at the point `p` in the direction `d`. `ao` is how open it stands, 0 to 1. `side` becomes the
   * direction beside it: nobody but the caller knows whether that matters. */
  function add(p, d, len, { colour, shade, ao, side }) {
    side.crossVectors(d, UP);
    if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
    // Wider than a real needle: fewer of them have to cover as much.
    wide.crossVectors(d, side).normalize().cross(d).normalize().multiplyScalar(thick);
    a.copy(p).sub(wide);
    b.copy(p).add(wide);
    c.copy(d).multiplyScalar(len).add(p);
    n.crossVectors(d, wide).normalize();
    // The front face looks up: from below the silvery underside shows.
    if (n.y < 0) n.negate();
    const flipped = ab.subVectors(b, a).cross(ac.subVectors(c, a)).dot(n) < 0;
    const [one, two] = flipped ? [b, a] : [a, b];
    const row = grown.next();
    const to = grown.rows;
    to[row] = one.x;
    to[row + 1] = one.y;
    to[row + 2] = one.z;
    to[row + 3] = two.x;
    to[row + 4] = two.y;
    to[row + 5] = two.z;
    to[row + 6] = c.x;
    to[row + 7] = c.y;
    to[row + 8] = c.z;
    to[row + 9] = n.x;
    to[row + 10] = n.y;
    to[row + 11] = n.z;
    to[row + 12] = colour[0] * shade;
    to[row + 13] = colour[1] * shade;
    to[row + 14] = colour[2] * shade;
    to[row + 15] = ao;
    const best = nearest(c.copy(p).addScaledVector(d, len / 2));
    for (let k = 0; k < 4; k++) {
      const near2 = best[k][0] * size * size;
      to[row + 16 + k] = best[k][1];
      to[row + 20 + k] = 1 / (near2 + 0.0005) - 1 / (near2 + 0.05);
    }
  }
  return {
    add,
    /** Those that have grown since the last call, or null. */
    take() {
      const out = grown.count ? packed(grown) : null;
      grown.count = 0;
      return out;
    },
  };
}

/* Seeded random numbers and smooth noise: the same seed always gives the
 * same effect, on every string and in the browser.
 */
import { smooth } from './math.js';

// Seeded random numbers: mulberry32 after a hash of the seed.
function mix(seed) {
  let s = Math.floor(seed) >>> 0;
  s = Math.imul(s ^ (s >>> 16), 0x85ebca6b);
  s = Math.imul(s ^ (s >>> 13), 0xc2b2ae35);
  return (s ^ (s >>> 16)) >>> 0;
}
const STEP = 0x6D2B79F5;
function scramble(s) {
  let t = Math.imul(s ^ (s >>> 15), s | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export function Random(seed) {
  let s = mix(seed);
  const random = () => {
    s = (s + STEP) | 0;
    return scramble(s);
  };
  return {
    random,
    uniform: (a, b) => a + (b - a) * random(),
    randrange: n => Math.floor(random() * n),
    choice: arr => arr[Math.floor(random() * arr.length)],
  };
}
/** The first number of Random(n), without making the generator: noise asks for it a hundred thousand times a second. */
export const h01 = n => scramble((mix(n) + STEP) | 0);

/** Smooth value noise in 0..1. */
export function noise(seed, x) {
  const i = Math.floor(x), u = x - i;
  const a = h01(seed * 7919 + i), b = h01(seed * 7919 + i + 1);
  return a + (b - a) * smooth(u);
}
/** Smooth 3D value noise in 0..1: the eight corners of the cell around the point, blended. */
export function noise3(seed, x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const u = smooth(x - xi), v = smooth(y - yi), w = smooth(z - zi), z0 = zi * 13, z1 = (zi + 1) * 13;
  const left = mix(seed * 7919 + xi), right = mix(seed * 7919 + (xi + 1));
  const a = mix(left + yi * 7), b = mix(right + yi * 7), c = mix(left + (yi + 1) * 7), d = mix(right + (yi + 1) * 7);
  return mix(a + z0) / 4294967296 * (1 - u) * (1 - v) * (1 - w) + mix(b + z0) / 4294967296 * u * (1 - v) * (1 - w)
    + mix(c + z0) / 4294967296 * (1 - u) * v * (1 - w) + mix(d + z0) / 4294967296 * u * v * (1 - w)
    + mix(a + z1) / 4294967296 * (1 - u) * (1 - v) * w + mix(b + z1) / 4294967296 * u * (1 - v) * w
    + mix(c + z1) / 4294967296 * (1 - u) * v * w + mix(d + z1) / 4294967296 * u * v * w;
}
export const fbm3 = (seed, x, y, z) => (2 * noise3(seed, x, y, z) + noise3(seed + 1, 2 * x, 2 * y, 2 * z)) / 3;

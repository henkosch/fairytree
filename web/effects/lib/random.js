/* Seeded random numbers and smooth noise: the same seed always gives the
 * same effect, on both strings and in the browser.
 */
import { mod, smooth } from './math.js';

// Seeded random numbers: mulberry32 after a hash of the seed.
function mix(seed) {
  let s = (mod(Math.floor(seed), 4294967296)) >>> 0;
  s = Math.imul(s ^ (s >>> 16), 0x85ebca6b);
  s = Math.imul(s ^ (s >>> 13), 0xc2b2ae35);
  return (s ^ (s >>> 16)) >>> 0;
}
export function Random(seed) {
  let s = mix(seed);
  const random = () => {
    s = (s + 0x6D2B79F5) | 0;
    let t = Math.imul(s ^ (s >>> 15), s | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    random,
    uniform: (a, b) => a + (b - a) * random(),
    randrange: n => Math.floor(random() * n),
    choice: arr => arr[Math.floor(random() * arr.length)],
  };
}
export const h01 = n => Random(n).random();

/** Smooth value noise in 0..1. */
export function noise(seed, x) {
  const i = Math.floor(x), u = x - i;
  const a = h01(seed * 7919 + i), b = h01(seed * 7919 + i + 1);
  return a + (b - a) * smooth(u);
}
const hash3 = (s, x, y, z) => mix(mix(mix(s * 7919 + x) + y * 7) + z * 13) / 4294967296;
/** Smooth 3D value noise in 0..1. */
export function noise3(seed, x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const u = smooth(x - xi), v = smooth(y - yi), w = smooth(z - zi);
  let out = 0;
  for (let c = 0; c < 8; c++) {
    const dx = c & 1, dy = (c >> 1) & 1, dz = c >> 2;
    out += hash3(seed, xi + dx, yi + dy, zi + dz) * (dx ? u : 1 - u) * (dy ? v : 1 - v) * (dz ? w : 1 - w);
  }
  return out;
}
export const fbm3 = (seed, x, y, z) => (2 * noise3(seed, x, y, z) + noise3(seed + 1, 2 * x, 2 * y, 2 * z)) / 3;

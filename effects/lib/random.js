/* Chance that is the same everywhere: the same seed always gives the same
 * effect, on every string and in every browser.
 */
import { smooth } from './curves.js';

const MOST = 4294967296;            // 2 ** 32: the numbers in here are whole ones below it
/** Stirs a number until nothing in it reminds of the number before (murmur3's last step). */
function stirred(seed) {
  let s = Math.floor(seed) >>> 0;
  s = Math.imul(s ^ (s >>> 16), 0x85ebca6b);
  s = Math.imul(s ^ (s >>> 13), 0xc2b2ae35);
  return (s ^ (s >>> 16)) >>> 0;
}
const STEP = 0x6D2B79F5;
/** One number, 0 to 1, from the state of a generator (mulberry32). */
function drawn(state) {
  let t = Math.imul(state ^ (state >>> 15), state | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / MOST;
}
/** Random numbers that can be repeated. A fresh one for each event, from the event's number.
 * Seeds are whole numbers: what stands behind the point does not count. */
export function Random(seed) {
  let state = stirred(seed);
  const random = () => {
    state = (state + STEP) | 0;
    return drawn(state);
  };
  return {
    random,
    uniform: (from, to) => from + (to - from) * random(),
    randrange: n => Math.floor(random() * n),
    choice: list => list[Math.floor(random() * list.length)],
  };
}
/** One number, 0 to 1, for a whole number: the first one of Random(number), without
 * making the generator. noise asks for it a hundred thousand times a second.
 * chanceOf(7.2) is chanceOf(7): for something between the numbers there is noise(line, x). */
export const chanceOf = number => drawn((stirred(number) + STEP) | 0);
/** The seed of an effect; one that has none in its defaults gets 1. */
export const seedOf = ({ seed = 1 }) => seed;

/** Smooth chance along a line, 0 to 1. Each `line`, a whole number, wanders in its own way. */
export function noise(line, x) {
  const i = Math.floor(x), before = chanceOf(line * 7919 + i), after = chanceOf(line * 7919 + i + 1);
  return before + (after - before) * smooth(x - i);
}
/** The same in space, 0 to 1: the eight corners of the cell around the point, blended. */
export function noise3(line, x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), low = zi * 13, high = (zi + 1) * 13;
  const u = smooth(x - xi), v = smooth(y - yi), w = smooth(z - zi);
  // The four upright edges of the cell, by their x and y.
  const left = stirred(line * 7919 + xi), right = stirred(line * 7919 + (xi + 1));
  const e00 = stirred(left + yi * 7), e10 = stirred(right + yi * 7);
  const e01 = stirred(left + (yi + 1) * 7), e11 = stirred(right + (yi + 1) * 7);
  return stirred(e00 + low) / MOST * (1 - u) * (1 - v) * (1 - w)
    + stirred(e10 + low) / MOST * u * (1 - v) * (1 - w)
    + stirred(e01 + low) / MOST * (1 - u) * v * (1 - w)
    + stirred(e11 + low) / MOST * u * v * (1 - w)
    + stirred(e00 + high) / MOST * (1 - u) * (1 - v) * w
    + stirred(e10 + high) / MOST * u * (1 - v) * w
    + stirred(e01 + high) / MOST * (1 - u) * v * w
    + stirred(e11 + high) / MOST * u * v * w;
}
/** noise3 with finer detail in it ("fractal Brownian motion", of two sizes). */
export const fbm3 = (line, x, y, z) => (2 * noise3(line, x, y, z) + noise3(line + 1, 2 * x, 2 * y, 2 * z)) / 3;

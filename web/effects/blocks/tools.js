/* What makes every block smooth and lively, whatever its settings. */
import { mod, clamp, smooth, lerp3 } from '../lib/math.js';
import { h01, noise } from '../lib/random.js';

/** Nothing moves at an even pace: time that hurries and lingers by turns, but never goes back. */
export const uneven = (t, seed) => t + 3 * noise(seed, t / 7) - 1.5;
/** The width of something moving `speed` LED spacings a second: the faster, the
 * softer, or it would jump from bulb to bulb and flicker. */
export const soft = (width, speed) => Math.hypot(width, 0.1 * speed);
/** A bulb's own slow breath: 1, or down to 1 - depth. */
export const breath = (t, seed, id, depth = 0.45) => 1 - depth * noise(seed * 1000 + id, 1.6 * t + 10 * h01(id));
/** From 0 to 1 as x goes from a to b, gently at both ends. */
export const rise = (x, a, b) => smooth(clamp((x - a) / (b - a), 0, 1));

export const pick = (colors, k) => colors[mod(k, colors.length)];
/** Colours sliding into one another, round and round: x = 0, 1, 2... are the pure
 * ones, and each lasts a while, as the mixtures are less beautiful. */
export function between(colors, x) {
  const k = Math.floor(x);
  return colors.length === 1 ? colors[0] : lerp3(pick(colors, k), pick(colors, k + 1), rise(x - k, 0.25, 0.75));
}
/** The colour of the k-th of `n` things. If there are more colours than things,
 * each thing slides on to the next colour from time to time, so all get their turn. */
export const turnOf = (colors, k, n, t) => (colors.length > n ? between(colors, k + t / 8) : pick(colors, k));
/** The same colour with some white in it, for the brightest point of something:
 * warm colours go towards candlelight, or red would turn pink. */
export const lighter = (tint, much) => lerp3(tint, tint[2] < 0.35 * tint[0] ? [255, 190, 90] : [255, 240, 225], much);
/** How often, from an amount of 0..1: a quarter as often to four times as often. */
export const often = amount => 4 ** (2 * amount - 1);

/** Things that start `every` apart, each up to one `every` late, and last
 * `lasts`: calls use(k) for all that can be seen at t. */
export function recent(t, every, lasts, use) {
  for (let k = Math.floor((t - lasts) / every) - 1; k <= Math.floor(t / every); k++) use(k);
}

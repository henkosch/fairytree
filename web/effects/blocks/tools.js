/* What every block needs, whatever its settings. */
import { between, pick } from '../lib/colour.js';
import { chanceOf, noise } from '../lib/random.js';

/** A bulb's own slow breath: 1, or down to 1 - depth. */
export const breath = (t, seed, id, depth = 0.45) => 1 - depth * noise(seed * 1000 + id, 1.6 * t + 10 * chanceOf(id));
/** The colour of the k-th of `n` things. If there are more colours than things,
 * each thing slides on to the next colour from time to time, so all get their turn. */
export const turnOf = (colors, k, n, t) => (colors.length > n ? between(colors, k + t / 8) : pick(colors, k));
/** How often, from an amount of 0..1: a quarter as often to four times as often. */
export const often = amount => 4 ** (2 * amount - 1);

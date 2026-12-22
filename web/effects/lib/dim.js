/* For the night effects: dim light, half of the bulbs, slow glimmers. These do
 * not use settle(): its colour rules are for bright scenes.
 */
import { clamp, rgb, smooth } from './math.js';
import { h01, noise } from './random.js';
import { geo, bulbId } from './tree.js';

/** Nothing may dazzle in the dark: above 45 the light is squeezed, up to about 80. */
export const dimmed = out => out.map(px => {
  const m = Math.max(px[0], px[1], px[2]), s = m > 45 ? (45 + 38 * (1 - Math.exp(-(m - 45) / 60))) / m : 1;
  return rgb(px[0] * s, px[1] * s, px[2] * s);
});
/** 0..1: whether a bulb is one of the lit half; over minutes they swap. */
export const awake = (t, p, id) => smooth(clamp((noise(p.seed * 70 + id, t / 40 + 30 * h01(id * 13)) - 0.42) / 0.16, 0, 1));
/** A bulb's own slow breath, 0..1. */
export const slow = (t, p, id, pace = 5) => noise(p.seed * 90 + id, t / (pace * (0.7 + 0.8 * h01(id * 17))) + 40 * h01(id * 19));
/** Now and then one bulb in many glows up for a few seconds, 0..1. */
export const glimmer = (t, p, id, pace = 4, rare = 0.72) => smooth(clamp((noise(p.seed * 110 + id, t / pace + 60 * h01(id * 23)) - rare) / (1 - rare), 0, 1));
export const byNight = (p, colour) => dimmed(geo(p).map((L, i) => colour(L, bulbId(p, i))));

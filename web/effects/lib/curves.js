/* How light comes, goes and ends: every curve is soft, because a bulb that
 * jumps is seen at once.
 */
import { clamp } from './math.js';

/** A share of the way, 0 to 1, gentle at both ends. */
export const smooth = x => x * x * (3 - 2 * x);
/** From 0 to 1 while x goes from one number to another, gently at both ends.
 * Use it instead of a sudden `if`: rise(age, 0, 2) comes up in two seconds. */
export const rise = (x, from, to) => smooth(clamp((x - from) / (to - from), 0, 1));
/** A soft edge on both sides: 1 in the middle, 0.6 at `width` from it, nothing at three times that.
 * bell(distance(place, point), 2) is a ball of light, bell(place.z - 10, 1) a level ring. */
export const bell = (away, width) => Math.exp(-0.5 * (away / width) ** 2);
/** Dying away: 1 when it begins, a third after `fade`, a twentieth after three times that; before
 * it begins 0. decay(age, 1.5) is the glow after a flash, decay(behind, 4) that behind a wave, in LED spacings. */
export const decay = (age, fade) => (age < 0 ? 0 : Math.exp(-age / fade));
/** The light of something that lives for a while: up in `up` seconds, down in the last `down` seconds. */
export const comeAndGo = (age, lasts, up, down) => rise(age, 0, up) * rise(lasts - age, 0, down);
/** A wave between -1 and 1 as light, 0 to 1: the sharper, the narrower its crests and
 * the wider the dark between them. crests(Math.cos(3 * angle), 4) are three soft upright beams. */
export const crests = (wave, sharpness) => (0.5 + 0.5 * wave) ** sharpness;
/** Light that winds round the trunk: 1 at the angle 0, dark on the other side of the tree, and no
 * seam between. The sharper, the narrower: ribbon(place.angle - 2 * time, 9) is a beam that goes round. */
export const ribbon = (angle, sharpness) => Math.exp(sharpness * (Math.cos(angle) - 1));
/** One quick flash: up in `up` seconds, then dying away. */
export function blink(age, up, down) {
  if (age < 0) return 0;
  return age < up ? age / up : Math.exp(-(age - up) / down);
}
/** One stroke of music, `age` in beats: up in a few frames, held for a moment, then falling away. */
export function hit(age, fall = 3) {
  if (age < 0) return 0;
  return smooth(Math.min(1, age / 0.2)) * Math.exp(-fall * Math.max(0, age - 0.4));
}
/** The width of something that moves `speed` LED spacings a second: the faster, the
 * softer, or it would jump from bulb to bulb and flicker. */
export const soft = (width, speed) => Math.hypot(width, 0.1 * speed);

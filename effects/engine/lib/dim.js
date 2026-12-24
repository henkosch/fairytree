/* For the night effects: dim light, half of the bulbs, slow glimmers. These do
 * not use settle(): its colour rules are for bright scenes.
 */
import { clamp } from '../../../shared/math/math.js';
import { smooth } from '../../../shared/math/curves.js';
import { rgb } from './colour.js';
import { chanceOf, noise, seedOf } from '../../../shared/math/random.js';
import { bulbId, placesOf } from './tree.js';

/** Up to this brightness (of 255) light stays as it is; above it is squeezed, up to about 80. */
const DAZZLES_FROM = 45;
/** The last step by night, instead of settle(): nothing may dazzle in the dark. */
export const dimmed = picture => picture.map(([red, green, blue]) => {
  const most = Math.max(red, green, blue), over = most - DAZZLES_FROM;
  const scale = over > 0 ? (DAZZLES_FROM + 38 * (1 - Math.exp(-over / 60))) / most : 1;
  return rgb(red * scale, green * scale, blue * scale);
});
/** Paints every LED by itself, and dim: colourOf(place, number). */
export const byNight = (settings, colourOf) =>
  dimmed(placesOf(settings).map((place, index) => colourOf(place, bulbId(settings, index))));

/** Whether a bulb is one of the lit half, 0 to 1; over minutes they swap. */
export function awake(time, settings, number) {
  const lot = noise(seedOf(settings) * 70 + number, time / 40 + 30 * chanceOf(number * 13));
  return smooth(clamp((lot - 0.42) / 0.16, 0, 1));
}
/** A bulb's own slow breath, 0 to 1; a change takes about `pace` seconds. */
export function slow(time, settings, number, pace = 5) {
  const own = pace * (0.7 + 0.8 * chanceOf(number * 17));
  return noise(seedOf(settings) * 90 + number, time / own + 40 * chanceOf(number * 19));
}
/** How a bulb lives through the night, 0 to 1: half of them are asleep, the others breathe slowly
 * and never sink below `least`. */
export const sleepy = (time, settings, number, least = 0.35) =>
  awake(time, settings, number) * (least + (1 - least) * slow(time, settings, number));
/** Now and then one bulb in many glows up for a few seconds, 0 to 1. */
export function glimmer(time, settings, number, pace = 4, rare = 0.72) {
  const lot = noise(seedOf(settings) * 110 + number, time / pace + 60 * chanceOf(number * 23));
  return smooth(clamp((lot - rare) / (1 - rare), 0, 1));
}

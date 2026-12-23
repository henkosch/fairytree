/* Patterns along the wire: the first effects are of this kind, from before the
 * tree was measured. People see the tree and not the wire, so a new one should not be.
 */
import { addTo } from './colour.js';
import { distance, mod } from './math.js';
import { ZTOP, placesOf, strings } from './tree.js';

/** LEDs in a standard string: what the patterns are made for. */
const STANDARD_LEDS = 200;
/** What was worked out about a string, by its LEDs: another tree has others. */
const spacings = new WeakMap();
/** The average distance between neighbours on a string. */
function spacingOf(leds) {
  if (!spacings.has(leds)) {
    const all = leds.slice(1).reduce((sum, led, i) => sum + distance(led, leds[i]), 0);
    spacings.set(leds, all / Math.max(1, leds.length - 1) || 1);
  }
  return spacings.get(leds);
}
/** The wire of the string being drawn. LEDs count as one `step` of wire
 * each, less where they are packed closer than on the standard tree. Patterns
 * are painted on a stretch of `size` LEDs, `length` steps of wire: 200 or some
 * more. repeat() puts it on the string, over and over on a long one; a short
 * one shows its beginning. */
export function wire(settings) {
  const leds = placesOf(settings), step = Math.min(1, spacingOf(leds));
  const laps = Math.max(1, Math.round(leds.length * step / STANDARD_LEDS));
  const size = Math.ceil(Math.max(leds.length / laps, STANDARD_LEDS / step));
  return { step, size, length: size * step };
}
export const repeat = (settings, pattern) => placesOf(settings).map((_, i) => pattern[i % pattern.length]);
/** Adds a soft light on the wire, its place and width in steps of wire. For patterns
 * that go round and round it wraps from the end to the start; a light with a
 * place on the tree must not. */
export function spot(picture, step, center, width, colour, strength = 1, wraps = true) {
  if (strength <= 0) return;
  const at = center / step, w = width / step, reach = Math.floor(3.5 * w + 1), nearest = Math.round(at);
  for (let i = nearest - reach; i <= nearest + reach; i++) {
    const led = picture[wraps ? mod(i, picture.length) : i];
    if (led) addTo(led, colour, strength * Math.exp(-0.5 * ((i - at) / w) ** 2));
  }
}

const besideFirst = new WeakMap();
/** Whether a string goes up the tree together with the first. */
function isBesideFirst(leds) {
  const first = strings[0];
  if (leds.length !== first.length) return false;
  if (!besideFirst.has(leds)) {
    const apart = leds.reduce((sum, led, i) => sum + Math.abs(led.z - first[i].z), 0) / leds.length;
    besideFirst.set(leds, apart < 0.2 * ZTOP);
  }
  return besideFirst.get(leds);
}
/** For effects that take every string for a copy of the first, wound beside
 * it: the first string's LEDs if that is so, else the string's own. */
export const likeFirst = settings => (isBesideFirst(placesOf(settings)) ? strings[0] : placesOf(settings));

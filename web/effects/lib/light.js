/* Painting a picture: a colour for every LED of a string. Everything is added
 * up first, and the last step (settle) makes colours of it that LEDs can show.
 */
import { clamp, distance, mod } from './math.js';
import { smooth } from './curves.js';
import { addTo, rgb, tintTo } from './colour.js';
import { bulbId, placesOf, wide } from './tree.js';

/** A picture of so many LEDs in one colour, to paint on. */
export function canvas(size, [red, green, blue]) {
  const picture = [];
  for (let index = 0; index < size; index++) picture.push([red, green, blue]);
  return picture;
}
/** The string that is being drawn, in one colour. */
export const blank = (settings, colour) => canvas(placesOf(settings).length, colour);

/** Under this strength nothing can be seen. */
const FAINTEST = 0.002;
/** A ball of light reaches so many times its size. What it still has there is
 * taken off, so it ends at nothing instead of a step. */
export const GLOW_REACH = 3.2;
const GLOW_EDGE = Math.exp(-0.5 * GLOW_REACH ** 2);
/** How bright such a ball is at a place inside its reach, by the square of the distance from its middle. */
export const ballLight = (strength, away2, width) =>
  strength * (Math.exp(-0.5 / (width * width) * away2) - GLOW_EDGE) / (1 - GLOW_EDGE);
/** Adds a soft ball of light at a point of the room. */
export function glow(picture, places, point, size, colour, strength = 1) {
  if (strength <= FAINTEST) return;
  const { x, y, z } = point, width = wide(size), reach = GLOW_REACH * width;
  for (let i = 0; i < places.length; i++) {
    const place = places[i], dz = place.z - z;
    if (dz > reach || dz < -reach) continue;                 // most LEDs are dealt with here
    const dx = place.x - x, dy = place.y - y, away2 = dx * dx + dy * dy + dz * dz;
    if (away2 > reach * reach) continue;
    addTo(picture[i], colour, ballLight(strength, away2, width));
  }
}
/** Puts a solid light on a point of the room: it hides what was painted there
 * before, so its colour stays its own. */
export function cover(picture, places, point, size, colour, strength = 1) {
  if (strength <= FAINTEST) return;
  const width = wide(size), reach = 2.9 * width;
  for (let i = 0; i < places.length; i++) {
    if (Math.abs(places[i].z - point.z) > reach) continue;
    // Solid in the middle, soft at the edge.
    const hides = 1.25 * Math.exp(-0.5 * (distance(places[i], point) / width) ** 2) - 0.02;
    if (hides > 0) tintTo(picture[i], colour, strength * Math.min(1, hides));
  }
}
/** Adds a soft light on the wire, its place and width in steps of wire (see
 * wire()). For patterns that go round and round it wraps from the end to the
 * start; a light with a place on the tree must not. */
export function spot(picture, step, center, width, colour, strength = 1, wraps = true) {
  if (strength <= 0) return;
  const at = center / step, w = width / step, reach = Math.floor(3.5 * w + 1), nearest = Math.round(at);
  for (let i = nearest - reach; i <= nearest + reach; i++) {
    const led = picture[wraps ? mod(i, picture.length) : i];
    if (led) addTo(led, colour, strength * Math.exp(-0.5 * ((i - at) / w) ** 2));
  }
}

/** From this brightness on (of 255) an LED shows a mixed colour as it is meant. */
const TRUE_FROM = 65;
/** The last step. Overbright LEDs are scaled whole, so they keep their colour. In dim
 * ones only the leading colour stays: the LEDs show their lowest green and blue
 * steps too strongly, so a dim mixed colour would turn green or lilac. */
export const settle = picture => picture.map(([red, green, blue]) => {
  const strongest = Math.max(red, green, blue);
  const scale = Math.min(1, 255 / Math.max(strongest, 1)), top = strongest * scale;
  if (top >= TRUE_FROM) return rgb(red * scale, green * scale, blue * scale);
  // Blended, not a threshold: an LED wavering around one would flicker.
  const kept = smooth(clamp((top - 15) / 50, 0, 1)), most = Math.max(top, 1e-6);
  const cleaned = v => v * scale * (kept + (1 - kept) * smooth(clamp((v * scale / most - 0.3) / 0.7, 0, 1)));
  return rgb(cleaned(red), cleaned(green), cleaned(blue));
});
/** The last step without any cleaning: for patterns that measure the LEDs, and old effects tuned without it. */
export const finish = picture => picture.map(([red, green, blue]) => rgb(red, green, blue));
/** Paints every LED by itself: colourOf(height, angle, place, number). */
export const paintBy = (settings, colourOf) =>
  settle(placesOf(settings).map((place, index) => colourOf(place.height, place.angle, place, bulbId(settings, index))));

/* Colours are [red, green, blue], 0 to 255. While a picture is painted they may
 * be brighter than that and need not be whole numbers.
 */
import { mod } from '../../../shared/math/math.js';
import { rise } from '../../../shared/math/curves.js';

const byte = v => Math.min(255, Math.max(0, Math.round(v)));
/** A colour an LED can show: whole numbers from 0 to 255. */
export const rgb = (red, green, blue) => [byte(red), byte(green), byte(blue)];
/** A colour between two others: 0 is the first, 1 the second. */
export const mix = (first, second, amount) => [
  first[0] + (second[0] - first[0]) * amount,
  first[1] + (second[1] - first[1]) * amount,
  first[2] + (second[2] - first[2]) * amount,
];
/** The same colour, brighter or darker. */
export const shade = (colour, level) => [colour[0] * level, colour[1] * level, colour[2] * level];
/** Adds light to a colour: shade(light, strength) on top of what is there. */
export function addTo(colour, light, strength) {
  colour[0] += light[0] * strength;
  colour[1] += light[1] * strength;
  colour[2] += light[2] * strength;
}
/** Moves a colour towards another one, so a light passing by stays pure. */
export function tintTo(colour, light, strength) {
  for (let part = 0; part < 3; part++) colour[part] += (light[part] - colour[part]) * strength;
}

/** A colour from a scale of [where, colour] steps, the lowest first. Outside it stays the first or the last. */
export function ramp(stops, x) {
  if (x <= stops[0][0]) return [...stops[0][1]];
  for (let k = 1; k < stops.length; k++) {
    const [from, below] = stops[k - 1], [to, above] = stops[k];
    if (x <= to) return mix(below, above, (x - from) / (to - from));
  }
  return [...stops.at(-1)[1]];
}
/** One of a list, by its whole number; the list begins again and again, so every number will do. */
export const pick = (colours, number) => colours[mod(number, colours.length)];
/** Round and round a list of colours: x = 0, 1, 2 ... are the pure ones, and each
 * lasts a while, as the mixtures are less beautiful. */
export function between(colours, x) {
  if (colours.length === 1) return [...colours[0]];                       // a copy: it may be painted on
  const k = Math.floor(x);
  return mix(pick(colours, k), pick(colours, k + 1), rise(x - k, 0.25, 0.75));
}
/** The colour with some white in it, for the brightest point of something:
 * warm colours go towards candlelight, or red would turn pink. */
export function lighter(colour, amount) {
  const isWarm = colour[2] < 0.35 * colour[0];
  return mix(colour, isWarm ? [255, 190, 90] : [255, 240, 225], amount);
}

/** Colours for a party: each of them strong, no two alike. */
export const BRIGHTS = [
  [255, 30, 0], [255, 140, 0], [255, 0, 120], [150, 30, 255],
  [0, 90, 255], [0, 220, 200], [40, 255, 60], [255, 210, 120],
];

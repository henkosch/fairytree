/* A lullaby: lavender dusk, and one tired little star that walks slowly up and
 * down the tree. What it touches keeps glimmering rose for a while.
 */
import {
  ZTOP, addTo, awake, bulbId, chanceOf, dimmed, glimmer, glow, mix, mod, noise, onSurface, placesOf, rise, shade, slow,
  trail,
} from '../helpers.js';

export default {
  id: 'lullaby',
  mood: 'night',
  defaults: {
    lavender: [13, 2, 24], rose: [24, 2, 9],                 // the dusk is between them
    star: [95, 62, 30],
    blush: [60, 8, 24],                                      // what the star leaves behind
    seed: 1155,
  },
  colors(time, settings) {
    const places = placesOf(settings);
    const picture = places.map((_, index) => dusk(bulbId(settings, index), time, settings));
    paintBlush(picture, places, time, settings);
    glow(picture, places, star(time), 0.95, settings.star, 0.7 + 0.12 * Math.sin(1.3 * time));
    return dimmed(picture);
  },
};

const GLIMMER = [40, 14, 44];
/** Half of the bulbs sleep; the others breathe, and now and then one glimmers. */
function dusk(number, time, settings) {
  const breath = awake(time, settings, number) * (0.35 + 0.65 * slow(time, settings, number));
  const colour = shade(mix(settings.lavender, settings.rose, chanceOf(number * 37)), breath);
  addTo(colour, GLIMMER, glimmer(time, settings, number, 5.5, 0.82));
  return colour;
}

/** Where the star is at a moment: it walks round and round, up and down, with a little limp. */
function star(time) {
  const angle = 0.21 * time + 0.8 * Math.sin(0.09 * time);
  const height = 0.48 - 0.4 * Math.cos(0.105 * time);
  return onSurface(angle, ZTOP * height + 0.5 * Math.sin(0.9 * time));
}

const BLUSH_S = 11;                                          // so long a touch can be seen
/** Four times a second the star touches the branches. Each touch comes up softly and fades where it is. */
function paintBlush(picture, places, time, settings) {
  for (const { number, born, age } of trail(time, 0.25, BLUSH_S)) {
    const fade = rise(age, 0, 1.5) * (1 - age / BLUSH_S) ** 1.5;
    const flicker = 0.5 + noise(settings.seed + mod(number, 997), 0.7 * time);
    glow(picture, places, star(born), 1.1, settings.blush, 0.06 * fade * flicker);
  }
}

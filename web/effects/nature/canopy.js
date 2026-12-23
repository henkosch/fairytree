/* A forest canopy in the sun: leaves of many greens turn in the breeze, the sun
 * flickers through the gaps that move between them, and now and then a gust
 * sweeps across and flips the leaves to their pale undersides.
 */
import {
  REACH, Random, TAU, addTo, bell, chanceOf, cycle, noise, noise3, placesOf, ramp, rise, settle, shade,
} from '../helpers.js';
import { ownNumber } from '../lib/tree.js';

export default {
  id: 'canopy',
  mood: 'calm',
  defaults: {
    wind: 0.6,                        // how fast the gaps move on
    gust_s: 9,                        // from one gust to the next
    leaf_1: [0, 50, 3], leaf_2: [25, 125, 0], leaf_3: [95, 150, 0],      // as a leaf turns from the shade to the light
    sun: [255, 185, 60],
    under: [80, 120, 60],             // the underside of a leaf
    seed: 71,
  },
  colors(time, settings) {
    const gust = gustNow(time, settings);
    return settle(placesOf(settings).map((place, index) => {
      const own = ownNumber(settings, index), windy = gustAt(place, gust);
      const light = lightOn(own, windy, time), colour = leaf(light, settings);
      addTo(colour, settings.sun, sunlight(place, time, settings) * (0.6 + 0.4 * light));
      addTo(colour, settings.under, windy * flipped(own, time));
      return colour;
    }));
  },
};

// ------------------------------------------------------------------------------ the gust
const GUST_PACE = 6;                  // LED spacings a second
/** The latest gust: which way it blows, and how far it has come from the trunk; undefined before it begins. */
function gustNow(time, settings) {
  const { round, age } = cycle(time, settings.gust_s), chance = Random(settings.seed * 3 + round);
  const angle = chance.uniform(0, TAU), since = age - chance.uniform(0, 3);
  if (since <= 0) return undefined;
  return { x: Math.cos(angle), y: Math.sin(angle), front: GUST_PACE * since - REACH };
}
/** How hard it blows at a place, 0 to 1. */
function gustAt({ x, y }, gust) {
  return gust ? bell(gust.front - (x * gust.x + y * gust.y), 3) : 0;
}

// ---------------------------------------------------------------------------- the leaves
/** How far a leaf is turned to the light, 0 to 1. Each turns at its own pace, and the wind makes it hurry. */
function lightOn(own, windy, time) {
  const pace = 0.4 + 0.5 * chanceOf(own + 1);
  return noise(own, pace * time * (1 + 2 * windy));
}
/** Dark green in the shade, bright and yellowish in the light. */
function leaf(light, { leaf_1: shady, leaf_2: green, leaf_3: sunny }) {
  return shade(ramp([[0, shady], [0.5, green], [1, sunny]], light), 0.06 + 0.5 * light ** 3);
}
/** Whether a leaf shows its underside in a gust, 0 to 1: it trembles. */
const flipped = (own, time) => rise(noise(own + 2, 3 * time), 0.55, 0.75);

/** The sun through the gaps, 0 to 1. The gaps drift with the wind and sway, and there is more sun high up. */
function sunlight({ height, x, y, z }, time, { seed, wind }) {
  const sideways = 0.8 * wind * time, swaying = 0.3 * Math.sin(0.7 * time);
  const lifting = 0.15 * Math.sin(0.9 * time + 0.1 * z);
  const gap = noise3(seed, 0.28 * x + sideways, 0.28 * y + swaying, 0.2 * z + lifting);
  return rise(gap, 0.6, 0.72) * (0.55 + 0.45 * height);
}

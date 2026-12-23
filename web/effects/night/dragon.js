/* A dragon sleeps in the tree: its belly glows with every slow breath, and
 * breathing out it lets a few sparks go, which float up and die.
 */
import {
  Random, TAU, ZTOP, addTo, bell, bulbId, chanceOf, cycle, dimmed, glow, mix, onSurface, placesOf, rise, shade,
} from '../helpers.js';
import { sleepy } from '../lib/dim.js';

export default {
  id: 'dragon',
  mood: 'night',
  defaults: {
    breath_s: 9,                      // in and out
    scale: [2, 11, 5],                // its skin, all over the tree
    belly: [85, 9, 0],
    spark: [95, 38, 4],
    seed: 1122,
  },
  colors(time, settings) {
    const places = placesOf(settings), breath = cycle(time, settings.breath_s);
    const picture = places.map((place, index) => {
      const number = bulbId(settings, index);
      const colour = shade(settings.scale, sleepy(time, settings, number, 0.4));
      addTo(colour, settings.belly, bellyLight(place, number, lungsAt(breath.share)));
      return colour;
    });
    paintSparks(picture, places, breath, settings);
    return dimmed(picture);
  },
};

const INHALES = 0.4;                  // the share of a breath
/** How full its lungs are, 0 to 1. */
const lungsAt = share => (share < INHALES ? rise(share, 0, INHALES) : 1 - rise(share, INHALES, 1));

/** Its belly swells and brightens as it breathes in. Not every bulb is on it, so the skin shows through. */
function bellyLight({ x, y, z }, number, lungs) {
  const away = Math.hypot(x, y, 0.75 * (z - 0.3 * ZTOP)), isBelly = chanceOf(number * 29) < 0.6;
  return (0.12 + 0.88 * lungs) * bell(away, 3.6 + 2.6 * lungs) * (isBelly ? 1 : 0.12);
}

const SPARKS = 10;                    // with every breath
/** Those of the breath before are still in the air. */
function paintSparks(picture, places, { round, age }, settings) {
  for (let number = 0; number < SPARKS; number++) {
    for (const back of [0, 1]) {
      const chance = Random(settings.seed * 13 + (round - back) * 50 + number);
      paintSpark(picture, places, number, chance, age + back * settings.breath_s, settings);
    }
  }
}
/** `sinceBreath`: how long ago the dragon began to breathe in. Its sparks leave it while it breathes out. */
function paintSpark(picture, places, number, chance, sinceBreath, { breath_s, belly, spark }) {
  const age = sinceBreath - breath_s * chance.uniform(0.42, 0.75), lives = chance.uniform(4.5, 7), share = age / lives;
  if (share < 0 || share > 1) return;
  const angle = chance.uniform(0, TAU) + 0.35 * Math.sin(0.7 * age + number);
  const z = ZTOP * chance.uniform(0.35, 0.5) + 1.7 * age;
  glow(picture, places, onSurface(angle, z), 0.85, mix(spark, belly, share), rise(age, 0, 0.9) * (1 - share) ** 1.4);
}

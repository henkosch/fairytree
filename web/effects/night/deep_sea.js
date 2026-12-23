/* Deep under the sea: dark blue bulbs, and jellyfish that drift upwards, so
 * faint that you see them best when not looking.
 */
import {
  Random, TAU, ZTOP, addTo, bulbId, chanceOf, cycle, dimmed, glimmer, glow, mix, noise3, onSurface, placesOf, rise,
  shade,
} from '../helpers.js';
import { pick } from '../lib/colour.js';
import { crests } from '../lib/curves.js';
import { sleepy } from '../lib/dim.js';

export default {
  id: 'deep_sea',
  mood: 'night',
  defaults: {
    water_1: [0, 3, 20], water_2: [9, 0, 22],                // blue and violet, in slow clouds
    jelly: 5,                         // how many there are
    seed: 1133,
  },
  colors(time, settings) {
    const places = placesOf(settings);
    const picture = places.map((place, index) => water(place, bulbId(settings, index), time, settings));
    for (let number = 0; number < settings.jelly; number++) paintJellyfish(picture, places, number, time, settings);
    return dimmed(picture);
  },
};

const GLIMMER = [0, 40, 34];
function water({ x, y, z }, number, time, settings) {
  const clouds = noise3(settings.seed, 0.15 * x, 0.15 * y, 0.1 * z - 0.05 * time);
  const colour = shade(mix(settings.water_1, settings.water_2, clouds), sleepy(time, settings, number));
  addTo(colour, GLIMMER, glimmer(time, settings, number, 5, 0.8));
  return colour;
}

const JELLIES = [[0, 52, 44], [38, 8, 62], [6, 34, 70], [58, 10, 40], [0, 46, 58]];
const FROM = -6, TO = ZTOP + 7;       // it comes from below the tree and leaves above it
const STROKE_S = 5;
/** It pushes itself up with a slow stroke, hangs for a moment, and pushes again. No two are equally fast. */
function paintJellyfish(picture, places, number, time, { seed }) {
  const climb_s = 34 + 6 * number;
  const { round, age } = cycle(time, climb_s, climb_s * chanceOf(seed + number));
  const { round: strokes, share: stroke } = cycle(age, STROKE_S);
  const z = FROM + (TO - FROM) * (strokes + rise(stroke, 0, 1)) * STROKE_S / climb_s;
  const angle = Random(seed * 19 + number * 100 + round).uniform(0, TAU) + 0.4 * Math.sin(0.2 * time + number);
  const colour = pick(JELLIES, number), drawnUp = crests(Math.cos(TAU * stroke), 1);
  glow(picture, places, onSurface(angle, z), 1.5 + 0.35 * drawnUp, colour, 0.95);
  for (const joint of [1, 2, 3]) {                           // its tentacles wave below it
    const aside = 0.12 * Math.sin(0.8 * time - joint);
    glow(picture, places, onSurface(angle + aside, z - 1.3 * joint), 0.8, colour, 0.45 * (1 - joint / 4.5));
  }
}

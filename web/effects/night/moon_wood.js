/* A wood in moonlight: moss, a hint of silver high up, and a few very sleepy
 * fireflies that light, float a little and go out.
 */
import {
  Random, TAU, ZTOP, addTo, bulbId, chanceOf, cycle, dimmed, glow, onSurface, placesOf, rise, shade,
} from '../helpers.js';
import { sleepy } from '../lib/dim.js';

export default {
  id: 'moon_wood',
  mood: 'night',
  defaults: {
    moss: [1, 11, 2], bark: [13, 4, 0],
    silver: [12, 15, 24],             // the moonlight in the top
    fly: [78, 44, 2], flies: 9,
    seed: 1144,
  },
  colors(time, settings) {
    const places = placesOf(settings);
    const picture = places.map((place, index) => wood(place, bulbId(settings, index), time, settings));
    for (let number = 0; number < settings.flies; number++) paintFly(picture, places, number, time, settings);
    return dimmed(picture);
  },
};

function wood({ height }, number, time, settings) {
  const moonlit = rise(height, 0.45, 0.85), branch = chanceOf(number * 31) < 0.6 ? settings.moss : settings.bark;
  const colour = shade(branch, 1 - 0.7 * moonlit);
  addTo(colour, settings.silver, moonlit);
  return shade(colour, sleepy(time, settings, number));
}

const LIVES_S = 5.5;                  // so long a fly glows; then it is dark for a while
function paintFly(picture, places, number, time, { fly, seed }) {
  const every = 9 + 1.3 * number, { round, age } = cycle(time, every, every * chanceOf(seed + number));
  if (age > LIVES_S) return;
  const chance = Random(seed * 23 + number * 100 + round);
  const angle = chance.uniform(0, TAU) + 0.12 * age * chance.uniform(-1, 1);
  const z = ZTOP * chance.uniform(0.05, 0.75) + 0.35 * age + 0.4 * Math.sin(1.1 * age);       // it climbs, bobbing
  const light = Math.sin(Math.PI * age / LIVES_S) ** 1.5 * (0.75 + 0.25 * Math.cos(2.4 * age));
  glow(picture, places, onSurface(angle, z), 0.9, fly, light);
}
